import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
const CAMPAIGN = "barcelona_espanyol_2027";

function contributionStatus(amount: number, refunded: number) {
  if (refunded >= amount) return "refunded";
  if (refunded > 0) return "partially_refunded";
  return "paid";
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !webhookSecret) return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  const raw = await request.text();
  const stripe = new Stripe(secret);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  try {
    const db = supabaseAdmin();
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.payment_status === "paid" && session.amount_total && session.amount_total > 0) {
        const email = session.customer_details?.email || session.customer_email ||
          session.metadata?.supporter_email || session.metadata?.customer_email || "";
        const paymentIntentId = typeof session.payment_intent === "string"
          ? session.payment_intent : session.payment_intent?.id || null;
        const metadata = session.metadata || {};
        const isDirectFundraiser = metadata.fundraiser === CAMPAIGN && !metadata.base_amount_pence;

        if (isDirectFundraiser) {
          if (!email) throw new Error("Fundraiser payment has no supporter email.");
          const { error } = await db.from("fundraising_contributions").upsert({
            stripe_session_id: session.id,
            stripe_payment_intent_id: paymentIntentId,
            amount_pence: session.amount_total,
            currency: (session.currency || "gbp").toLowerCase(),
            status: "paid",
            supporter_name: metadata.supporter_name || null,
            supporter_email: email.toLowerCase(),
            supporter_message: metadata.supporter_message || null,
            anonymous: metadata.anonymous === "true",
            refunded_pence: 0,
            paid_at: new Date().toISOString()
          }, { onConflict: "stripe_session_id", ignoreDuplicates: true });
          if (error) throw error;
        } else {
          const basePence = Math.max(0, Math.min(session.amount_total, Number(metadata.base_amount_pence) || session.amount_total));
          const { error } = await db.from("payment_transactions").upsert({
            stripe_session_id: session.id,
            stripe_payment_intent_id: paymentIntentId,
            amount_pence: basePence,
            currency: (session.currency || "gbp").toUpperCase(),
            status: "paid",
            staff_id: metadata.staff_id || null,
            reference: metadata.reference || null,
            customer_email: email.toLowerCase() || null,
            paid_at: new Date().toISOString()
          }, { onConflict: "stripe_session_id", ignoreDuplicates: true });
          if (error) throw error;

          const donationPence = Math.max(0, Math.min(1000000, Number(metadata.fundraiser_donation_pence) || 0));
          if (donationPence > 0) {
            if (!email) throw new Error("Fundraiser add-on has no supporter email.");
            const { error: donationError } = await db.from("fundraising_contributions").upsert({
              stripe_session_id: session.id,
              stripe_payment_intent_id: paymentIntentId,
              amount_pence: donationPence,
              currency: (session.currency || "gbp").toLowerCase(),
              status: "paid",
              supporter_name: null,
              supporter_email: email.toLowerCase(),
              supporter_message: null,
              anonymous: true,
              refunded_pence: 0,
              paid_at: new Date().toISOString()
            }, { onConflict: "stripe_session_id", ignoreDuplicates: true });
            if (donationError) throw donationError;
          }
        }
      }
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object as Stripe.Charge;
      const paymentIntentId = typeof charge.payment_intent === "string"
        ? charge.payment_intent : charge.payment_intent?.id;

      if (paymentIntentId) {
        const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
        const metadata = paymentIntent.metadata || {};
        const isDirectFundraiser = metadata.fundraiser === CAMPAIGN && !metadata.base_amount_pence;

        if (isDirectFundraiser) {
          const { data, error } = await db.from("fundraising_contributions")
            .select("amount_pence").eq("stripe_payment_intent_id", paymentIntentId).maybeSingle();
          if (error) throw error;
          if (data) {
            const amount = Number(data.amount_pence);
            const refunded = Math.min(amount, charge.amount_refunded);
            const { error: updateError } = await db.from("fundraising_contributions").update({
              status: contributionStatus(amount, refunded),
              refunded_pence: refunded,
              updated_at: new Date().toISOString()
            }).eq("stripe_payment_intent_id", paymentIntentId);
            if (updateError) throw updateError;
          }
        } else {
          const { data: payment, error: paymentReadError } = await db.from("payment_transactions")
            .select("amount_pence").eq("stripe_payment_intent_id", paymentIntentId).maybeSingle();
          if (paymentReadError) throw paymentReadError;

          if (payment) {
            const baseAmount = Math.max(0, Number(payment.amount_pence));
            const baseRefund = Math.min(baseAmount, charge.amount_refunded);
            const { error: paymentUpdateError } = await db.from("payment_transactions").update({
              status: baseRefund >= baseAmount ? "refunded" : "paid",
              refunded_pence: baseRefund,
              updated_at: new Date().toISOString()
            }).eq("stripe_payment_intent_id", paymentIntentId);
            if (paymentUpdateError) throw paymentUpdateError;
          }

          const { data: donation, error: donationReadError } = await db.from("fundraising_contributions")
            .select("amount_pence").eq("stripe_payment_intent_id", paymentIntentId).maybeSingle();
          if (donationReadError) throw donationReadError;
          if (donation) {
            // Stripe reports one cumulative charge refund for all line items.
            // Allocate refunds to the service payment first, then the optional fundraiser add-on.
            const baseAmount = Math.max(0, Number(payment?.amount_pence ?? metadata.base_amount_pence ?? 0));
            const donationAmount = Number(donation.amount_pence);
            const donationRefund = Math.min(donationAmount, Math.max(0, charge.amount_refunded - baseAmount));
            const { error: donationUpdateError } = await db.from("fundraising_contributions").update({
              status: contributionStatus(donationAmount, donationRefund),
              refunded_pence: donationRefund,
              updated_at: new Date().toISOString()
            }).eq("stripe_payment_intent_id", paymentIntentId);
            if (donationUpdateError) throw donationUpdateError;
          }
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("webhook_ledger_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Ledger update failed; provider will retry." }, { status: 500 });
  }
}
