"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, CreditCard, LockKeyhole, ShieldCheck, Store } from "lucide-react";
import "../../business/business.css";
import "./public-link.css";

type PublicLink = {
  link: {
    title: string;
    description: string | null;
    amount_mode: "fixed" | "customer_choice";
    amount_pence: number | null;
    minimum_amount_pence: number | null;
    maximum_amount_pence: number | null;
    currency: string;
    allow_tips: boolean;
  };
  business: { name: string; logo_url: string | null; brand_primary_color: string; support_email: string | null };
  paymentReady: boolean;
  testMode?: boolean;
};

type PaymentConfirmation = "" | "pending" | "completed" | "failed" | "expired";

export default function PublicPaymentLinkPage() {
  const params = useParams<{ token: string }>();
  const [data, setData] = useState<PublicLink | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState("1.00");
  const [tipAmount, setTipAmount] = useState("0.00");
  const [customerEmail, setCustomerEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [paymentReturn, setPaymentReturn] = useState("");
  const [paymentConfirmation, setPaymentConfirmation] = useState<PaymentConfirmation>("");
  const [paymentCheckTimedOut, setPaymentCheckTimedOut] = useState(false);
  const checkoutIdempotencyKey = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/public-link/" + encodeURIComponent(params.token), { cache: "no-store" })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "This link is unavailable.");
        return body as PublicLink;
      })
      .then(body => {
        if (cancelled) return;
        setData(body);
        const initialPence = body.link.amount_pence || body.link.minimum_amount_pence || 100;
        setAmount((initialPence / 100).toFixed(2));
        setTipAmount("0.00");
      })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : "This link is unavailable."); })
      .finally(() => { if (!cancelled) setLoading(false); });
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
          "/api/public-link/" + encodeURIComponent(params.token) +
          "/status?session_id=" + encodeURIComponent(sessionId),
          { cache: "no-store" }
        );
        if (response.ok) {
          const result = await response.json() as { status?: string };
          if (!cancelled && (result.status === "completed" || result.status === "failed" || result.status === "expired")) {
            setPaymentConfirmation(result.status);
            setPaymentCheckTimedOut(false);
            return;
          }
        }
      } catch {
        // A temporary network failure is not a payment failure; retry the status lookup.
      }
      if (cancelled) return;
      setPaymentConfirmation("pending");
      if (attempts < 24) timer = setTimeout(checkStatus, 2500);
      else setPaymentCheckTimedOut(true);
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
      const response = await fetch("/api/public-link/" + encodeURIComponent(params.token) + "/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ amount, tipAmount, customerEmail })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "We could not start checkout.");
      if (typeof body.url !== "string" || !body.url.startsWith("https://checkout.stripe.com/")) {
        throw new Error("The payment provider returned an invalid checkout address.");
      }
      window.location.assign(body.url);
    } catch (e) {
      setCheckoutError(e instanceof Error ? e.message : "We could not start checkout.");
      // Reuse the same idempotency key if the customer retries the same request.
      setSubmitting(false);
    }
  }

  const primary = data?.business.brand_primary_color || "#10212B";
  const link = data?.link;
  return (
    <main className="qp-public-pay qp-public-link">
      <section className="qp-public-pay-card">
        <span className="qp-public-pay-logo" style={{ color: primary, background: primary + "16" }}>
          {data?.business.logo_url ? <img src={data.business.logo_url} alt={data.business.name + " logo"}/> : <Store size={28}/>}
        </span>
        {loading ? (
          <><span className="qp-eyebrow">QUICKPAY / PAYMENT LINK</span><h1>Loading payment details…</h1></>
        ) : error || !data || !link ? (
          <><span className="qp-eyebrow">LINK UNAVAILABLE</span><h1>We couldn't open this link.</h1><p>{error || "This payment link is unavailable."}</p></>
        ) : (
          <>
            <span className="qp-eyebrow">PAYMENT REQUEST</span>
            <h1>{link.title}</h1>
            <p className="qp-public-pay-staff">{data.business.name}</p>
            {link.description && <p>{link.description}</p>}
            {data.testMode && <div className="qp-public-pay-test"><strong>TEST MODE · NO REAL MONEY MOVES</strong><span>This checkout is for integration testing only.</span></div>}

            {paymentReturn === "success" ? (
              <div className="qp-public-pay-state" aria-live="polite">
                {paymentConfirmation === "completed" ? (
                  <>
                    <strong>Payment confirmed</strong>
                    <p>Stripe has confirmed this test payment and QuickPay has recorded it in the business transaction ledger.</p>
                    <button className="qp-secondary-button" type="button" onClick={clearPaymentReturn}>Close payment confirmation</button>
                  </>
                ) : paymentConfirmation === "failed" || paymentConfirmation === "expired" ? (
                  <>
                    <strong>{paymentConfirmation === "expired" ? "Checkout expired" : "Payment not completed"}</strong>
                    <p>{paymentConfirmation === "expired" ? "This checkout session expired before payment was confirmed." : "Stripe reported that this checkout did not complete successfully."}</p>
                    <button className="qp-secondary-button" type="button" onClick={clearPaymentReturn}>Return to payment link</button>
                  </>
                ) : (
                  <>
                    <strong>{paymentCheckTimedOut ? "Still waiting for confirmation" : "Confirming your payment…"}</strong>
                    <p>{paymentCheckTimedOut
                      ? "Stripe has not sent QuickPay a final confirmation yet. Do not pay again while this payment is being checked. Contact the business if the status does not update."
                      : "The redirect from Stripe is not proof of payment. QuickPay is checking the signed provider notification before showing this payment as confirmed."}</p>
                  </>
                )}
              </div>
            ) : paymentReturn === "cancelled" ? (
              <div className="qp-public-pay-state">
                <strong>Payment cancelled</strong>
                <p>No completed payment was recorded. You can return to this link to try again.</p>
                <button className="qp-secondary-button" type="button" onClick={clearPaymentReturn}>Return to payment link</button>
              </div>
            ) : data.paymentReady ? (
              <form className="qp-public-pay-form" onSubmit={startCheckout}>
                <div className="qp-public-link-amount">
                  {link.amount_mode === "fixed" ? (
                    <strong>£{((link.amount_pence || 0) / 100).toFixed(2)}</strong>
                  ) : (
                    <label>Choose an amount (£)
                      <input
                        type="number"
                        min={link.minimum_amount_pence ? (link.minimum_amount_pence / 100).toFixed(2) : "0.50"}
                        max={link.maximum_amount_pence ? (link.maximum_amount_pence / 100).toFixed(2) : "10000"}
                        step="0.01"
                        required
                        value={amount}
                        disabled={submitting}
                        onChange={e=>{checkoutIdempotencyKey.current=null;setAmount(e.target.value);}}
                      />
                    </label>
                  )}
                </div>
                {link.allow_tips && (
                  <label>Optional tip (£)
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="10000"
                      step="0.01"
                      value={tipAmount}
                      disabled={submitting}
                      onChange={e=>{checkoutIdempotencyKey.current=null;setTipAmount(e.target.value);}}
                    />
                    <span className="qp-public-pay-optional">Added to the business payment</span>
                  </label>
                )}
                <label>Email receipt <span className="qp-public-pay-optional">Optional</span>
                  <input
                    type="email"
                    maxLength={254}
                    value={customerEmail}
                    disabled={submitting}
                    onChange={e=>{checkoutIdempotencyKey.current=null;setCustomerEmail(e.target.value);}}
                    placeholder="you@example.com"
                  />
                </label>
                {checkoutError && <p className="qp-public-pay-error" role="alert">{checkoutError}</p>}
                <button className="qp-public-pay-submit" type="submit" disabled={submitting}>
                  {submitting ? "Opening secure checkout…" : "Continue to secure checkout"}
                </button>
                <p className="qp-public-pay-security"><LockKeyhole size={13}/> Card details are entered on Stripe's secure checkout and are not stored by QuickPay.</p>
              </form>
            ) : (
              <div className="qp-public-pay-state">
                <strong>Payments are not active yet</strong>
                <p>The business has created this payment link, but its connected payment account is not yet ready. Please contact the business to arrange payment.</p>
              </div>
            )}
            {!data.paymentReady && data.business.support_email && <a className="qp-secondary-button" href={"mailto:" + data.business.support_email}>Contact the business</a>}
          </>
        )}
        <div className="qp-public-pay-footer"><ShieldCheck size={13}/> Secure link hosted by QuickPay <LockKeyhole size={12}/></div>
        <a className="qp-public-link-back" href="/"><ArrowLeft size={14}/> QuickPay</a>
      </section>
    </main>
  );
}
