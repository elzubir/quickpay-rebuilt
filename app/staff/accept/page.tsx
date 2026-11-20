"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, ShieldCheck } from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { readJwtSessionId, rememberBusinessSession } from "@/lib/session-preferences";
import "./accept.css";

const passwordRules = [
  { label: "At least 12 characters", test: (value: string) => value.length >= 12 },
  { label: "Uppercase and lowercase letters", test: (value: string) => /[A-Z]/.test(value) && /[a-z]/.test(value) },
  { label: "At least one number", test: (value: string) => /[0-9]/.test(value) },
  { label: "At least one symbol", test: (value: string) => /[^A-Za-z0-9]/.test(value) }
];

export default function AcceptStaffInvitationPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [sessionEmail, setSessionEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function checkInvitationSession() {
      try {
        const { data, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session) throw new Error("This invitation link could not be verified. Open the latest invitation email on this device, then try again.");
        if (active) setSessionEmail(data.session.user.email || "");
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Could not verify the invitation link.");
      } finally {
        if (active) setChecking(false);
      }
    }
    void checkInvitationSession();
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      if (passwordRules.some(rule => !rule.test(password))) throw new Error("Choose a password that meets every requirement.");
      if (password !== confirmPassword) throw new Error("The passwords do not match.");
      const auth = getSupabaseBrowserClient();
      const { data: current, error: sessionError } = await auth.auth.getSession();
      if (sessionError || !current.session) throw new Error("Your invitation session has expired. Open the latest invitation email again.");
      const { error: passwordError } = await auth.auth.updateUser({ password });
      if (passwordError) throw passwordError;
      const { data: refreshed, error: refreshedError } = await auth.auth.getSession();
      if (refreshedError || !refreshed.session) throw new Error("Your account password was saved, but the sign-in session needs refreshing. Sign in with your new password and contact the owner if the invitation still does not complete.");
      const token = refreshed.session.access_token;
      const response = await fetch("/api/businesses/invitations/accept", {
        method: "POST", headers: { Authorization: "Bearer " + token }
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not accept this invitation.");
      const sessionId = readJwtSessionId(token);
      if (!sessionId) throw new Error("Your secure sign-in session could not be identified.");
      rememberBusinessSession(sessionId, true);
      const registered = await fetch("/api/business/session", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ rememberDevice: true })
      });
      const registeredBody = await registered.json();
      if (!registered.ok) throw new Error(registeredBody.error || "Your device session could not be registered.");
      setMessage("Your team access is ready. Opening your workspace…");
      router.replace("/business/dashboard");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not accept the invitation.");
    } finally { setBusy(false); }
  }

  return <main className="qps-accept">
    <header><QuickPayBrand href="/"/></header>
    <section>
      <span className="qps-accept-icon">{error ? <ShieldCheck size={23}/> : <CheckCircle2 size={23}/>}</span>
      <span className="qps-accept-kicker">QUICKPAY TEAM ACCESS</span>
      <h1>{checking ? "Checking your invitation" : error ? "Invitation needs attention" : "Set up your staff account"}</h1>
      {checking ? <p>Verifying the secure link from your email…</p> : error ? <><p>{error}</p><a href="/business?mode=login">Go to QuickPay sign in</a></> : <>
        <p>You're accepting access for <strong>{sessionEmail}</strong>. Create your own password; it will be used whenever you sign in to QuickPay.</p>
        <form className="qps-accept-form" onSubmit={submit}>
          <label>Password<div className="qps-accept-input"><input type={showPassword ? "text" : "password"} value={password} onChange={event=>setPassword(event.target.value)} autoComplete="new-password" required/><button type="button" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword?"Hide password":"Show password"}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></div></label>
          <div className="qps-password-rules">{passwordRules.map(rule=><span key={rule.label} className={rule.test(password)?"is-met":""}>{rule.label}</span>)}</div>
          <label>Confirm password<input type="password" value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} autoComplete="new-password" required/></label>
          {error && <p className="qps-accept-error" role="alert">{error}</p>}
          {message && <p className="qps-accept-message" role="status">{message}</p>}
          <button className="qps-accept-submit" type="submit" disabled={busy || !password || !confirmPassword}>{busy?"Creating your account…":"Create account & accept invitation"}</button>
        </form>
      </>}
    </section>
  </main>;
}
