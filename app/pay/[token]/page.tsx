"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { LockKeyhole, QrCode, ShieldCheck, Store } from "lucide-react";
import "../../business/business.css";
import "./public-pay.css";

type PayProfile = {
  business: { name: string; logo_url: string | null; brand_primary_color: string; brand_accent_color: string };
  qrType: "business" | "member" | "location";
  staffName: string;
  locationName: string | null;
  paymentReady: boolean;
  taxReady: boolean;
  testMode?: boolean;
};

type PaymentConfirmation = "" | "pending" | "completed" | "failed" | "expired";

export default function PublicStaffPayPage() {
  const params = useParams<{ token: string }>();
  const [profile, setProfile] = useState<PayProfile | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState("1.00");
  const [reference, setReference] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [paymentReturn, setPaymentReturn] = useState("");
  const [paymentConfirmation, setPaymentConfirmation] = useState<PaymentConfirmation>("");
  const [paymentCheckTimedOut, setPaymentCheckTimedOut] = useState(false);
  const checkoutIdempotencyKey = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/public-pay/" + encodeURIComponent(params.token), { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "This payment profile is unavailable.");
        // Count a scan only after the actual page has loaded, not from link previews or GET retries.
        await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: params.token })
        });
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

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const status = query.get("payment") || "";
    const sessionId = query.get("session_id") || "";
    setPaymentReturn(status);
    setPaymentCheckTimedOut(false);
    setPaymentConfirmation(status === "success" ? "pending" : "");

    if (status !== "success" || !sessionId) return;

    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function checkStatus() {
      attempts += 1;
      try {
        const response = await fetch(
          "/api/public-pay/" + encodeURIComponent(params.token) +
          "/status?session_id=" + encodeURIComponent(sessionId),
          { cache: "no-store" }
        );
        if (response.ok) {
          const data = await response.json() as { status?: string };
          if (!cancelled && (data.status === "completed" || data.status === "failed" || data.status === "expired")) {
            setPaymentConfirmation(data.status);
            setPaymentCheckTimedOut(false);
            return;
          }
        }
      } catch {
        // Keep checking. A temporary network issue is not a payment failure.
      }

      if (cancelled) return;
      setPaymentConfirmation("pending");
      if (attempts < 24) {
        timer = setTimeout(checkStatus, 2500);
      } else {
        setPaymentCheckTimedOut(true);
      }
    }

    void checkStatus();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [params.token]);

  function clearPaymentReturn() {
    const url = new URL(window.location.href);
    url.searchParams.delete("payment");
    url.searchParams.delete("session_id");
    window.history.replaceState(window.history.state, "", url);
    checkoutIdempotencyKey.current = null;
    setPaymentReturn("");
    setPaymentConfirmation("");
    setPaymentCheckTimedOut(false);
    setCheckoutError("");
    setSubmitting(false);
  }

  async function startCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setCheckoutError("");
    try {
      const idempotencyKey = checkoutIdempotencyKey.current || crypto.randomUUID();
      checkoutIdempotencyKey.current = idempotencyKey;
      const response = await fetch("/api/public-pay/" + encodeURIComponent(params.token) + "/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ amount, reference, customerEmail })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "We could not start checkout.");
      if (typeof data.url !== "string" || !data.url.startsWith("https://checkout.stripe.com/")) {
        throw new Error("The payment provider returned an invalid checkout address.");
      }
      window.location.assign(data.url);
    } catch (e) {
      setCheckoutError(e instanceof Error ? e.message : "We could not start checkout.");
      // Keep the same idempotency key so a retry cannot create a duplicate session.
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
        <p className="qp-public-pay-staff">
          {profile.qrType === "member"
            ? `Team member: ${profile.staffName}`
            : profile.qrType === "location"
              ? `Location: ${profile.locationName || profile.staffName}`
              : "Business-wide payment"}
        </p>
        <div className="qp-public-pay-divider"/>
        {profile.testMode && <div className="qp-public-pay-test"><strong>TEST MODE · NO REAL MONEY MOVES</strong><span>This checkout is for integration testing only.</span></div>}
        {paymentReturn === "success" ? (
          <div className="qp-public-pay-state" aria-live="polite">
            {paymentConfirmation === "completed" ? (
              <>
                <strong>Payment confirmed</strong>
                <p>Stripe has confirmed this test payment and QuickPay has recorded it in the business transaction ledger.</p>
                <button className="qp-secondary-button" type="button" onClick={clearPaymentReturn}>Make another test payment</button>
              </>
            ) : paymentConfirmation === "failed" || paymentConfirmation === "expired" ? (
              <>
                <strong>{paymentConfirmation === "expired" ? "Checkout expired" : "Payment not completed"}</strong>
                <p>{paymentConfirmation === "expired" ? "This checkout session expired before payment was confirmed." : "Stripe reported that this checkout did not complete successfully."}</p>
                <button className="qp-secondary-button" type="button" onClick={clearPaymentReturn}>Return to payment form</button>
              </>
            ) : (
              <>
                <strong>{paymentCheckTimedOut ? "Still waiting for confirmation" : "Confirming your payment…"}</strong>
                <p>{paymentCheckTimedOut
                  ? "Stripe has not sent QuickPay a final confirmation yet. Do not pay again while this payment is being checked. Contact the business if the status does not update."
                  : "The return from Stripe is not proof of payment. QuickPay is checking the signed provider notification before showing this payment as confirmed."}</p>
              </>
            )}
          </div>
        ) : paymentReturn === "cancelled" ? (
          <div className="qp-public-pay-state">
            <strong>Payment cancelled</strong>
            <p>No completed payment was recorded. You can return to the form to try again.</p>
            <button className="qp-secondary-button" type="button" onClick={clearPaymentReturn}>Return to payment form</button>
          </div>
        ) : profile.paymentReady ? (
          <form className="qp-public-pay-form" onSubmit={startCheckout}>
            <label>Amount to pay
              <span className="qp-public-pay-amount"><b>£</b><input type="number" inputMode="decimal" min="0.50" max="10000" step="0.01" required value={amount} disabled={submitting} onChange={event=>{checkoutIdempotencyKey.current=null;setAmount(event.target.value);}}/></span>
            </label>
            <label>Payment reference <span className="qp-public-pay-optional">Optional</span>
              <input type="text" maxLength={120} value={reference} disabled={submitting} onChange={event=>{checkoutIdempotencyKey.current=null;setReference(event.target.value);}} placeholder="e.g. Order or job reference"/>
            </label>
            <label>Email receipt <span className="qp-public-pay-optional">Optional</span>
              <input type="email" maxLength={254} value={customerEmail} disabled={submitting} onChange={event=>{checkoutIdempotencyKey.current=null;setCustomerEmail(event.target.value);}} placeholder="you@example.com"/>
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
