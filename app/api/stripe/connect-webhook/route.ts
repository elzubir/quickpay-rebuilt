import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getStripeConnectSecret, stripeCheckoutClient } from "@/lib/stripe-connect";

export const runtime = "nodejs";

async function finishEvent(
  db: ReturnType<typeof supabaseAdmin>,
  eventId: string,
  leaseToken: string,
  status: "processed" | "ignored" | "failed",
  error: string | null = null
) {
  const { data, error: finishError } = await db.rpc("quickpay_finish_stripe_webhook_event", {
    p_stripe_event_id: eventId,
    p_lease_token: leaseToken,
    p_status: status,
    p_error: error?.slice(0, 500) || null
  });
  if (finishError || data !== true) throw finishError || new Error("The webhook processing lease could not be completed.");
}

async function applyConnectedRefund(
  db: ReturnType<typeof supabaseAdmin>,
  providerAccountId: string,
  paymentIntentId: string,
  refundedPence: number
) {
  const { data, error } = await db.rpc("quickpay_apply_connected_refund", {
    p_provider: "stripe",
    p_provider_account_id: providerAccountId,
    p_provider_payment_id: paymentIntentId,
    p_total_refund_pence: refundedPence
  });
  if (error) throw error;
  return data === true;
}

async function syncRefundAttempt(
  db: ReturnType<typeof supabaseAdmin>,
  providerAccountId: string,
  refund: Stripe.Refund
) {
  const attemptId = refund.metadata?.quickpay_refund_attempt_id;
  if (!attemptId) return;

  const status = refund.status === "succeeded"
    ? "succeeded"
    : (refund.status === "failed" || refund.status === "canceled" ? "failed" : "pending");
  const { error } = await db.from("business_payment_refund_attempts").update({
    provider_refund_id: refund.id,
    status,
    updated_at: new Date().toISOString()
  }).eq("id", attemptId).eq("provider", "stripe").eq("provider_account_id", providerAccountId);
  if (error) throw error;
}

async function syncRefundLedgerForCharge(
  db: ReturnType<typeof supabaseAdmin>,
  providerAccountId: string,
  charge: Stripe.Charge
) {
  const paymentIntentId = typeof charge.payment_intent === "string"
    ? charge.payment_intent : charge.payment_intent?.id || "";
  if (paymentIntentId && Number.isSafeInteger(charge.amount_refunded) && charge.amount_refunded >= 0) {
    await applyConnectedRefund(db, providerAccountId, paymentIntentId, charge.amount_refunded);
  }
  for (const refund of charge.refunds?.data || []) {
    await syncRefundAttempt(db, providerAccountId, refund);
  }
}


async function syncConnectedDispute(
  db: ReturnType<typeof supabaseAdmin>,
  stripe: Stripe,
  providerAccountId: string,
  dispute: Stripe.Dispute,
  eventType: string,
  eventId: string
) {
  let paymentIntentId = typeof dispute.payment_intent === "string"
    ? dispute.payment_intent
    : dispute.payment_intent?.id || "";
  const chargeId = typeof dispute.charge === "string"
    ? dispute.charge
    : dispute.charge?.id || "";

  if (!paymentIntentId && chargeId) {
    const charge = await stripe.charges.retrieve(chargeId, {}, { stripeAccount: providerAccountId });
    paymentIntentId = typeof charge.payment_intent === "string"
      ? charge.payment_intent
      : charge.payment_intent?.id || "";
  }
  if (!paymentIntentId) throw new Error("The connected-account dispute has no payment-intent reference.");

  const { data: payment, error: paymentError } = await db.from("payment_transactions")
    .select("id,business_id")
    .eq("provider", "stripe")
    .eq("provider_account_id", providerAccountId)
    .eq("provider_payment_id", paymentIntentId)
    .maybeSingle();
  if (paymentError) throw paymentError;
  if (!payment) throw new Error("The disputed payment is not in the QuickPay ledger yet; Stripe should retry the event.");

  // Snapshot webhook deliveries can arrive out of order. Retrieve the latest
  // connected-account dispute before projecting its status into the ledger.
  dispute = await stripe.disputes.retrieve(dispute.id, {}, {
    stripeAccount: providerAccountId
  });

  const isClosedEvent = eventType === "charge.dispute.closed";
  const terminalStatuses = new Set(["won", "lost", "warning_closed", "charge_refunded", "expired"]);
  const closedAt = isClosedEvent || terminalStatuses.has(dispute.status)
    ? new Date().toISOString()
    : null;
  const dueBy = dispute.evidence_details?.due_by;
  const { error } = await db.from("business_payment_disputes").upsert({
    business_id: payment.business_id,
    payment_transaction_id: payment.id,
    provider: "stripe",
    provider_account_id: providerAccountId,
    provider_dispute_id: dispute.id,
    provider_charge_id: chargeId || null,
    provider_payment_id: paymentIntentId,
    amount_pence: dispute.amount,
    currency: dispute.currency.toLowerCase(),
    reason: dispute.reason || null,
    status: dispute.status,
    evidence_due_at: typeof dueBy === "number" && dueBy > 0 ? new Date(dueBy * 1000).toISOString() : null,
    is_charge_refundable: dispute.is_charge_refundable ?? null,
    provider_created_at: new Date(dispute.created * 1000).toISOString(),
    ...(closedAt ? { closed_at: closedAt } : {}),
    updated_at: new Date().toISOString()
  }, { onConflict: "provider,provider_account_id,provider_dispute_id" });
  if (error) throw error;

  if (eventType === "charge.dispute.created" || eventType === "charge.dispute.closed") {
    const title = eventType === "charge.dispute.created"
      ? "A customer payment was disputed"
      : "A payment dispute was closed";
    const severity = eventType === "charge.dispute.created"
      ? "urgent"
      : (dispute.status === "lost" ? "warning" : "info");
    const message = eventType === "charge.dispute.created"
      ? "Stripe opened a dispute on this business payment. Check the evidence deadline and manage the response in your Stripe Dashboard."
      : `Stripe closed the dispute with status: ${dispute.status.replace(/_/g, " ")}. Review the payment and outcome in your Stripe Dashboard.`;
    const { error: notificationError } = await db.from("business_payment_notifications").upsert({
      business_id: payment.business_id,
      payment_transaction_id: payment.id,
      provider: "stripe",
      provider_account_id: providerAccountId,
      provider_event_id: eventId,
      event_category: "dispute",
      severity,
      title,
      message
    }, { onConflict: "provider_event_id", ignoreDuplicates: true });
    if (notificationError) throw notificationError;
  }
}

async function syncConnectedPayout(
  db: ReturnType<typeof supabaseAdmin>,
  stripe: Stripe,
  providerAccountId: string,
  payout: Stripe.Payout,
  eventType: string,
  eventId: string
) {
  // Always project the latest provider state, not a possibly stale webhook snapshot.
  payout = await stripe.payouts.retrieve(payout.id, {}, {
    stripeAccount: providerAccountId
  });

  const { data: account, error: accountError } = await db.from("business_provider_accounts")
    .select("business_id,provider_account_id,livemode")
    .eq("provider", "stripe")
    .eq("provider_account_id", providerAccountId)
    .maybeSingle();
  if (accountError) throw accountError;
  if (!account || account.livemode !== false) {
    throw new Error("The payout account is not linked to a QuickPay test business.");
  }

  // QuickPay's current payment product is GBP-only. Other payout currencies
  // remain visible in Stripe but are not written into a pence-denominated ledger.
  if (payout.currency.toLowerCase() !== "gbp") return;

  const { error } = await db.from("business_provider_payouts").upsert({
    business_id: account.business_id,
    provider: "stripe",
    provider_account_id: providerAccountId,
    provider_payout_id: payout.id,
    amount_pence: payout.amount,
    currency: payout.currency.toLowerCase(),
    status: payout.status,
    arrival_at: payout.arrival_date ? new Date(payout.arrival_date * 1000).toISOString() : null,
    method: payout.method || null,
    payout_type: payout.type || null,
    description: payout.description || null,
    failure_code: payout.failure_code || null,
    provider_created_at: new Date(payout.created * 1000).toISOString(),
    paid_at: payout.status === "paid" ? new Date().toISOString() : null,
    failed_at: payout.status === "failed" ? new Date().toISOString() : null,
    updated_at: new Date().toISOString()
  }, { onConflict: "provider,provider_account_id,provider_payout_id" });
  if (error) throw error;

  if (eventType === "payout.failed") {
    const { error: notificationError } = await db.from("business_payment_notifications").upsert({
      business_id: account.business_id,
      payment_transaction_id: null,
      provider: "stripe",
      provider_account_id: providerAccountId,
      provider_event_id: eventId,
      event_category: "payout",
      severity: "urgent",
      title: "A business payout failed",
      message: `Stripe reported a failed payout of £${(payout.amount / 100).toFixed(2)}. Review the failure reason and payout status in your Payouts section and Stripe Dashboard.`
    }, { onConflict: "provider_event_id", ignoreDuplicates: true });
    if (notificationError) throw notificationError;
  }
}

async function recordPaidCheckout(
  db: ReturnType<typeof supabaseAdmin>,
  stripe: Stripe,
  providerAccountId: string,
  session: Stripe.Checkout.Session
) {
  if (session.payment_status !== "paid") return;
  if (session.currency?.toLowerCase() !== "gbp" || !Number.isSafeInteger(session.amount_total) || !session.amount_total || session.amount_total < 50) {
    throw new Error("Connected checkout amount or currency is invalid.");
  }

  const metadata = session.metadata || {};
  if (!["business_direct", "business_link"].includes(metadata.quickpay_checkout || "") ||
      !metadata.business_id || metadata.provider_account_id !== providerAccountId ||
      (metadata.quickpay_checkout === "business_link" && !metadata.link_id)) {
    throw new Error("Connected checkout metadata does not match a QuickPay business payment.");
  }
  const paymentIntentId = typeof session.payment_intent === "string"
    ? session.payment_intent : session.payment_intent?.id || "";
  if (!paymentIntentId) throw new Error("The paid Checkout Session has no PaymentIntent.");

  const [providerResult, attemptResult] = await Promise.all([
    db.from("business_provider_accounts")
      .select("business_id,provider_account_id,connection_status,livemode")
      .eq("provider", "stripe").eq("provider_account_id", providerAccountId)
      .maybeSingle(),
    db.from("business_payment_checkouts")
      .select("id,business_id,staff_id,qr_code_id,membership_id,business_location_id,payment_link_id,amount_pence,base_amount_pence,tip_amount_pence,reference,status")
      .eq("provider", "stripe").eq("provider_account_id", providerAccountId)
      .eq("provider_checkout_id", session.id).maybeSingle()
  ]);

  if (providerResult.error || attemptResult.error) throw providerResult.error || attemptResult.error;
  const provider = providerResult.data;
  const attempt = attemptResult.data;
  const attemptTotalPence = Number(attempt?.amount_pence);
  const baseAmountPence = Number(attempt?.base_amount_pence ?? attempt?.amount_pence);
  const tipAmountPence = Number(attempt?.tip_amount_pence ?? 0);
  const isPaymentLink = metadata.quickpay_checkout === "business_link";
  if (!provider || !attempt || provider.livemode !== false ||
      attempt.business_id !== metadata.business_id || provider.business_id !== metadata.business_id ||
      !Number.isSafeInteger(attemptTotalPence) || attemptTotalPence !== session.amount_total ||
      !Number.isSafeInteger(baseAmountPence) || !Number.isSafeInteger(tipAmountPence) ||
      baseAmountPence < 50 || tipAmountPence < 0 ||
      baseAmountPence + tipAmountPence !== session.amount_total ||
      (isPaymentLink && (!attempt.payment_link_id || attempt.payment_link_id !== metadata.link_id)) ||
      (!isPaymentLink && attempt.payment_link_id !== null)) {
    throw new Error("The provider account, payment link or checkout attempt could not be reconciled to this business.");
  }
  if (metadata.base_amount_pence && Number(metadata.base_amount_pence) !== baseAmountPence) {
    throw new Error("The checkout base amount does not match the stored payment attempt.");
  }
  if (metadata.tip_amount_pence && Number(metadata.tip_amount_pence) !== tipAmountPence) {
    throw new Error("The checkout tip amount does not match the stored payment attempt.");
  }
  if ((attempt.staff_id || null) !== (metadata.staff_id || null)) {
    throw new Error("The staff attribution does not match the original payment request.");
  }
  if ((attempt.qr_code_id || null) !== (metadata.qr_code_id || null) ||
      (attempt.membership_id || null) !== (metadata.membership_id || null) ||
      (attempt.business_location_id || null) !== (metadata.business_location_id || null)) {
    throw new Error("The QR, membership or location attribution does not match the stored checkout.");
  }

  const paidAt = new Date(session.created * 1000).toISOString();
  const email = session.customer_details?.email || session.customer_email || null;
  const { error: ledgerError } = await db.from("payment_transactions").upsert({
    stripe_session_id: session.id,
    stripe_payment_intent_id: paymentIntentId,
    provider: "stripe",
    provider_checkout_id: session.id,
    provider_payment_id: paymentIntentId,
    provider_account_id: providerAccountId,
    business_id: attempt.business_id,
    payment_link_id: attempt.payment_link_id,
    amount_pence: session.amount_total,
    subtotal_pence: baseAmountPence,
    tip_amount_pence: tipAmountPence,
    tax_amount_pence: 0,
    total_amount_pence: session.amount_total,
    currency: "gbp",
    status: "paid",
    staff_id: attempt.staff_id,
    qr_code_id: attempt.qr_code_id,
    membership_id: attempt.membership_id,
    business_location_id: attempt.business_location_id,
    reference: attempt.reference || null,
    customer_email: email?.toLowerCase() || null,
    refunded_pence: 0,
    provider_livemode: false,
    paid_at: paidAt,
    updated_at: new Date().toISOString()
  }, { onConflict: "stripe_session_id", ignoreDuplicates: true });
  if (ledgerError) throw ledgerError;

  const { error: attemptError } = await db.from("business_payment_checkouts").update({
    provider_payment_id: paymentIntentId,
    status: "completed",
    completed_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }).eq("id", attempt.id);
  if (attemptError) throw attemptError;

  // Refund events can be delivered before Checkout completion. Read the
  // connected account's current cumulative refund amount after the row exists.
  const intent = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge"] }, {
    stripeAccount: providerAccountId
  });
  let charge: Stripe.Charge | null = null;
  if (typeof intent.latest_charge === "string") {
    charge = await stripe.charges.retrieve(intent.latest_charge, {}, { stripeAccount: providerAccountId });
  } else if (intent.latest_charge && typeof intent.latest_charge === "object") {
    charge = intent.latest_charge as Stripe.Charge;
  }
  if (charge && charge.amount_refunded > 0) {
    await applyConnectedRefund(db, providerAccountId, paymentIntentId, charge.amount_refunded);
  }
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
  if (!secret || !webhookSecret || process.env.STRIPE_CONNECT_ENABLED !== "true" ||
      process.env.STRIPE_CONNECT_TEST_MODE_ONLY !== "true" || !secret.startsWith("sk_test_")) {
    return NextResponse.json({ error: "Connect webhook is not configured for test mode." }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  const raw = await request.text();
  const stripe = stripeCheckoutClient(secret);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  if (event.livemode) {
    return NextResponse.json({ error: "Live-mode events are not accepted by this test-only endpoint." }, { status: 400 });
  }
  const providerAccountId = event.account || "";
  if (!providerAccountId) return NextResponse.json({ received: true, ignored: true });

  const db = supabaseAdmin();
  let leaseToken: string | null = null;
  try {
    const { data: claims, error: claimError } = await db.rpc("quickpay_claim_stripe_webhook_event", {
      p_stripe_event_id: event.id,
      p_event_type: event.type,
      p_connected_account_id: providerAccountId,
      p_livemode: false,
      p_lease_seconds: 120
    });
    if (claimError) throw claimError;
    const claim = Array.isArray(claims) ? claims[0] : null;
    if (!claim) throw new Error("Webhook event claim returned no result.");
    if (claim.claimed !== true) {
      if (claim.terminal === true) return NextResponse.json({ received: true, duplicate: true });
      return NextResponse.json({ error: "This webhook event is already being processed." }, { status: 500 });
    }
    leaseToken = typeof claim.lease_token === "string" ? claim.lease_token : null;
    if (!leaseToken) throw new Error("Webhook event claim did not provide a processing lease.");

    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object as Stripe.Checkout.Session;
      await recordPaidCheckout(db, stripe, providerAccountId, session);
    } else if (event.type === "checkout.session.async_payment_failed" || event.type === "checkout.session.expired") {
      const session = event.data.object as Stripe.Checkout.Session;
      const nextStatus = event.type === "checkout.session.expired" ? "expired" : "failed";

      // Stripe can deliver a failure/expiry notification before the Checkout
      // attempt insert has completed. Treat a missing row as retryable instead
      // of acknowledging and permanently losing the status transition.
      const { data: attempt, error: attemptError } = await db.from("business_payment_checkouts")
        .select("id,status")
        .eq("provider", "stripe")
        .eq("provider_account_id", providerAccountId)
        .eq("provider_checkout_id", session.id)
        .maybeSingle();
      if (attemptError) throw attemptError;
      if (!attempt) throw new Error("The checkout attempt has not been recorded yet; Stripe should retry this event.");

      // Never downgrade a payment that has already been confirmed as complete.
      if (attempt.status !== "completed") {
        const { error: updateError } = await db.from("business_payment_checkouts").update({
          status: nextStatus,
          updated_at: new Date().toISOString()
        }).eq("id", attempt.id).eq("provider_account_id", providerAccountId);
        if (updateError) throw updateError;
      }
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object as Stripe.Charge;
      // The charge carries the cumulative refund amount, so applying this
      // projection is safe even when Stripe sends out-of-order refund events.
      await syncRefundLedgerForCharge(db, providerAccountId, charge);
    } else if (event.type === "refund.created" || event.type === "refund.updated" || event.type === "refund.failed") {
      const refund = event.data.object as Stripe.Refund;
      await syncRefundAttempt(db, providerAccountId, refund);

      const chargeId = typeof refund.charge === "string"
        ? refund.charge : refund.charge?.id || "";
      if (chargeId) {
        const charge = await stripe.charges.retrieve(chargeId, {}, { stripeAccount: providerAccountId });
        await syncRefundLedgerForCharge(db, providerAccountId, charge);
      }
    } else if (
      event.type === "charge.dispute.created" ||
      event.type === "charge.dispute.updated" ||
      event.type === "charge.dispute.closed" ||
      event.type === "charge.dispute.funds_reinstated" ||
      event.type === "charge.dispute.funds_withdrawn"
    ) {
      await syncConnectedDispute(db, stripe, providerAccountId, event.data.object as Stripe.Dispute, event.type, event.id);
    } else if (
      event.type === "payout.created" ||
      event.type === "payout.updated" ||
      event.type === "payout.paid" ||
      event.type === "payout.failed" ||
      event.type === "payout.reconciliation_completed"
    ) {
      await syncConnectedPayout(db, stripe, providerAccountId, event.data.object as Stripe.Payout, event.type, event.id);
    }

    await finishEvent(db, event.id, leaseToken, "processed");
    return NextResponse.json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Connect webhook error";
    if (leaseToken) {
      try { await finishEvent(db, event.id, leaseToken, "failed", message); }
      catch (finishError) { console.error("quickpay_connect_webhook_finish_error", finishError instanceof Error ? finishError.message : "unknown"); }
    }
    console.error("quickpay_connect_webhook_error", message);
    return NextResponse.json({ error: "Connect ledger update failed; Stripe should retry this delivery." }, { status: 500 });
  }
}
