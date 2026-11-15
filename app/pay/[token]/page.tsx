"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useParams } from "next/navigation";
import { LockKeyhole, QrCode, ShieldCheck, Store } from "lucide-react";
import "../../business/business.css";
import "./public-pay.css";

type PayProfile = {
  business: { name: string; logo_url: string | null; brand_primary_color: string; brand_accent_color: string };
  staffName: string;
  paymentReady: boolean;
  taxReady: boolean;
};

export default function PublicStaffPayPage() {
  const params = useParams<{ token: string }>();
  const [profile, setProfile] = useState<PayProfile | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/public-pay/" + encodeURIComponent(params.token));
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "This payment profile is unavailable.");
        // Count a scan only after the actual page has loaded, not from link previews or GET retries.
        await fetch("/api/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: params.token }) });
        if (!cancelled) setProfile(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "This payment profile is unavailable.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (params.token) void load();
    return () => { cancelled = true; };
  }, [params.token]);

  if (loading) return <main className="qp-public-pay"><div className="qp-public-pay-card">Loading business profile…</div></main>;
  if (error || !profile) return <main className="qp-public-pay"><div className="qp-public-pay-card"><span className="qp-public-pay-logo"><QrCode size={28}/></span><h1>Payment profile unavailable</h1><p className="qp-public-pay-staff">{error || "This QR code may have been paused."}</p><a className="qp-secondary-button" href="/">Return to QuickPay</a></div></main>;

  const style = { "--brand-primary": profile.business.brand_primary_color, "--brand-accent": profile.business.brand_accent_color } as CSSProperties;
  return (
    <main className="qp-public-pay" style={style}>
      <section className="qp-public-pay-card">
        <span className="qp-public-pay-logo" style={{ background: profile.business.brand_primary_color + "16", color: profile.business.brand_primary_color }}>
          {profile.business.logo_url ? <img src={profile.business.logo_url} alt={profile.business.name + " logo"}/> : <Store size={29}/>}
        </span>
        <h1>{profile.business.name}</h1>
        <p className="qp-public-pay-staff">Assisted by {profile.staffName}</p>
        <div className="qp-public-pay-divider"/>
        <div className="qp-public-pay-state">
          <strong>{profile.paymentReady ? "Payment setup is being finalised" : "Payments are not available yet"}</strong>
          <p>This business profile is active, but its payment provider has not completed QuickPay activation. Please contact the business to arrange payment.</p>
        </div>
        <div className="qp-public-pay-divider"/>
        <div className="qp-public-pay-footer"><ShieldCheck size={13} style={{ verticalAlign:"middle", marginRight:5 }}/>Secure business payment profile · <LockKeyhole size={12} style={{ verticalAlign:"middle", marginLeft:3, marginRight:3 }}/>QuickPay</div>
      </section>
    </main>
  );
}
