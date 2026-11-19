"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, LockKeyhole, QrCode, Receipt, LogOut, Users, UserPlus, RefreshCw, Copy, CheckCircle2, ShieldCheck, Eye, EyeOff, UserRound, KeyRound, Trash2, RotateCcw, X, Fingerprint, Monitor } from "lucide-react";
import "../secondary.css";
import "./staff-polish.css";
import "./staff-access.css";
import "./staff-studio.css";
import "./staff-studio-v3.css";
import "./staff-redesign.css";
import QuickPayBrand from "@/components/QuickPayBrand";
import RememberedDevices from "@/components/RememberedDevices";


function money(n: number) { return (n / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" }); }
type Tx = { id: string; amountPence: number; refundedPence: number; status: string; reference: string | null; customerEmail: string | null; paidAt: string | null };
type Staff = { id: string; username?: string; email: string | null; display_name: string; role: string; active: boolean; created_at?: string; paidCount?: number; netPence?: number; scanCount?: number; removed_at?: string | null };
type StaffDetails = { staff: Staff & { customerCount: number }; customers: string[]; transactions: (Tx & { createdAt: string })[] };
type Data = { profile: { id: string; username: string; email: string | null; display_name: string; role: string }; metrics: { paidCount: number; paidTotalPence: number; todayTotalPence: number; refundedPence: number; scanCount: number; customerCount: number }; staffPerformance: Staff[]; transactions: Tx[] };

export default function StaffPage() {
  const [identifier, setIdentifier] = useState("");
  const [pin, setPin] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [createdStaffAccess, setCreatedStaffAccess] = useState<{displayName:string;username:string;pin:string;action:"created"|"reset"|"restored"}|null>(null);
  const [removedStaffCandidate, setRemovedStaffCandidate] = useState<Staff|null>(null);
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

  async function load() {
    const r = await fetch("/api/staff/summary", { credentials: "same-origin", cache: "no-store" });
    const d = await r.json();
    if (!r.ok) throw Error(d.error || "Unable to load dashboard.");
    setData(d);
    if (d.profile.role === "owner") {
      const tr = await fetch("/api/staff/team", { credentials: "same-origin" });
      const td = await tr.json();
      if (tr.ok) setTeam((td.staff || []).map((s: Staff) => ({ ...s, ...((d.staffPerformance || []).find((x: Staff) => x.id === s.id) || {}) })));
    } else setTeam([]);
  }

  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      try {
        await load();
        if (active) setToken("cookie-session");
      } catch (error) {
        if (active) {
          setToken("");
          setData(null);
          const reason = error instanceof Error ? error.message : "";
          if (/expired|revoked|no longer active|passcode has changed/i.test(reason)) {
            setMessage("Your previous staff session ended. Sign in again to continue.");
          }
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    };
    void restoreSession();
    return () => { active = false; };
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/staff/pin-login", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), pin, rememberDevice })
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Unable to sign in.");
      await load();
      setToken("cookie-session");
      setPin("");
      setShowPasscode(false);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Unable to sign in."); }
    finally { setBusy(false); }
  }

  async function logout() {
    try { await fetch("/api/staff/logout", { method: "POST", credentials: "same-origin" }); } catch {}
    setToken(""); setData(null); setTeam([]); setPin(""); setMessage(""); setCreatedStaffAccess(null); setRemovedStaffCandidate(null); setStaffDetails({}); setOpenStaffId(null);
  }

  async function addStaff(e: React.FormEvent) {
    e.preventDefault(); if (!token) return;
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/staff/invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ displayName: newName, pin: newPin }) });
      const d = await r.json(); if (!r.ok) throw Error(d.error || "Unable to create account.");
      setMessage(d.message || "Staff account created."); setCreatedStaffAccess({displayName:d.displayName||newName,username:d.username,pin:newPin,action:"created"}); setNewName(""); setNewPin(""); await load();
    } catch (e) { setMessage(e instanceof Error ? e.message : "Unable to create account."); }
    finally { setBusy(false); }
  }

  async function changePin(e: React.FormEvent) {
    e.preventDefault(); if (!token) return; setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/staff/change-pin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPin, newPin: replacementPin }) });
      const d = await r.json(); if (!r.ok) throw Error(d.error || "Unable to change passcode.");
      setCurrentPin(""); setReplacementPin("");
      await logout();
      setMessage("Your passcode has changed. Sign in again using your new passcode.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Unable to change passcode."); }
    finally { setBusy(false); }
  }

  async function toggle(s: Staff) {
    if (!token) return; setMessage("");
    const r = await fetch("/api/staff/team", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ staffId: s.id, active: !s.active }) });
    const d = await r.json(); if (!r.ok) { setMessage(d.error || "Update failed."); return; }
    await load();
  }

  async function removeStaffMember(s: Staff) {
    if (!token || s.removed_at) return;
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/staff/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId: s.id, remove: true })
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Unable to remove staff access.");
      setRemovedStaffCandidate(null);
      setCreatedStaffAccess(null);
      setMessage(`${s.display_name} has been removed. Payment history is retained.`);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to remove staff access.");
    } finally { setBusy(false); }
  }

  async function restoreStaffMember(s: Staff) {
    if (!token || !s.removed_at || !window.confirm(`Restore ${s.display_name}'s staff access? A fresh temporary passcode will be issued.`)) return;
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/staff/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId: s.id, restore: true })
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Unable to restore this staff member.");
      setCreatedStaffAccess({displayName:d.displayName,username:d.username,pin:d.temporaryPin,action:"restored"});
      setMessage("Staff access restored. Copy the fresh passcode and share it directly with the employee.");
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to restore this staff member.");
    } finally { setBusy(false); }
  }

  async function toggleStaffDetails(s: Staff) {
    if (openStaffId === s.id) { setOpenStaffId(null); return; }
    setOpenStaffId(s.id);
    if (staffDetails[s.id] || !token) return;
    setDetailsBusy(s.id);
    try {
      const r = await fetch("/api/staff/team/" + encodeURIComponent(s.id), { credentials: "same-origin" });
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId: s.id })
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Unable to reset passcode.");
      setCreatedStaffAccess({displayName:d.displayName,username:d.username,pin:d.pin,action:"reset"});
      setMessage("A new one-time passcode is ready. Copy it before closing the credentials panel.");
      await load();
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
           <RememberedDevices endpoint="/api/staff/sessions" title="Devices with staff access" description="Review where this staff account is signed in. Sign out sessions you no longer use."/>
          <div className="transaction-list"><h2>Recent payments & customers</h2>{data.transactions.length ? data.transactions.map(t=><div className="transaction" key={t.id}><div><strong>{t.customerEmail || t.reference || "Service payment"}</strong><small>{t.reference && t.customerEmail ? t.reference + " · " : ""}{t.paidAt ? new Date(t.paidAt).toLocaleString("en-GB") : "Payment date pending"}</small></div><div style={{textAlign:"right"}}><strong>{money(Math.max(0,t.amountPence-t.refundedPence))}</strong><small><span className="status-pill">{t.status}</span></small></div></div>) : <p>No recorded payments yet.</p>}</div>
          {data.profile.role === "owner" && <>
            <div className="transaction-list"><h2><Users size={18}/> Staff team</h2><p>Each team member signs in with their unique Staff ID and private passcode. Reset passcodes, inspect activity or pause access here.</p>{team.map(s=><div className="owner-staff-item" key={s.id}><div className="transaction owner-staff-row"><div className="owner-staff-identity"><strong>{s.display_name}</strong><small>Staff ID: <code>{s.username || "Not assigned"}</code></small><small>{s.role} · {s.removed_at ? "Removed" : s.active ? "Active" : "Paused"} · {s.scanCount || 0} scans</small><button className="inline-action owner-details-toggle" onClick={()=>void toggleStaffDetails(s)} aria-expanded={openStaffId===s.id}>{openStaffId===s.id?<EyeOff size={13}/>:<Eye size={13}/>} {openStaffId===s.id?"Hide details":"View full details"}</button></div><div style={{textAlign:"right"}}><strong>{money(s.netPence || 0)}</strong><small>{s.paidCount || 0} paid · {!s.removed_at && <><button className="inline-action" onClick={()=>void resetPin(s)} disabled={busy}>Reset PIN</button> · <button className="inline-action" onClick={()=>void toggle(s)} disabled={busy}>{s.active ? "Pause access" : "Reactivate"}</button> · <button className="inline-action owner-remove-action" onClick={()=>setRemovedStaffCandidate(s)} disabled={busy}><Trash2 size={12}/> Remove</button></>} {s.removed_at && <button className="inline-action owner-restore-action" onClick={()=>void restoreStaffMember(s)} disabled={busy}><RotateCcw size={12}/> Restore &amp; reset passcode</button>}</small></div></div>{openStaffId===s.id&&<div className="owner-staff-details">{detailsBusy===s.id?<p>Loading private staff details…</p>:staffDetails[s.id]?(()=>{const d=staffDetails[s.id];const qrUrl=typeof window!=="undefined"?window.location.origin+"/pay?staff="+encodeURIComponent(s.id):"/pay?staff="+encodeURIComponent(s.id);return <><div className="owner-detail-header"><div><div className="eyebrow">OWNER-ONLY ACCOUNT INSPECTION</div><h3>{d.staff.display_name}</h3><p>Account created {d.staff.created_at?new Date(d.staff.created_at).toLocaleString("en-GB"):"date unavailable"}</p><p><strong>Staff login ID:</strong> <code>{d.staff.username||s.username||"Not assigned"}</code></p><p><strong>Account ID:</strong> <code>{d.staff.id}</code></p><p><strong>Contact email:</strong> {d.staff.email||"No email stored"}</p><p><strong>Account status:</strong> {d.staff.active?"Active":"Deactivated"}</p><p><strong>Passcode:</strong> Protected and hashed — cannot be viewed. Use Reset PIN to issue a new one.</p><button className="logout-button" onClick={()=>void resetPin(s)} disabled={busy}>Reset staff PIN</button></div><div className="owner-detail-qr"><QRCodeSVG value={qrUrl} size={150} level="H" includeMargin/><small>Personal payment QR · {d.staff.display_name}</small><button className="inline-action" onClick={async()=>{try{await navigator.clipboard.writeText(qrUrl);setMessage("Payment link copied for "+d.staff.display_name+".");}catch{setMessage("Could not copy the payment link.");}}}><Copy size={13}/> Copy payment link</button><a className="inline-action" href={qrUrl} target="_blank" rel="noreferrer">Open payment page</a></div></div><div className="owner-detail-metrics"><div><small>Net paid</small><strong>{money(d.staff.netPence||0)}</strong></div><div><small>Successful payments</small><strong>{d.staff.paidCount||0}</strong></div><div><small>QR scans</small><strong>{d.staff.scanCount||0}</strong></div><div><small>Customers with email</small><strong>{d.staff.customerCount||0}</strong></div></div><div className="owner-detail-columns"><section><h4>Customer emails</h4>{d.customers.length?d.customers.map(email=><div className="owner-detail-line" key={email}>{email}</div>):<p>No customer emails recorded for this staff member.</p>}</section><section><h4>Payment history (latest 100)</h4>{d.transactions.length?d.transactions.map(t=><div className="owner-detail-line owner-payment-line" key={t.id}><span><strong>{t.customerEmail||t.reference||"Service payment"}</strong><small>{t.reference? t.reference+" · ":""}{t.paidAt?new Date(t.paidAt).toLocaleString("en-GB"):"Date pending"}</small></span><span><strong>{money(Math.max(0,t.amountPence-t.refundedPence))}</strong><small>{t.status}</small></span></div>):<p>No payments attributed to this staff member.</p>}</section></div></>;})() : <p>Staff details have not loaded. Close and reopen this panel to try again.</p>}</div>}</div>)}</div>
            <div className="transaction-list"><h2><UserPlus size={18}/> Create staff account</h2><p>Give each staff member a name and a unique numeric passcode. They only need the passcode to sign in; the name is for identification in the dashboard.</p><form className="invite-form" onSubmit={e=>void addStaff(e)}><label htmlFor="newName">Staff member name</label><input id="newName" required maxLength={100} value={newName} onChange={e=>setNewName(e.target.value)} placeholder="Display name"/><label htmlFor="newPin">Numeric passcode (6–10 digits)</label><input id="newPin" required inputMode="numeric" pattern="[0-9]{6,10}" minLength={6} maxLength={10} autoComplete="new-password" value={newPin} onChange={e=>setNewPin(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="Create unique passcode"/><button className="pay-button" disabled={busy}><UserPlus size={16}/>{busy ? "Creating…" : "Create account"}</button></form>
              {createdStaffAccess && <div className="staff-created-access"><span className="staff-created-access-icon"><BadgeCheck size={18}/></span><div><strong>{createdStaffAccess.action==="created"?"Staff account created":createdStaffAccess.action==="restored"?"Staff access restored":"New passcode issued"} · {createdStaffAccess.displayName}</strong><small>This temporary passcode is shown once. Share it privately; hiding this panel removes it from the screen.</small><code>Staff ID: {createdStaffAccess.username}</code><code>Temporary passcode: {createdStaffAccess.pin}</code></div><button type="button" className="staff-created-copy" onClick={async()=>{try{await navigator.clipboard.writeText(`Staff ID: ${createdStaffAccess.username}\nTemporary passcode: ${createdStaffAccess.pin}`);setMessage("Staff credentials copied.");}catch{setMessage("Copy failed. Select the credentials to copy them.");}}}><Copy size={14}/> Copy credentials</button><button type="button" className="staff-created-hide" onClick={()=>setCreatedStaffAccess(null)} aria-label="Hide one-time credentials"><X size={15}/></button></div>}
            </div>
          </>}
        </div>
        {message && <div className="staff-message" role="status">{message}</div>}
        {removedStaffCandidate && <div className="qp-staff-confirm-backdrop" role="presentation" onClick={()=>setRemovedStaffCandidate(null)}><section className="qp-staff-confirm" role="dialog" aria-modal="true" aria-labelledby="qp-staff-remove-title" onClick={e=>e.stopPropagation()}>
          <button className="qp-staff-confirm-close" type="button" onClick={()=>setRemovedStaffCandidate(null)} aria-label="Close"><X size={17}/></button>
          <span className="qp-staff-confirm-icon"><Trash2 size={18}/></span>
          <small>PEOPLE / ACCESS CONTROL</small>
          <h2 id="qp-staff-remove-title">Remove {removedStaffCandidate.display_name}?</h2>
          <p>Their staff sign-in and QuickPay QR access will be disabled. Past transaction attribution will stay in the ledger so your business records remain accurate.</p>
          <div><span>Sign-in revoked immediately</span><span>QR destination disabled</span><span>Payment history retained</span></div>
          <footer><button type="button" onClick={()=>setRemovedStaffCandidate(null)}>Keep staff member</button><button type="button" className="confirm-remove" disabled={busy} onClick={()=>void removeStaffMember(removedStaffCandidate)}>{busy?"Removing…":"Remove staff"} <Trash2 size={13}/></button></footer>
        </section></div>}
        <button className="logout-button" onClick={()=>{if(token){setBusy(true);void load().catch(e=>setMessage(e.message)).finally(()=>setBusy(false));}}}><RefreshCw size={14}/> Refresh dashboard</button>
      </> : checkingSession ? <div className="staff-session-loading"><div className="staff-session-spinner"/><strong>Restoring your workspace</strong><span>Checking your secure staff session…</span></div> : <div className="staff-login-layout">
        <section className="staff-login-visual" aria-labelledby="staff-access-story">
          
          <div className="staff-login-hero">
            <div className="staff-login-visual-copy">
              <span className="staff-login-overline">STAFF ACCOUNT</span>
              <h2 id="staff-access-story">Your account.<br/><em>Your activity.</em></h2>
              <p>Use your Staff ID and passcode to access the QR profile and payment records linked to your account.</p>
              <div className="staff-login-benefits">
                <div><span><Receipt size={16}/></span><div><strong>Your activity</strong><small>See records attributed to you.</small></div></div>
                <div><span><QrCode size={16}/></span><div><strong>Your QR profile</strong><small>Open your assigned destination.</small></div></div>
                <div><span><ShieldCheck size={16}/></span><div><strong>Private access</strong><small>Your own staff credentials.</small></div></div>
              </div>
            </div>
            <div className="staff-v3-device-art" aria-label="Illustration of a recognised QuickPay staff device"><div className="staff-v3-orbit staff-v3-orbit-one"/><div className="staff-v3-orbit staff-v3-orbit-two"/><div className="staff-v3-device-card"><span><Fingerprint size={17}/></span><small>DEVICE RECOGNITION</small><strong>Your access,<br/>kept personal.</strong><i><b/> SESSION PROTECTED</i></div><div className="staff-v3-device-tag"><Monitor size={14}/><span><b>Staff workspace</b><small>Private access</small></span></div></div>
          </div>
          
        </section>
        <section className="staff-login-form" aria-labelledby="staff-login-title">
          <div className="staff-login-form-heading">
            <span className="staff-login-step"><span>01</span> STAFF SIGN IN</span>
            <h1 id="staff-login-title">Welcome back.</h1>
            <p>Use the Staff ID and passcode given to you by your business.</p>
          </div>
          <form onSubmit={e=>void login(e)}>
            <label htmlFor="staffIdentifier">Staff ID or work email</label>
            <div className="staff-login-input"><UserRound size={17}/><input id="staffIdentifier" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={identifier} onChange={e=>setIdentifier(e.target.value)} placeholder="Your Staff ID"/></div>
            <div className="staff-pin-label-row"><label htmlFor="pin">Passcode</label><span>6–10 digits</span></div>
            <div className="staff-login-input staff-passcode-input">
              <KeyRound size={17}/>
              <input id="pin" type={showPasscode?"text":"password"} inputMode="numeric" pattern="[0-9]{6,10}" minLength={6} maxLength={10} autoComplete="current-password" required value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="Enter your passcode"/>
              <button type="button" className="staff-reveal-passcode" aria-label={showPasscode?"Hide passcode":"Show passcode"} onClick={()=>setShowPasscode(v=>!v)}>{showPasscode?<EyeOff size={16}/>:<Eye size={16}/>}</button>
            </div>
            <div className="staff-passcode-hint"><span/> Your passcode is numeric and is never displayed after account setup.</div>
            <label className="staff-remember-device"><input type="checkbox" checked={rememberDevice} onChange={e=>setRememberDevice(e.target.checked)}/><span><b>Remember this device</b><small>Up to 30 days, with sign-out after 14 inactive days. Leave it off on shared or public computers.</small></span></label>
            <button className="pay-button" disabled={busy || identifier.trim().length<3 || pin.length<6}><LockKeyhole size={16}/>{busy ? "Verifying access…" : "Sign in to QuickPay"} <ArrowRight size={16}/></button>
          </form>
          {message && <div className="staff-message" role="alert">{message}</div>}
          <div className="staff-login-help"><ShieldCheck size={16}/><span>Forgot your Staff ID or passcode? Ask your business owner or manager to confirm your ID or issue a new passcode.</span></div>
          <div className="staff-login-owner"><span>Managing the business?</span><a href="/business?mode=login" className="qp-rocket-launch">Business owner sign in <ArrowUpRight size={14}/></a></div>
          <a className="staff-login-back qp-rocket-launch" href="/">Return to QuickPay home</a>
        </section>
      </div>}
    </div>
  </main>;
}
