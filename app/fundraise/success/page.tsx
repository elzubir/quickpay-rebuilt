import Link from "next/link";
import Stripe from "stripe";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getStripeTestSecret } from "@/lib/stripe-test-mode.mjs";
export const dynamic = "force-dynamic";
export default async function FundraiseSuccess({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id } = await searchParams;
  let verified = false;
  const stripeSecret = getStripeTestSecret();
  if (session_id && stripeSecret) {
    try {
      const stripe = new Stripe(stripeSecret);
      const session = await stripe.checkout.sessions.retrieve(session_id);
      verified = session.livemode === false && session.payment_status === "paid" && session.metadata?.fundraiser === "barcelona_espanyol_2027" && !!session.amount_total;
      if (verified) {
        const email = session.customer_details?.email || session.customer_email || session.metadata?.supporter_email || "";
        if (email) {
          const { error } = await supabaseAdmin().from("fundraising_contributions").upsert({
            stripe_session_id: session.id,
            stripe_payment_intent_id: typeof session.payment_intent === "string" ? session.payment_intent : null,
            amount_pence: session.amount_total,
            currency: (session.currency || "gbp").toLowerCase(),
            status: "paid",
            supporter_name: session.metadata?.supporter_name || null,
            supporter_email: email.toLowerCase(),
            supporter_message: session.metadata?.supporter_message || null,
            anonymous: session.metadata?.anonymous === "true",
            refunded_pence: 0,
            paid_at: new Date().toISOString()
          }, { onConflict: "stripe_session_id", ignoreDuplicates: true });
          if (error) console.error("fundraise_confirm_error", error.message);
        } else verified = false;
      }
    } catch { verified = false; }
  }
  return <main className="fundraise-page fr-success"><div className="fr-success-card"><span className="fr-success-icon"><CheckCircle2 size={34}/></span><h1>{verified ? "Thank you for backing the dream." : "We’re checking your payment."}</h1><p>{verified ? "Stripe confirms your contribution was paid. Your support has been recorded for the Barcelona football training fundraiser." : "This page alone is not proof of payment. If you completed checkout, the payment provider will confirm it and our records may update shortly."}</p><Link className="fr-primary" href="/fundraise">Return to fundraiser <ArrowRight size={17}/></Link><p className="fr-small">Target: £10,000 · Independent fundraiser, not an official RCD Espanyol campaign.</p></div></main>;
}
