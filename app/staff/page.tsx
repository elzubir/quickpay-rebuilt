"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, ArrowRight, LockKeyhole, QrCode, LogOut, Users, UserPlus, RefreshCw, Copy, CheckCircle2, ShieldCheck, Eye, EyeOff } from "lucide-react";
import "../secondary.css";
import QuickPayBrand from "@/components/QuickPayBrand";

function money(n: number) { return (n / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" }); }
type Tx = { id: string; amountPence: number; refundedPence: number; status: string; reference: string | null; customerEmail: string | null; paidAt: string | null };
type Staff = { id: string; email: string | null; display_name: string; role: string; active: boolean; created_at?: string; paidCount?: number; netPence?: number; scanCount?: number };
type StaffDetails = { staff: Staff & { customerCount: number }; customers: string[]; transactions: (Tx & { createdAt: string })[] };
type Data = { profile: { id: string; email: string | null; display_name: string; role: string }; metrics: { paidCount: number; paidTotalPence: number; todayTotalPence: number; refundedPence: number; scanCount: number; customerCount: number }; staffPerformance: Staff[]; transactions: Tx[] };

export default function StaffPage() {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [token, setToken] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [newName, setNewName] = useState("");
  const [newPin, setNewPin] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [replacementPin, setReplacementPin] = useState("");
  const [team, setTeam] = useState<Staff[]>([]);
  const [copied, setCopied] = useState(false);
  const [openStaffId, setOpenStaffId] = useState<string | null>(null);
  const [staffDetails, setStaffDetails] = useState<Record<string, StaffDetails>>({});
  const [detailsBusy, setDetailsBusy] = useState<string | null>(null);

  async function load(sessionToken: string) {
    const r = await fetch("/api/staff/summary", { headers: { Authorization: "Bearer " + sessionToken } });
    const d = await r.json();
    if (!r.ok) throw Error(d.error || "Unable to load dashboard.");
    setData(d);
    if (d.profile.role === "owner") {
      const tr = await fetch("/api/staff/team", { headers: { Authorization: "Bearer " + sessionToken } });
      const td = await tr.json();
      if (tr.ok) setTeam((td.staff || []).map((s: Staff) => ({ ...s, ...((d.staffPerformance || []).find((x: Staff) => x.id === s.id) || {}) })));
    } else setTeam([]);
  }

  useEffect(() => {
    const saved = window.sessionStorage.getItem("quickpay_pin_session");
    if (saved) { setToken(saved); void load(saved).catch(() => { window.sessionStorage.removeItem("quickpay_pin_session"); setToken(""); setData(null); }); }
  }, []);

  function appendDigit(digit: string) { setPin(value => value.length < 10 ? value + digit : value); }
  function removeDigit() { setPin(value => value.slice(0, -1)); }

  async function login(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/staff/pin-login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Unable to sign in.");
      window.sessionStorage.setItem("quickpay_pin_session", d.token);
      setToken(d.token); setPin(""); await load(d.token);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Unable to sign in."); }
    finally { setBusy(false); }
  }

  async function logout() {
    window.sessionStorage.removeItem("quickpay_pin_session"); setToken(""); setData(null); setTeam([]); setPin(""); setMessage("");
  }

  async function addStaff(e: React.FormEvent) {
    e.preventDefault(); if (!token) return;
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/staff/invite", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ displayName: newName, pin: newPin }) });
      const d = await r.json(); if (!r.ok) throw Error(d.error || "Unable to create account.");
      setMessage(d.message || "Staff account created."); setNewName(""); setNewPin(""); await load(token);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Unable to create account."); }
    finally { setBusy(false); }
  }

  async function changePin(e: React.FormEvent) {
    e.preventDefault(); if (!token) return; setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/staff/change-pin", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ currentPin, newPin: replacementPin }) });
      const d = await r.json(); if (!r.ok) throw Error(d.error || "Unable to change passcode.");
      setMessage(d.message || "Passcode changed."); setCurrentPin(""); setReplacementPin("");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Unable to change passcode."); }
    finally { setBusy(false); }
  }

  async function toggle(s: Staff) {
    if (!token) return; setMessage("");
    const r = await fetch("/api/staff/team", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ staffId: s.id, active: !s.active }) });
    const d = await r.json(); if (!r.ok) { setMessage(d.error || "Update failed."); return; }
    await load(token);
  }

  async function toggleStaffDetails(s: Staff) {
    if (openStaffId === s.id) { setOpenStaffId(null); return; }
    setOpenStaffId(s.id);
    if (staffDetails[s.id] || !token) return;
    setDetailsBusy(s.id);
    try {
      const r = await fetch("/api/staff/team/" + encodeURIComponent(s.id), { headers: { Authorization: "Bearer " + token } });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Unable to load staff details.");
      setStaffDetails(prev => ({ ...prev, [s.id]: d as StaffDetails }));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to load staff details.");
    } finally {
      setDetailsBusy(null);
    }
  }

  async function resetPin(s: Staff) {
    if (!token || !window.confirm(`Reset the passcode for ${s.display_name}? Their existing passcode will stop working immediately.`)) return;
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/staff/reset-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ staffId: s.id })
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Unable to reset passcode.");
      setMessage(`New passcode for ${d.displayName}: ${d.pin}. Copy it now and give it directly to them; it will not be shown again.`);
      await load(token);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to reset passcode.");
    } finally {
      setBusy(false);
    }
  }

  const payUrl = typeof window !== "undefined" ? window.location.origin + "/pay?staff=" + encodeURIComponent(data?.profile.id || "") : "";
  return <main className={`staff-shell ${data ? "staff-shell-wide" : "staff-login-shell"}`}>
    <header className="qp-staff-nav"><QuickPayBrand inverted className="qp-rocket-launch"/><Link href="/" className="staff-back qp-rocket-launch"><ArrowLeft size={16}/> Back to QuickPay</Link></header>
    <div className={data ? "staff-card staff-card-wide" : "staff-card staff-login-card"}>
      {data ? <>
        <div className="staff-logo"><QrCode size={23}/></div>
        <div className="staff-topline"><div><div className="eyebrow">{data.profile.role === "owner" ? "OWNER CONSOLE" : "PERSONAL STAFF DASHBOARD"}</div><h1>Hello, {data.profile.display_name}.</h1><p>{data.profile.role === "owner" ? "Owner account" : "Staff account"} · Signed in with passcode</p></div><button className="logout-button" onClick={() => void logout()}><LogOut size={14}/> Sign out</button></div>
        <div className="dashboard">
          <div className="metric-grid">
            <div className="metric"><span>{data.profile.role === "owner" ? "Team net earnings" : "Your net earnings"}</span><strong>{money(data.metrics.paidTotalPence)}</strong></div>
            <div className="metric"><span>Today</span><strong>{money(data.metrics.todayTotalPence)}</strong></div>
            <div className="metric"><span>Successful payments</span><strong>{data.metrics.paidCount}</strong></div>
            <div className="metric"><span>Customers with email</span><strong>{data.metrics.customerCount}</strong></div>
            <div className="metric"><span>QR scans</span><strong>{data.metrics.scanCount}</strong></div>
            <div className="metric"><span>Refunds recorded</span><strong>{money(data.metrics.refundedPence)}</strong></div>
          </div>
          <div className="staff-qr-panel"><div><div className="eyebrow">YOUR PERSONAL PAYMENT QR</div><h2>Let customers scan and pay</h2><p>Payments made through this personal link are attributed to this staff dashboard.</p><div className="staff-qr-actions"><button className="logout-button" onClick={async()=>{try{await navigator.clipboard.writeText(payUrl);setCopied(true);setTimeout(()=>setCopied(false),1800)}catch{setMessage("Copy failed. Scan the QR code instead.")}}}><Copy size={14}/>{copied ? "Copied" : "Copy payment link"}</button><a className="logout-button" href={payUrl} target="_blank" rel="noreferrer">Open payment page</a></div></div><div className="staff-qr-code"><QRCodeSVG value={payUrl} size={176} level="H" includeMargin/><small>QuickPay · {data.profile.display_name}</small></div></div>
          <div className="transaction-list"><h2><LockKeyhole size={18}/> Change your passcode</h2><form className="invite-form" onSubmit={e=>void changePin(e)}><label htmlFor="currentPin">Current passcode</label><input id="currentPin" type="password" inputMode="numeric" pattern="[0-9]{6,10}" minLength={6} maxLength={10} required value={currentPin} onChange={e=>setCurrentPin(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="Current passcode"/><label htmlFor="replacementPin">New passcode (6–10 digits)</label><input id="replacementPin" type="password" inputMode="numeric" pattern="[0-9]{6,10}" minLength={6} maxLength={10} required value={replacementPin} onChange={e=>setReplacementPin(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="New unique passcode"/><button className="pay-button" disabled={busy}>{busy ? "Updating…" : "Change passcode"}</button></form></div>
          <div className="transaction-list"><h2>Recent payments & customers</h2>{data.transactions.length ? data.transactions.map(t=><div className="transaction" key={t.id}><div><strong>{t.customerEmail || t.reference || "Service payment"}</strong><small>{t.reference && t.customerEmail ? t.reference + " · " : ""}{t.paidAt ? new Date(t.paidAt).toLocaleString("en-GB") : "Payment date pending"}</small></div><div style={{textAlign:"right"}}><strong>{money(Math.max(0,t.amountPence-t.refundedPence))}</strong><small><span className="status-pill">{t.status}</span></small></div></div>) : <p>No recorded payments yet.</p>}</div>
          {data.profile.role === "owner" && <>
            <div className="transaction-list"><h2><Users size={18}/> Staff team</h2><p>Open any staff member to inspect their account, personal payment QR, customer details, and payment history. Existing passcodes are never viewable; you can issue a new one with Reset PIN.</p>{team.map(s=><div className="owner-staff-item" key={s.id}><div className="transaction owner-staff-row"><div className="owner-staff-identity"><strong>{s.display_name}</strong><small>{s.role} · {s.active ? "Active" : "Inactive"} · {s.scanCount || 0} scans</small><button className="inline-action owner-details-toggle" onClick={()=>void toggleStaffDetails(s)} aria-expanded={openStaffId===s.id}>{openStaffId===s.id?<EyeOff size={13}/>:<Eye size={13}/>} {openStaffId===s.id?"Hide details":"View full details"}</button></div><div style={{textAlign:"right"}}><strong>{money(s.netPence || 0)}</strong><small>{s.paidCount || 0} paid · <button className="inline-action" onClick={()=>void resetPin(s)} disabled={busy}>Reset PIN</button> · <button className="inline-action" onClick={()=>void toggle(s)}>{s.active ? "Deactivate" : "Reactivate"}</button></small></div></div>{openStaffId===s.id&&<div className="owner-staff-details">{detailsBusy===s.id?<p>Loading private staff details…</p>:staffDetails[s.id]?(()=>{const d=staffDetails[s.id];const qrUrl=typeof window!=="undefined"?window.location.origin+"/?staff="+encodeURIComponent(s.id):"/?staff="+encodeURIComponent(s.id);return <><div className="owner-detail-header"><div><div className="eyebrow">OWNER-ONLY ACCOUNT INSPECTION</div><h3>{d.staff.display_name}</h3><p>Account created {d.staff.created_at?new Date(d.staff.created_at).toLocaleString("en-GB"):"date unavailable"}</p><p><strong>Account ID:</strong> <code>{d.staff.id}</code></p><p><strong>Contact email:</strong> {d.staff.email||"No email stored"}</p><p><strong>Account status:</strong> {d.staff.active?"Active":"Deactivated"}</p><p><strong>Passcode:</strong> Protected and hashed — cannot be viewed. Use Reset PIN to issue a new one.</p><button className="logout-button" onClick={()=>void resetPin(s)} disabled={busy}>Reset staff PIN</button></div><div className="owner-detail-qr"><QRCodeSVG value={qrUrl} size={150} level="H" includeMargin/><small>Personal payment QR · {d.staff.display_name}</small><button className="inline-action" onClick={async()=>{try{await navigator.clipboard.writeText(qrUrl);setMessage("Payment link copied for "+d.staff.display_name+".");}catch{setMessage("Could not copy the payment link.");}}}><Copy size={13}/> Copy payment link</button><a className="inline-action" href={qrUrl} target="_blank" rel="noreferrer">Open payment page</a></div></div><div className="owner-detail-metrics"><div><small>Net paid</small><strong>{money(d.staff.netPence||0)}</strong></div><div><small>Successful payments</small><strong>{d.staff.paidCount||0}</strong></div><div><small>QR scans</small><strong>{d.staff.scanCount||0}</strong></div><div><small>Customers with email</small><strong>{d.staff.customerCount||0}</strong></div></div><div className="owner-detail-columns"><section><h4>Customer emails</h4>{d.customers.length?d.customers.map(email=><div className="owner-detail-line" key={email}>{email}</div>):<p>No customer emails recorded for this staff member.</p>}</section><section><h4>Payment history (latest 100)</h4>{d.transactions.length?d.transactions.map(t=><div className="owner-detail-line owner-payment-line" key={t.id}><span><strong>{t.customerEmail||t.reference||"Service payment"}</strong><small>{t.reference? t.reference+" · ":""}{t.paidAt?new Date(t.paidAt).toLocaleString("en-GB"):"Date pending"}</small></span><span><strong>{money(Math.max(0,t.amountPence-t.refundedPence))}</strong><small>{t.status}</small></span></div>):<p>No payments attributed to this staff member.</p>}</section></div></>;})() : <p>Staff details have not loaded. Close and reopen this panel to try again.</p>}</div>}</div>)}</div>
            <div className="transaction-list"><h2><UserPlus size={18}/> Create staff account</h2><p>Give each staff member a name and a unique numeric passcode. They only need the passcode to sign in; the name is for identification in the dashboard.</p><form className="invite-form" onSubmit={e=>void addStaff(e)}><label htmlFor="newName">Staff member name</label><input id="newName" required maxLength={100} value={newName} onChange={e=>setNewName(e.target.value)} placeholder="Display name"/><label htmlFor="newPin">Numeric passcode (6–10 digits)</label><input id="newPin" required inputMode="numeric" pattern="[0-9]{6,10}" minLength={6} maxLength={10} autoComplete="new-password" value={newPin} onChange={e=>setNewPin(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="Create unique passcode"/><button className="pay-button" disabled={busy}><UserPlus size={16}/>{busy ? "Creating…" : "Create account"}</button></form></div>
          </>}
        </div>
        {message && <div className="staff-message" role="status">{message}</div>}
        <button className="logout-button" onClick={()=>{if(token){setBusy(true);void load(token).catch(e=>setMessage(e.message)).finally(()=>setBusy(false));}}}><RefreshCw size={14}/> Refresh dashboard</button>
      </> : <div className="staff-login-layout">
        <section className="staff-login-visual">
          <span className="staff-login-visual-kicker">QUICKPAY / STAFF ACCESS</span>
          <div className="staff-login-visual-mark"><QrCode size={31}/><span>QP / 01</span></div>
          <h2>Your shift.<br/><em>In sync.</em></h2>
          <p>Everything you need for your day, in one focused place. Sign in to view your own activity and personal QR profile.</p>
          <div className="staff-login-visual-list">
            <div><span><CheckCircle2 size={14}/></span><strong>Your payment activity</strong></div>
            <div><span><QrCode size={14}/></span><strong>Your personal QR profile</strong></div>
            <div><span><LockKeyhole size={14}/></span><strong>Private staff access</strong></div>
          </div>
          <div className="staff-login-visual-foot"><span>QUICKPAY / TEAM CONSOLE</span><span>01 — 03</span></div>
        </section>
        <section className="staff-login-form">
          <div className="staff-login-form-heading">
            <span className="eyebrow">WELCOME BACK</span>
            <h1>Sign in to<br/><em>your dashboard.</em></h1>
            <p>Enter the 6–10 digit passcode provided by your business.</p>
          </div>
          <form onSubmit={e=>void login(e)}>
            <label htmlFor="pin">Your staff passcode</label>
            <input id="pin" type="password" inputMode="numeric" pattern="[0-9]{6,10}" minLength={6} maxLength={10} autoComplete="current-password" required value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="Enter passcode"/>
            <div className="pin-dots" aria-label={`${pin.length} digits entered`} aria-live="polite">{Array.from({length:10},(_,i)=><span key={i} className={i<pin.length?"pin-dot pin-dot-filled":"pin-dot"}>{i<pin.length?"●":"○"}</span>)}</div>
            <div className="staff-login-keypad" aria-label="Numeric passcode keypad">{["1","2","3","4","5","6","7","8","9","clear","0","delete"].map(key=><button key={key} type="button" className={`pin-key ${key==="clear"||key==="delete"?"pin-key-action":""}`} aria-label={key==="clear"?"Clear passcode":key==="delete"?"Delete last digit":`Digit ${key}`} onClick={()=>key==="clear"?setPin(""):key==="delete"?removeDigit():appendDigit(key)}>{key==="clear"?"Clear":key==="delete"?"⌫":key}</button>)}</div>
            <button className="pay-button" disabled={busy}><LockKeyhole size={16}/>{busy ? "Signing in…" : "Continue to dashboard"} <ArrowRight size={16}/></button>
          </form>
          {message && <div className="staff-message" role="alert">{message}</div>}
          <div className="staff-login-help"><ShieldCheck size={14}/><span>Passcodes are checked securely. Your business owner can reset your passcode if needed.</span></div>
          <a className="staff-login-back" href="/">Return to QuickPay home</a>
        </section>
      </div>}
    </div>
  </main>;
}
