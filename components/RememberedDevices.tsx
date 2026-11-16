"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock3, Laptop, LogOut, RefreshCw, ShieldCheck, Smartphone } from "lucide-react";
import "./remembered-devices.css";

type DeviceSession = {
  id: string; deviceLabel: string; rememberDevice: boolean;
  createdAt: string; lastSeenAt: string; absoluteExpiresAt: string; isCurrent: boolean;
};

type Props = { endpoint: string; token?: string; title?: string; description?: string };

function dateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  return date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

export default function RememberedDevices({
  endpoint, token, title = "Remembered devices",
  description = "Review browsers that can access this account and sign out sessions you no longer recognise."
}: Props) {
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const headers = token ? { Authorization: "Bearer " + token } : undefined;

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(endpoint, { headers, credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load device sessions.");
      setSessions(data.sessions || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load device sessions.");
    } finally { setLoading(false); }
  }, [endpoint, token]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function revoke(id: string) {
    setBusyId(id); setError("");
    try {
      const response = await fetch(endpoint, {
        method: "DELETE", headers: { ...(headers || {}), "Content-Type": "application/json" },
        credentials: "same-origin", body: JSON.stringify({ sessionId: id })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not sign out this device.");
      setSessions(current => current.filter(item => item.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign out this device.");
    } finally { setBusyId(""); }
  }

  return (
    <section className="rds-panel" aria-labelledby="rds-title">
      <div className="rds-heading">
        <span className="rds-icon"><ShieldCheck size={18}/></span>
        <div><h3 id="rds-title">{title}</h3><p>{description}</p></div>
        <button type="button" className="rds-refresh" onClick={()=>void refresh()} disabled={loading} aria-label="Refresh device list"><RefreshCw size={15}/></button>
      </div>
      {error && <div className="rds-error" role="alert">{error}</div>}
      {loading ? <div className="rds-loading"><i/><span>Checking device sessions…</span></div>
        : sessions.length === 0 ? <div className="rds-empty">No remembered devices are registered yet. This browser will appear here after the next sign-in.</div>
        : <div className="rds-list">{sessions.map((item,index)=>{
          const Icon=item.deviceLabel.toLowerCase().includes("android")||item.deviceLabel.toLowerCase().includes("ios")?Smartphone:Laptop;
          return <article className={"rds-device "+(item.isCurrent?"is-current":"")} key={item.id} style={{"--rds-index":index} as React.CSSProperties}>
            <span className="rds-device-icon"><Icon size={17}/></span>
            <div className="rds-device-main">
              <div className="rds-device-title"><strong>{item.deviceLabel}</strong>{item.isCurrent&&<span className="rds-current">THIS DEVICE</span>}</div>
              <div className="rds-device-meta"><span><Clock3 size={12}/> Last active {dateLabel(item.lastSeenAt)}</span><span>{item.rememberDevice?"Remembered · up to 30 days":"Short session"}</span></div>
            </div>
            <div className="rds-device-actions">
              <small>Expires {dateLabel(item.absoluteExpiresAt)}</small>
              {item.isCurrent ? <span className="rds-you">Current session</span> : <button type="button" onClick={()=>void revoke(item.id)} disabled={busyId===item.id}><LogOut size={13}/>{busyId===item.id?"Signing out…":"Sign out"}</button>}
            </div>
          </article>;
        })}</div>}
      <div className="rds-footnote">Device names are approximate browser and operating-system descriptions. QuickPay uses a random session identifier, not a hardware fingerprint.</div>
    </section>
  );
}
