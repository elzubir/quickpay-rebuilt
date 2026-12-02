"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Check, Eye, EyeOff, LockKeyhole, Mail, UserRound, Building2, ShieldCheck, Fingerprint, CircleHelp } from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";
import QuickPayIcon from "@/components/QuickPayIcon";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { forgetBusinessSession, hasActiveTabSession, readJwtSessionId, rememberBusinessSession } from "@/lib/session-preferences";
import "./business.css";
import "./business-access.css";
import "./business-studio.css";
import "./access-v3.css";
import "./business-redesign.css";
import "./access-refinement.css";
import "./access-v4.css";

const passwordChecks = [
  { label: "12 characters or more", test: (v: string) => v.length >= 12 },
  { label: "Uppercase and lowercase letters", test: (v: string) => /[A-Z]/.test(v) && /[a-z]/.test(v) },
  { label: "At least one number", test: (v: string) => /[0-9]/.test(v) },
  { label: "At least one symbol", test: (v: string) => /[^A-Za-z0-9]/.test(v) },
];

async function registerBrowserSession(accessToken: string, remember: boolean, newSignIn = false) {
  const response = await fetch("/api/business/session", {
    method: "POST",
    headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
    body: JSON.stringify({ rememberDevice: remember, newSignIn }),
    cache: "no-store"
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "QuickPay could not restore this browser.");
  return data as { rememberDevice: boolean; idleExpiresAt: string; absoluteExpiresAt: string };
}

async function revokeCurrentBrowser(accessToken: string) {
  await fetch("/api/business/session", {
    method: "DELETE",
    headers: { Authorization: "Bearer " + accessToken },
    cache: "no-store"
  }).catch(() => undefined);
}

export default function BusinessAccessPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [teamAccess, setTeamAccess] = useState(false);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const isTeamAccess = params.get("from") === "staff";
    const justConfirmed = params.get("confirmed") === "1";
    let confirmedRememberChoice = false;
    if (justConfirmed) {
      try {
        const pendingChoice = localStorage.getItem("quickpay.auth.signup.remember.v1");
        if (pendingChoice === "remember") confirmedRememberChoice = true;
        localStorage.removeItem("quickpay.auth.signup.remember.v1");
      } catch { /* Fail closed to a tab-only session when the preference cannot be recovered. */ }
      setRememberDevice(confirmedRememberChoice);
    }
    setTeamAccess(isTeamAccess);
    if (params.get("mode") === "signup" && !isTeamAccess) setMode("signup");
    if (justConfirmed) setMessage("Email confirmed. Your QuickPay profile is ready.");
    if (params.get("reason") === "expired") setMessage("Your previous device session ended. Sign in to continue.");
    const restore = async () => {
      try {
        const auth = getSupabaseBrowserClient();
        const { data, error: sessionError } = await auth.auth.getSession();
        if (sessionError) throw sessionError;
        if (!active || !data.session) return;
        const sessionId = readJwtSessionId(data.session.access_token);
        if (!sessionId) throw new Error("Your sign-in session could not be identified. Sign in again.");
        const registered = await registerBrowserSession(
          data.session.access_token,
          justConfirmed ? confirmedRememberChoice : true,
          justConfirmed
        );
        if (!registered.rememberDevice && !hasActiveTabSession(sessionId)) {
          await revokeCurrentBrowser(data.session.access_token);
          forgetBusinessSession(sessionId);
          await auth.auth.signOut({ scope: "local" });
          if (active) setMessage("This browser was not saved as a remembered device. Sign in again and choose Remember this browser to keep access after closing the tab.");
          return;
        }
        rememberBusinessSession(sessionId, registered.rememberDevice);
        if (active) router.replace("/business/home");
      } catch (e) {
        const reason = e instanceof Error ? e.message : "Unable to restore your business session.";
        if (active && /expired|revoked|no longer active|sign in again/i.test(reason)) {
          const auth = getSupabaseBrowserClient();
          const { data } = await auth.auth.getSession();
          const sessionId = data.session ? readJwtSessionId(data.session.access_token) : null;
          if (sessionId) {
            const { forgetBusinessSession } = await import("@/lib/session-preferences");
            forgetBusinessSession(sessionId);
          }
          await auth.auth.signOut({ scope: "local" });
          if (active) setMessage("Your previous browser session ended. Sign in to continue.");
        } else if (active) {
          setError(reason);
        }
      }
    };
    void restore();
    return () => { active = false; };
  }, [router]);

  async function establishSession(accessToken: string, remember: boolean) {
    const sessionId = readJwtSessionId(accessToken);
    if (!sessionId) throw new Error("QuickPay could not identify this sign-in session. Please try again.");
    rememberBusinessSession(sessionId, remember);
    try {
      const registered = await registerBrowserSession(accessToken, remember, true);
      rememberBusinessSession(sessionId, registered.rememberDevice);
    } catch (e) {
      await getSupabaseBrowserClient().auth.signOut({ scope: "local" });
      forgetBusinessSession(sessionId);
      throw e;
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const auth = getSupabaseBrowserClient();
      if (mode === "signup") {
        if (ownerName.trim().length < 2) throw new Error("Enter your name.");
        if (passwordChecks.some(check => !check.test(password))) throw new Error("Your password must meet every requirement shown below.");
        try {
          localStorage.setItem("quickpay.auth.signup.remember.v1", rememberDevice ? "remember" : "tab");
        } catch { /* We can still complete signup if storage is restricted. */ }
        const { data, error: signUpError } = await auth.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: { full_name: ownerName.trim().slice(0, 100) },
            emailRedirectTo: `${window.location.origin}/business?confirmed=1`
          }
        });
        if (signUpError) {
          try { localStorage.removeItem("quickpay.auth.signup.remember.v1"); } catch {}
          throw signUpError;
        }
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          try { localStorage.removeItem("quickpay.auth.signup.remember.v1"); } catch {}
          setMode("login"); setConfirmationPending(false);
          setMessage("An account with this email already exists. Sign in instead.");
        } else if (!data.session) {
          setConfirmationPending(true);
          setMessage("Check your inbox for the confirmation link. Your profile and business workspace can be set up after your email is confirmed.");
        } else {
          try { localStorage.removeItem("quickpay.auth.signup.remember.v1"); } catch {}
          await establishSession(data.session.access_token, rememberDevice);
          router.replace("/business/home");
        }
      } else {
        const { data, error: signInError } = await auth.auth.signInWithPassword({
          email: email.trim().toLowerCase(), password
        });
        if (signInError || !data.session) throw signInError || new Error("QuickPay did not return a valid session.");
        await establishSession(data.session.access_token, rememberDevice);
        router.replace("/business/home");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "We could not complete sign-in.");
    } finally { setBusy(false); }
  }

  async function sendPasswordReset() {
    if (!email.trim()) { setError("Enter your account email first."); return; }
    setSendingReset(true); setError(""); setMessage("");
    try {
      const { error: resetError } = await getSupabaseBrowserClient().auth.resetPasswordForEmail(
        email.trim().toLowerCase(), { redirectTo: `${window.location.origin}/business/reset-password` }
      );
      if (resetError) throw resetError;
      setMessage("If an account exists for that address, a reset email has been requested.");
    } catch (e) { setError(e instanceof Error ? e.message : "We could not request a password reset."); }
    finally { setSendingReset(false); }
  }

  async function resendConfirmation() {
    if (!email.trim()) { setError("Enter the email address used to create your account."); return; }
    setResending(true); setError(""); setMessage("");
    try {
      const { error: resendError } = await getSupabaseBrowserClient().auth.resend({
        type: "signup", email: email.trim().toLowerCase(),
        options: { emailRedirectTo: `${window.location.origin}/business?confirmed=1` }
      });
      if (resendError) throw resendError;
      setMessage("A confirmation email has been requested. Check your inbox and spam folder.");
    } catch (e) { setError(e instanceof Error ? e.message : "We could not resend the confirmation email."); }
    finally { setResending(false); }
  }

  return (
    <main className="qpa-v3">
      <header className="qpa-v3-header">
        <QuickPayBrand href="/" />
        <div className="qpa-v3-header-actions">
          <span>{teamAccess ? "Secure team member access." : "Secure access for your business and team."}</span>
          <a href={teamAccess ? "/staff" : "/"}>{teamAccess ? "Back to staff access" : "Back to homepage"} <ArrowUpRight size={14}/></a>
        </div>
      </header>

      <div className="qpa-v3-layout">
        <section className="qpa-v3-form-panel" aria-labelledby="qpa-v3-form-title">
          <div className="qpa-v3-form-meta">
            <span className="qpa-v3-form-icon"><LockKeyhole size={18}/></span>
            <span className="qpa-v3-encrypted"><i/> SECURE BUSINESS ACCESS</span>
          </div>
          <div className="qpa-v3-form-heading">
            <span>{mode === "signup" ? "CREATE YOUR ACCOUNT" : teamAccess ? "TEAM MEMBER ACCESS" : "WELCOME BACK"}</span>
            <h2 id="qpa-v3-form-title">{mode === "signup" ? "Start with your account." : teamAccess ? "Sign in to your team workspace." : "Sign in to QuickPay."}</h2>
            <p>{mode === "signup" ? "Create your owner account to start setting up your business workspace." : teamAccess ? "Use the email address and personal password you created when accepting your invitation. After signing in, open the workspace you were invited to." : "Sign in to your QuickPay account to manage your profile and business workspaces."}</p>
          </div>

          <form onSubmit={submit} className="qpa-v3-form">
            {mode === "signup" && <label className="qpa-v3-field"><span>Full name</span><div className="qpa-v3-input"><UserRound size={16}/><input value={ownerName} onChange={e=>setOwnerName(e.target.value)} autoComplete="name" required placeholder="Your name"/></div></label>}
            <label className="qpa-v3-field"><span>Email address</span><div className="qpa-v3-input"><Mail size={16}/><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email" placeholder="name@business.com"/></div></label>
            <label className="qpa-v3-field"><span>Password</span><div className="qpa-v3-input"><LockKeyhole size={16}/><input type={showPassword?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} required minLength={mode==="signup"?12:1} autoComplete={mode==="signup"?"new-password":"current-password"} placeholder={mode==="signup"?"Create a strong password":"Your password"}/><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?"Hide password":"Show password"}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></div></label>

            {mode === "login" && <div className="qpa-v3-form-tools"><label className="qpa-v3-remember"><input type="checkbox" checked={rememberDevice} onChange={e=>setRememberDevice(e.target.checked)}/><span><b>Remember this browser</b><small>Up to 30 days, with sign-out after 14 inactive days. Leave off on a shared computer.</small></span></label><button type="button" className="qpa-v3-forgot" onClick={()=>void sendPasswordReset()} disabled={sendingReset}>{sendingReset?"Sending…":"Forgot password?"}</button></div>}
            {mode === "signup" && <div className="qpa-v3-password-rules">{passwordChecks.map(check=><span key={check.label} className={check.test(password)?"is-met":""}><Check size={13}/>{check.label}</span>)}</div>}
            {mode === "signup" && <label className="qpa-v3-remember qpa-v3-signup-remember"><input type="checkbox" checked={rememberDevice} onChange={e=>setRememberDevice(e.target.checked)}/><span><b>Remember this browser</b><small>Up to 30 days, with sign-out after 14 inactive days.</small></span></label>}
            {error && <div className="qpa-v3-alert is-error" role="alert">{error}</div>}
            {message && <div className="qpa-v3-alert is-message" role="status">{message}</div>}
            <button className="qpa-v3-submit" type="submit" disabled={busy}>{busy?"Checking your details…":mode==="signup"?"Create owner account":"Continue to QuickPay"}<ArrowRight size={17}/></button>
          </form>
          {confirmationPending && <button className="qpa-v3-resend" type="button" disabled={resending} onClick={()=>void resendConfirmation()}>{resending?"Sending confirmation…":"Resend confirmation email"}</button>}
          {teamAccess ? <div className="qpa-v3-switch"><span>Have not received or accepted an invitation?</span><a href="/staff">View team access instructions</a></div> : <div className="qpa-v3-switch"><span>{mode==="signup"?"Already have an account?":"New to QuickPay?"}</span><button type="button" onClick={()=>{setMode(mode==="signup"?"login":"signup");setError("");setMessage("");setConfirmationPending(false);}}>{mode==="signup"?"Sign in":"Create an account"}</button></div>}
          <div className="qpa-v3-security-note"><QuickPayIcon name="protected" placement="business-login.protected-note" fallback="ShieldCheck" size={17}/><span>{teamAccess ? "Your business owner controls your team permissions. Never share your password or use another person’s account." : "Team members use their own verified QuickPay account. Never share your owner password."}</span></div>
          <div className="qpa-v3-help"><CircleHelp size={14}/><span>Need help with access?</span><a href="/help">Help centre</a></div>
        </section>
      </div>
      <footer className="qpa-v3-footer"><span>QUICKPAY</span><span>{teamAccess ? "Team access" : "Business access"} · <a href="/staff">Staff access</a> · <a href="/help">Help</a> · <a href="/privacy">Privacy</a></span></footer>
    </main>
  );
}
