"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, LockKeyhole, Mail, ShieldCheck, Store } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import "./business.css";

export default function BusinessAccessPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const auth = getSupabaseBrowserClient();
      if (mode === "signup") {
        if (ownerName.trim().length < 2) throw new Error("Enter your name.");
        const { data, error: signUpError } = await auth.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { data: { full_name: ownerName.trim().slice(0, 100) } }
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setMessage("Your account has been created. Check your email to confirm it, then return here and sign in to create your business workspace.");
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

  return (
    <main className="qp-auth-shell">
      <header className="qp-auth-nav">
        <a href="/" className="qp-brand"><span className="qp-brand-mark"><Store size={19}/></span> quickpay<span>.</span></a>
        <a className="qp-back-home" href="/">Back to checkout</a>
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
            <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} autoComplete={mode==="signup"?"new-password":"current-password"} placeholder="At least 8 characters"/></label>
            {error && <div className="qp-alert qp-alert-error" role="alert">{error}</div>}
            {message && <div className="qp-alert qp-alert-success" role="status">{message}</div>}
            <button className="qp-primary-button" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"} <ArrowRight size={17}/></button>
          </form>
          <div className="qp-auth-switch">{mode === "signup" ? "Already have a QuickPay account?" : "New to QuickPay?"} <button type="button" onClick={()=>{setMode(mode==="signup"?"login":"signup");setMessage("");setError("");}}>{mode==="signup"?"Sign in":"Create account"}</button></div>
          <div className="qp-auth-foot"><LockKeyhole size={14}/> Your sign-in is protected by Supabase Auth.</div>
        </div>
      </section>
      <footer className="qp-auth-footer">QuickPay Business · Secure account access</footer>
    </main>
  );
}
