"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Building2, Check, Eye, EyeOff, LockKeyhole, Mail, QrCode, Receipt, ShieldCheck, UserRound, Users } from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import "./business.css";
import "./business-access.css";

const passwordChecks = [
  { label: "At least 12 characters", test: (v: string) => v.length >= 12 },
  { label: "An uppercase letter", test: (v: string) => /[A-Z]/.test(v) },
  { label: "A lowercase letter", test: (v: string) => /[a-z]/.test(v) },
  { label: "A number", test: (v: string) => /[0-9]/.test(v) },
  { label: "A special character", test: (v: string) => /[^A-Za-z0-9]/.test(v) },
];

export default function BusinessAccessPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmationPending, setConfirmationPending] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "login") setMode("login");
    if (params.get("mode") === "signup") setMode("signup");
    if (params.get("confirmed") === "1") setMessage("Email confirmed. You can now sign in to create your business workspace.");
    try {
      const auth = getSupabaseBrowserClient();
      void auth.auth.getSession().then(({ data }) => {
        if (data.session) router.replace("/business/dashboard");
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Business sign-in is not configured yet.");
    }
  }, [router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const auth = getSupabaseBrowserClient();
      if (mode === "signup") {
        if (ownerName.trim().length < 2) throw new Error("Enter your name.");
        const failed = passwordChecks.filter(check => !check.test(password));
        if (failed.length) throw new Error("Your password must meet every requirement shown below.");
        const { data, error: signUpError } = await auth.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: { full_name: ownerName.trim().slice(0, 100) },
            emailRedirectTo: `${window.location.origin}/business?confirmed=1`
          }
        });
        if (signUpError) throw signUpError;
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setMode("login");
          setConfirmationPending(false);
          setMessage("An account with this email already exists. Sign in instead. No new confirmation email was sent.");
        } else if (!data.session) {
          setConfirmationPending(true);
          setMessage("Your account request was accepted. Check your inbox and spam folder for the confirmation email. If nothing arrives, contact the project administrator because email delivery may not be configured yet.");
        } else {
          router.replace("/business/dashboard");
        }
      } else {
        const { error: signInError } = await auth.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password
        });
        if (signInError) throw signInError;
        router.replace("/business/dashboard");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "We could not complete sign-in.");
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    if (!email.trim()) { setError("Enter the email address you used to create your account."); return; }
    setResending(true); setError(""); setMessage("");
    try {
      const { error: resendError } = await getSupabaseBrowserClient().auth.resend({
        type: "signup",
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: `${window.location.origin}/business?confirmed=1` }
      });
      if (resendError) throw resendError;
      setMessage("If this account is still awaiting confirmation, a new confirmation email has been requested. Check your inbox and spam folder.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "We could not request another confirmation email.");
    } finally { setResending(false); }
  }

  return (
    <main className="qpa-auth-shell">
      <header className="qpa-topbar">
        <QuickPayBrand className="qp-rocket-launch" />
        <nav aria-label="Access navigation">
          <a className="qpa-staff-link qp-rocket-launch" href="/staff">Staff access <ArrowRight size={15}/></a>
          <a className="qpa-home-link qp-rocket-launch" href="/">Back to QuickPay</a>
        </nav>
      </header>

      <section className="qpa-layout">
        <div className="qpa-story">
          <span className="qpa-overline"><i/> QUICKPAY / BUSINESS ACCESS</span>
          <h1>Make every<br/>part of business<br/><em>move together.</em></h1>
          <p className="qpa-lead">Your business workspace brings together your people, QR destinations and payment records in one considered place.</p>

          <div className="qpa-workspace-art" aria-label="Illustration of the QuickPay business workspace">
            <div className="qpa-art-orbit qpa-art-orbit-a"/>
            <div className="qpa-art-orbit qpa-art-orbit-b"/>
            <div className="qpa-art-rocket"><svg viewBox="0 0 96 120" aria-hidden="true"><path d="M48 5C28 24 22 49 24 76l24 22 24-22C74 49 68 24 48 5Z" fill="#f6f7ef" stroke="#aebdb1" strokeWidth="2"/><path d="M24 62 7 80l4 24 23-16m38-26 17 18-4 24-23-16" fill="#102a3a"/><circle cx="48" cy="52" r="11" fill="#10212b" stroke="#c9fb69" strokeWidth="4"/><circle cx="48" cy="52" r="4" fill="#bff5f4"/></svg></div>
            <div className="qpa-art-window">
              <div className="qpa-art-window-head"><span><i/><i/><i/></span><small>QUICKPAY / WORKSPACE</small><b>PRIVATE BUSINESS AREA</b></div>
              <div className="qpa-art-window-body">
                <div className="qpa-art-side"><div className="qpa-art-brand">Q<span>.</span></div><i className="active"/><i/><i/><i/></div>
                <div className="qpa-art-content">
                  <div className="qpa-art-heading"><small>BUSINESS OVERVIEW</small><strong>Your operation,<br/>in one view.</strong></div>
                  <div className="qpa-art-stat-row"><span><small>TEAM</small><b><Users size={15}/> People</b></span><span><small>PAYMENTS</small><b><Receipt size={15}/> Records</b></span><span><small>QR ROUTES</small><b><QrCode size={15}/> Profiles</b></span></div>
                  <div className="qpa-art-chart"><i/><i/><i/><i/><i/><i/><i/><svg viewBox="0 0 420 88" preserveAspectRatio="none" aria-hidden="true"><path d="M0 67 C48 62 49 39 92 47 S150 68 188 40 S242 50 282 26 S348 38 420 8"/></svg></div>
                  <div className="qpa-art-bottom"><span>ONE WORKSPACE</span><span>BUILT AROUND YOUR TEAM</span></div>
                </div>
              </div>
            </div>
            <div className="qpa-art-note"><span><ShieldCheck size={14}/></span><div><strong>Owner-controlled access</strong><small>Your business. Your permissions.</small></div></div>
          </div>

          <div className="qpa-story-foot"><span>01 / BUSINESS WORKSPACE</span><span>PEOPLE · PAYMENTS · OPERATIONS</span></div>
        </div>

        <section className="qpa-access-card" aria-labelledby="qpa-access-title">
          <div className="qpa-access-card-top">
            <span className="qpa-access-icon"><Building2 size={19}/></span>
            <span className="qpa-secure-label"><LockKeyhole size={13}/> SECURE ACCOUNT ACCESS</span>
          </div>
          <span className="qpa-form-kicker">{mode === "signup" ? "NEW BUSINESS ACCOUNT" : "BUSINESS OWNER PORTAL"}</span>
          <h2 id="qpa-access-title">{mode === "signup" ? "Create your account." : "Good to have you back."}</h2>
          <p className="qpa-form-description">{mode === "signup" ? "Start with your owner account. You can create your business workspace after signing up." : "Sign in to continue to your business workspace."}</p>
          <form onSubmit={submit} className="qpa-auth-form">
            {mode === "signup" && <label className="qpa-field"><span>Your name</span><div className="qpa-input-wrap"><UserRound size={16}/><input value={ownerName} onChange={e=>setOwnerName(e.target.value)} autoComplete="name" required placeholder="Your full name"/></div></label>}
            <label className="qpa-field"><span>Email address</span><div className="qpa-input-wrap"><Mail size={16}/><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email" placeholder="you@business.com"/></div></label>
            <label className="qpa-field"><span>Password</span><div className="qpa-input-wrap qpa-password-wrap"><LockKeyhole size={16}/><input type={showPassword ? "text" : "password"} value={password} onChange={e=>setPassword(e.target.value)} required minLength={mode === "signup" ? 12 : 1} autoComplete={mode==="signup"?"new-password":"current-password"} placeholder={mode === "signup" ? "Create a strong password" : "Enter your password"}/><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={()=>setShowPassword(v=>!v)}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div></label>
            {mode === "signup" && <div className="qpa-password-rules" aria-live="polite">{passwordChecks.map(check=><span className={check.test(password)?"met":""} key={check.label}><Check size={13}/>{check.label}</span>)}</div>}
            {error && <div className="qpa-alert qpa-alert-error" role="alert">{error}</div>}
            {message && <div className="qpa-alert qpa-alert-success" role="status">{message}</div>}
            <button className="qpa-submit-button" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create owner account" : "Sign in to workspace"} <ArrowRight size={17}/></button>
          </form>
          {confirmationPending && <button className="qpa-resend-button" type="button" disabled={resending} onClick={()=>void resendConfirmation()}>{resending ? "Requesting email…" : "Resend confirmation email"}</button>}
          <div className="qpa-mode-switch"><span>{mode === "signup" ? "Already have an account?" : "New to QuickPay?"}</span><button type="button" onClick={()=>{setMode(mode==="signup"?"login":"signup");setMessage("");setError("");setConfirmationPending(false);}}>{mode==="signup"?"Sign in":"Create an account"}</button></div>
          <div className="qpa-card-footer"><ShieldCheck size={14}/><span>Protected owner sign-in. Staff use their own separate access portal.</span></div>
        </section>
      </section>
      <footer className="qpa-footer"><span>QUICKPAY / BUSINESS WORKSPACE</span><span>Independent payment platform · <a href="/privacy">Privacy</a> · <a href="/staff" className="qp-rocket-launch">Staff sign in</a></span></footer>
    </main>
  );
}
