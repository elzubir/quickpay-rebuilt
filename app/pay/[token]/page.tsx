"use client";

import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { LockKeyhole, QrCode, ShieldCheck, Store } from "lucide-react";
import "../../business/business.css";
import "./public-pay.css";

type PayProfile = {
  business: { name: string; logo_url: string | null; brand_primary_color: string; brand_accent_color: string };
  staffName: string;
  paymentReady: boolean;
  taxReady: boolean;
  testMode?: boolean;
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

  const [amount, setAmount] = useState("1.00");
  const [reference, setReference] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [paymentReturn, setPaymentReturn] = useState("");

  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("payment") || "";
    setPaymentReturn(status);
  }, []);

  async function startCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setCheckoutError("");
    try {
      const response = await fetch("/api/public-pay/" + encodeURIComponent(params.token) + "/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ amount, reference, customerEmail })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "We could not start checkout.");
      if (typeof data.url !== "string" || !data.url.startsWith("https://checkout.stripe.com/")) {
        throw new Error("The payment provider returned an invalid checkout address.");
      }
      window.location.assign(data.url);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "We could not start checkout.");
      setSubmitting(false);
    }
  }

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
        <p className="qp-public-pay-staff">Staff member: {profile.staffName}</p>
        <div className="qp-public-pay-divider"/>
        {profile.testMode && profile.paymentReady && <div className="qp-public-pay-test"><strong>TEST MODE · NO REAL MONEY MOVES</strong><span>This checkout is for integration testing only.</span></div>}
        {paymentReturn === "success" ? (
          <div className="qp-public-pay-state">
            <strong>Checkout completed</strong>
            <p>Stripe is confirming the test payment. The business ledger updates only after a verified provider notification; this return page is not proof of settlement.</p>
          </div>
        ) : paymentReturn === "cancelled" ? (
          <div className="qp-public-pay-state">
            <strong>Payment cancelled</strong>
            <p>No payment was completed. You can return to the form or contact the business.</p>
          </div>
        ) : profile.paymentReady ? (
          <form className="qp-public-pay-form" onSubmit={startCheckout}>
            <label>Amount to pay
              <span className="qp-public-pay-amount"><b>£</b><input type="number" inputMode="decimal" min="0.50" max="10000" step="0.01" required value={amount} onChange={event=>setAmount(event.target.value)}/></span>
            </label>
            <label>Payment reference <span className="qp-public-pay-optional">Optional</span>
              <input type="text" maxLength={120} value={reference} onChange={event=>setReference(event.target.value)} placeholder="e.g. Order or job reference"/>
            </label>
            <label>Email receipt <span className="qp-public-pay-optional">Optional</span>
              <input type="email" maxLength={254} value={customerEmail} onChange={event=>setCustomerEmail(event.target.value)} placeholder="you@example.com"/>
            </label>
            {checkoutError && <p className="qp-public-pay-error" role="alert">{checkoutError}</p>}
            <button className="qp-public-pay-submit" type="submit" disabled={submitting}>{submitting ? "Opening secure checkout…" : "Continue to secure checkout"}</button>
            <p className="qp-public-pay-security"><LockKeyhole size={13}/> Card details are entered on Stripe's secure checkout and are not stored by QuickPay.</p>
          </form>
        ) : (
          <div className="qp-public-pay-state">
            <strong>Payments are not available yet</strong>
            <p>This business has not completed payment-provider verification. Please contact the business to arrange payment.</p>
          </div>
        )}
        <div className="qp-public-pay-divider"/>
        <div className="qp-public-pay-footer"><ShieldCheck size={14}/> Business profile · QuickPay</div>
      </section>
    </main>
  );
}
