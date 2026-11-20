import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { allocateCombinedRefund, getRefundStatus } from "@/lib/payment-ledger.mjs";

export const runtime = "nodejs";
const CAMPAIGN = "barcelona_espanyol_2027";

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

  const db = supabaseAdmin();
  let leaseToken: string | null = null;
  try {
    // Claim the event in one database statement. The unique event ID plus a
    // lease prevents two concurrent Stripe deliveries from running the ledger
    // mutations at the same time. A failed or abandoned lease can be reclaimed.
    const { data: claimRows, error: claimError } = await db.rpc("quickpay_claim_stripe_webhook_event", {
      p_stripe_event_id: event.id,
      p_event_type: event.type,
      p_connected_account_id: event.account || null,
      p_livemode: event.livemode,
      p_lease_seconds: 120
    });
    if (claimError) throw claimError;
    const claim = Array.isArray(claimRows) ? claimRows[0] : null;
    if (!claim) throw new Error("Webhook event claim returned no result.");

    if (claim.claimed !== true) {
      if (claim.terminal === true) {
        return NextResponse.json({ received: true, duplicate: true });
      }
      // Return a 5xx so Stripe retries after the other delivery finishes or its
      // lease expires. A 2xx here could permanently acknowledge abandoned work.
      return NextResponse.json({ error: "This webhook event is already being processed." }, { status: 500 });
    }

    leaseToken = typeof claim.lease_token === "string" ? claim.lease_token : null;
    if (!leaseToken) throw new Error("Webhook event claim did not provide a processing lease.");

    // This endpoint is deliberately the legacy platform-account webhook only.
    // Never treat a connected-account event as a platform payment.
    if (event.account) {
      const { data: finished, error } = await db.rpc("quickpay_finish_stripe_webhook_event", {
        p_stripe_event_id: event.id,
        p_lease_token: leaseToken,
        p_status: "ignored",
        p_error: "Connected-account event requires the dedicated Connect webhook flow."
      });
      if (error || finished !== true) throw error || new Error("Could not finish the ignored webhook event.");
      return NextResponse.json({ received: true, ignored: true });
    }

    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.payment_status === "paid" && session.amount_total && session.amount_total > 0) {
        const currency = (session.currency || "").toLowerCase();
        if (currency !== "gbp") throw new Error("QuickPay legacy checkout received a non-GBP payment.");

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
            currency,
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
          const basePence = metadata.base_amount_pence === undefined
            ? session.amount_total : Number(metadata.base_amount_pence);
          const donationPence = metadata.fundraiser_donation_pence === undefined
            ? 0 : Number(metadata.fundraiser_donation_pence);
          if (!Number.isSafeInteger(basePence) || basePence <= 0 ||
              !Number.isSafeInteger(donationPence) || donationPence < 0 ||
              basePence + donationPence !== session.amount_total) {
            throw new Error("Checkout amount metadata does not match the verified Stripe total.");
          }

          const { error } = await db.from("payment_transactions").upsert({
            stripe_session_id: session.id,
            stripe_payment_intent_id: paymentIntentId,
            amount_pence: basePence,
            currency,
            status: "paid",
            staff_id: metadata.staff_id || null,
            reference: metadata.reference || null,
            customer_email: email.toLowerCase() || null,
            paid_at: new Date().toISOString()
          }, { onConflict: "stripe_session_id", ignoreDuplicates: true });
          if (error) throw error;

          if (donationPence > 0) {
            if (!email) throw new Error("Fundraiser add-on has no supporter email.");
            const { error: donationError } = await db.from("fundraising_contributions").upsert({
              stripe_session_id: session.id,
              stripe_payment_intent_id: paymentIntentId,
              amount_pence: donationPence,
              currency,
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
              status: getRefundStatus(amount, refunded),
              refunded_pence: refunded,
              updated_at: new Date().toISOString()
            }).eq("stripe_payment_intent_id", paymentIntentId);
            if (updateError) throw updateError;
          }
        } else {
          const { data: payment, error: paymentReadError } = await db.from("payment_transactions")
            .select("amount_pence").eq("stripe_payment_intent_id", paymentIntentId).maybeSingle();
          if (paymentReadError) throw paymentReadError;

          const { data: donation, error: donationReadError } = await db.from("fundraising_contributions")
            .select("amount_pence").eq("stripe_payment_intent_id", paymentIntentId).maybeSingle();
          if (donationReadError) throw donationReadError;

          if (payment || donation) {
            const baseAmount = Math.max(0, Number(payment?.amount_pence ?? metadata.base_amount_pence ?? 0));
            const donationAmount = Math.max(0, Number(donation?.amount_pence ?? metadata.fundraiser_donation_pence ?? 0));
            const allocation = allocateCombinedRefund(charge.amount_refunded, baseAmount, donationAmount);

            if (payment) {
              const { error: paymentUpdateError } = await db.from("payment_transactions").update({
                status: getRefundStatus(baseAmount, allocation.baseRefundPence),
                refunded_pence: allocation.baseRefundPence,
                updated_at: new Date().toISOString()
              }).eq("stripe_payment_intent_id", paymentIntentId);
              if (paymentUpdateError) throw paymentUpdateError;
            }

            if (donation) {
              const { error: donationUpdateError } = await db.from("fundraising_contributions").update({
                status: getRefundStatus(donationAmount, allocation.donationRefundPence),
                refunded_pence: allocation.donationRefundPence,
                updated_at: new Date().toISOString()
              }).eq("stripe_payment_intent_id", paymentIntentId);
              if (donationUpdateError) throw donationUpdateError;
            }
          }
        }
      }
    }

    const { data: finished, error: finishError } = await db.rpc("quickpay_finish_stripe_webhook_event", {
      p_stripe_event_id: event.id,
      p_lease_token: leaseToken,
      p_status: "processed",
      p_error: null
    });
    if (finishError || finished !== true) throw finishError || new Error("Webhook processing lease was lost before completion.");

    return NextResponse.json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown webhook processing error";
    if (leaseToken) {
      const { error: failureRecordError } = await db.rpc("quickpay_finish_stripe_webhook_event", {
        p_stripe_event_id: event.id,
        p_lease_token: leaseToken,
        p_status: "failed",
        p_error: message.slice(0, 500)
      });
      if (failureRecordError) console.error("webhook_failure_record_error", failureRecordError.message);
    }
    console.error("webhook_ledger_error", message);
    return NextResponse.json({ error: "Ledger update failed; provider will retry." }, { status: 500 });
  }
}
