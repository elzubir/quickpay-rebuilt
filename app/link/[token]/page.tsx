"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, CreditCard, Link2, LockKeyhole, ShieldCheck, Store } from "lucide-react";
import "../../business/business.css";
import "./public-link.css";

type PublicLink = {
  link: { title: string; description: string | null; amount_mode: "fixed" | "customer_choice"; amount_pence: number | null; minimum_amount_pence: number | null; maximum_amount_pence: number | null; currency: string; allow_tips: boolean };
  business: { name: string; logo_url: string | null; brand_primary_color: string; support_email: string | null };
  paymentReady: boolean;
};

export default function PublicPaymentLinkPage() {
  const params = useParams<{ token: string }>();
  const [data, setData] = useState<PublicLink | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState("");
  useEffect(() => {
    let cancelled = false;
    fetch("/api/public-link/" + encodeURIComponent(params.token))
      .then(async response => { const body = await response.json(); if (!response.ok) throw new Error(body.error || "This link is unavailable."); return body as PublicLink; })
      .then(body => { if (!cancelled) { setData(body); if (body.link.amount_pence) setAmount((body.link.amount_pence / 100).toFixed(2)); } })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : "This link is unavailable."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [params.token]);
  const p = data?.business.brand_primary_color || "#10212B";
  return <main className="qp-public-pay qp-public-link">
    <section className="qp-public-pay-card">
      <span className="qp-public-pay-logo" style={{ color: p, background: p + "16" }}>{data?.business.logo_url ? <img src={data.business.logo_url} alt=""/> : <Store size={28}/>}</span>
      {loading ? <><span className="qp-eyebrow">QUICKPAY / PAYMENT LINK</span><h1>Loading payment details…</h1></> :
      error || !data ? <><span className="qp-eyebrow">LINK UNAVAILABLE</span><h1>We couldn't open this link.</h1><p>{error}</p></> :
      <>
        <span className="qp-eyebrow">PAYMENT REQUEST</span>
        <h1>{data.link.title}</h1>
        <p className="qp-public-pay-staff">{data.business.name}</p>
        {data.link.description && <p>{data.link.description}</p>}
        <div className="qp-public-link-amount">
          {data.link.amount_mode === "fixed" ? <strong>£{((data.link.amount_pence || 0) / 100).toFixed(2)}</strong> :
            <label>Choose an amount (£)<input type="number" min={data.link.minimum_amount_pence ? (data.link.minimum_amount_pence / 100).toFixed(2) : "0.50"} max={data.link.maximum_amount_pence ? (data.link.maximum_amount_pence / 100).toFixed(2) : undefined} step="0.01" value={amount} onChange={e => setAmount(e.target.value)}/></label>}
        </div>
        <div className="qp-public-pay-state">
          <strong>{data.paymentReady ? "Payment provider connected" : "Payments are not active yet"}</strong>
          <p>{data.paymentReady ? "This payment link is ready for its payment flow to be enabled." : "The business has created this payment link, but QuickPay's connected-account checkout is not yet enabled. Contact the business to arrange payment."}</p>
        </div>
        {!data.paymentReady && data.business.support_email && <a className="qp-secondary-button" href={"mailto:" + data.business.support_email}>Contact the business</a>}
      </>}
      <div className="qp-public-pay-footer"><ShieldCheck size={13}/> Secure link hosted by QuickPay <LockKeyhole size={12}/></div>
      <a className="qp-public-link-back" href="/"><ArrowLeft size={14}/> QuickPay</a>
    </section>
  </main>;
}
