"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import "../business-access.css";
import "../business-redesign.css";

export default function ResetBusinessPasswordPage() {
  const router = useRouter();
  const [ready,setReady] = useState(false);
  const [password,setPassword] = useState("");
  const [confirmation,setConfirmation] = useState("");
  const [showPassword,setShowPassword] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void getSupabaseBrowserClient().auth.getSession().then(({data,error:sessionError}) => {
      if (!active) return;
      if (sessionError) setError("We could not validate this password-reset link.");
      setReady(Boolean(data.session));
      if (!data.session) setError("This reset link is invalid or has expired. Request a new one from the sign-in page.");
    });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setMessage("");
    const valid = password.length >= 12 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password);
    if (!valid) { setError("Use at least 12 characters, including uppercase, lowercase, a number and a special character."); return; }
    if (password !== confirmation) { setError("The passwords do not match."); return; }
    setBusy(true);
    try {
      const {error:updateError} = await getSupabaseBrowserClient().auth.updateUser({password});
      if (updateError) throw updateError;
      await getSupabaseBrowserClient().auth.signOut();
      setMessage("Your password has been updated. You can now sign in.");
      window.setTimeout(() => router.replace("/business?mode=login"), 900);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We could not update your password.");
    } finally { setBusy(false); }
  }

  return <main className="qpa-reset-shell">
    <section className="qpa-reset-card">
      <QuickPayBrand className="qp-rocket-launch"/>
      <span className="qpa-form-kicker">ACCOUNT RECOVERY</span>
      <h1>Choose a new password.</h1>
      <p>Use a strong password you do not use for another account.</p>
      {ready ? <form className="qpa-auth-form" onSubmit={submit}>
        <label className="qpa-field"><span>New password</span><div className="qpa-input-wrap qpa-password-wrap"><LockKeyhole size={17}/><input type={showPassword?"text":"password"} required minLength={12} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="New password"/><button type="button" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></div></label>
        <label className="qpa-field"><span>Confirm password</span><div className="qpa-input-wrap"><LockKeyhole size={17}/><input type="password" required minLength={12} autoComplete="new-password" value={confirmation} onChange={e=>setConfirmation(e.target.value)} placeholder="Enter it again"/></div></label>
        {error && <div className="qpa-alert qpa-alert-error" role="alert">{error}</div>}
        {message && <div className="qpa-alert qpa-alert-success" role="status">{message}</div>}
        <button className="qpa-submit-button" type="submit" disabled={busy}>{busy?"Updating password…":"Update password"} <ArrowRight size={17}/></button>
      </form> : <div className="qpa-alert qpa-alert-error" role="alert">{error || "Checking your reset link…"}</div>}
      <div className="qpa-card-footer"><ShieldCheck size={15}/><span>Your password is managed by secure account authentication.</span></div>
      <a className="qpa-reset-back qp-rocket-launch" href="/business?mode=login">Back to sign in</a>
    </section>
  </main>;
}
