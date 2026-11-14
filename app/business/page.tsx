"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, Check, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import "./business.css";

const passwordChecks = [
  { label: "At least 12 characters", test: (v: string) => v.length >= 12 },
  { label: "An uppercase letter", test: (v: string) => /[A-Z]/.test(v) },
  { label: "A lowercase letter", test: (v: string) => /[a-z]/.test(v) },
  { label: "A number", test: (v: string) => /[0-9]/.test(v) },
  { label: "A special character", test: (v: string) => /[^A-Za-z0-9]/.test(v) },
];

export default function BusinessAccessPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("signup");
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
    <main className="qp-auth-shell">
      <header className="qp-auth-nav">
        <QuickPayBrand inverted className="qp-rocket-launch" />
        <a className="qp-back-home" href="/">Back to overview</a>
      </header>
      <section className="qp-auth-layout">
        <div className="qp-auth-intro">
          <span className="qp-eyebrow"><span/> QUICKPAY FOR BUSINESS</span>
          <h1>Run your business.<br/><em>Keep payments clear.</em></h1>
          <p>Bring your team, staff QR codes and payment reporting together in one business workspace.</p>
          <div className="qp-auth-benefits">
            <div><span><Building2 size={18}/></span><div><strong>Your business, your workspace</strong><small>Keep business information and staff separate.</small></div></div>
            <div><span><ShieldCheck size={18}/></span><div><strong>Payments belong to your business</strong><small>Provider connections are designed around each merchant.</small></div></div>
            <div><span><LockKeyhole size={18}/></span><div><strong>Owner-controlled access</strong><small>Manage who can access staff, settings and reports.</small></div></div>
          </div>
        </div>
        <div className="qp-auth-card">
          <div className="qp-auth-card-icon"><Building2 size={23}/></div>
          <div className="qp-auth-card-kicker">BUSINESS WORKSPACE</div>
          <h2>{mode === "signup" ? "Create your account" : "Welcome back"}</h2>
          <p>{mode === "signup" ? "Start by creating a secure QuickPay login." : "Sign in to manage your business."}</p>
          <form onSubmit={submit}>
            {mode === "signup" && <label>Your name<input value={ownerName} onChange={e=>setOwnerName(e.target.value)} autoComplete="name" required placeholder="Your full name"/></label>}
            <label>Email address<div className="qp-auth-input"><Mail size={16}/><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email" placeholder="you@business.com"/></div></label>
            <label>Password<div className="qp-password-wrap"><input type={showPassword ? "text" : "password"} value={password} onChange={e=>setPassword(e.target.value)} required minLength={mode === "signup" ? 12 : 1} autoComplete={mode==="signup"?"new-password":"current-password"} placeholder={mode === "signup" ? "Create a strong password" : "Your password"}/><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={()=>setShowPassword(v=>!v)}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div></label>
            {mode === "signup" && <div className="qp-password-rules" aria-live="polite">{passwordChecks.map(check=><span className={check.test(password)?"met":""} key={check.label}><Check size={13}/>{check.label}</span>)}</div>}
            {error && <div className="qp-alert qp-alert-error" role="alert">{error}</div>}
            {message && <div className="qp-alert qp-alert-success" role="status">{message}</div>}
            <button className="qp-primary-button" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"} <ArrowRight size={17}/></button>
          </form>
          {confirmationPending && <button className="qp-resend-button" type="button" disabled={resending} onClick={()=>void resendConfirmation()}>{resending ? "Requesting email…" : "Resend confirmation email"}</button>}
          <div className="qp-auth-switch">{mode === "signup" ? "Already have a QuickPay account?" : "New to QuickPay?"} <button type="button" onClick={()=>{setMode(mode==="signup"?"login":"signup");setMessage("");setError("");setConfirmationPending(false);}}>{mode==="signup"?"Sign in":"Create account"}</button></div>
          <div className="qp-auth-foot"><LockKeyhole size={14}/> Email verification and secure sessions powered by Supabase Auth.</div>
        </div>
      </section>
      <footer className="qp-auth-footer">QuickPay Business · Secure account access · <a href="/pay">Customer checkout</a></footer>
    </main>
  );
}
