import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { getStripeConnectSecret } from "@/lib/stripe-connect";

export const runtime = "nodejs";

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ paymentId: string }> }
) {
  const businessContext = await getBusinessContext(request);
  if (!businessContext.ok) return businessContext.error;
  if (!hasBusinessPermission(businessContext, "payments.view")) {
    return NextResponse.json({ error: "You do not have permission to view payments." }, { status: 403 });
  }

  const { paymentId } = await context.params;
  if (!validUuid(paymentId)) return NextResponse.json({ error: "Choose a valid payment." }, { status: 400 });

  const { data: payment, error: paymentError } = await businessContext.db.from("payment_transactions")
    .select("id,provider,provider_account_id,provider_payment_id,stripe_payment_intent_id,stripe_session_id,amount_pence,subtotal_pence,tax_amount_pence,total_amount_pence,tip_amount_pence,refunded_pence,currency,status,reference,staff_id,customer_email,paid_at,created_at,provider_livemode,membership_id")
    .eq("id", paymentId)
    .eq("business_id", businessContext.business.id)
    .maybeSingle();
  if (paymentError) return NextResponse.json({ error: "Unable to load payment details." }, { status: 500 });
  if (!payment) return NextResponse.json({ error: "Payment not found in this business." }, { status: 404 });
  const canViewAll = hasBusinessPermission(businessContext, "payments.view_all");
  if (!canViewAll) {
    const { data: memberProfile, error: memberProfileError } = await businessContext.db
      .from("business_member_profiles")
      .select("legacy_staff_profile_id")
      .eq("business_id", businessContext.business.id)
      .eq("membership_id", businessContext.membership.id)
      .maybeSingle();

    if (memberProfileError) {
      return NextResponse.json({ error: "Unable to verify your payment access." }, { status: 503 });
    }

    const { canMemberViewPayment } = await import("@/lib/payment-access.mjs");
    const allowed = canMemberViewPayment({
      canViewAll,
      memberMembershipId: businessContext.membership.id,
      memberLegacyStaffProfileId: memberProfile?.legacy_staff_profile_id || null,
      paymentMembershipId: payment.membership_id || null,
      paymentStaffId: payment.staff_id || null
    });
    if (!allowed) {
      return NextResponse.json({ error: "You do not have access to this payment." }, { status: 403 });
    }
  }

  const [refundResult, disputeResult, staffResult] = await Promise.all([
    businessContext.db.from("business_payment_refund_attempts")
      .select("id,provider_refund_id,amount_pence,status,created_at,updated_at")
      .eq("business_id", businessContext.business.id)
      .eq("payment_transaction_id", payment.id)
      .order("created_at", { ascending: false }),
    businessContext.db.from("business_payment_disputes")
      .select("id,provider_dispute_id,amount_pence,currency,reason,status,evidence_due_at,is_charge_refundable,provider_created_at,closed_at,created_at,updated_at")
      .eq("business_id", businessContext.business.id)
      .eq("payment_transaction_id", payment.id)
      .order("created_at", { ascending: false }),
    payment.staff_id
      ? businessContext.db.from("staff_profiles").select("display_name").eq("business_id", businessContext.business.id).eq("id", payment.staff_id).maybeSingle()
      : Promise.resolve({ data: null, error: null })
  ]);
  if (refundResult.error || disputeResult.error || staffResult.error) {
    return NextResponse.json({ error: "Unable to load payment history." }, { status: 500 });
  }

  const canViewCustomerEmail = hasBusinessPermission(businessContext, "customers.view_sensitive");
  let receiptUrl: string | null = null;
  if (
    canViewCustomerEmail &&
    payment.provider === "stripe" &&
    payment.provider_livemode === false &&
    payment.provider_account_id &&
    (payment.provider_payment_id || payment.stripe_payment_intent_id) &&
    process.env.STRIPE_CONNECT_ENABLED === "true" &&
    process.env.STRIPE_CONNECT_TEST_MODE_ONLY === "true"
  ) {
    try {
      const stripe = new Stripe(getStripeConnectSecret(), { maxNetworkRetries: 1, timeout: 10_000 });
      const intent = await stripe.paymentIntents.retrieve(
        payment.provider_payment_id || payment.stripe_payment_intent_id,
        { expand: ["latest_charge"] },
        { stripeAccount: payment.provider_account_id }
      );
      const charge = typeof intent.latest_charge === "string"
        ? await stripe.charges.retrieve(intent.latest_charge, {}, { stripeAccount: payment.provider_account_id })
        : intent.latest_charge;
      receiptUrl = charge && typeof charge === "object" ? charge.receipt_url || null : null;
    } catch (error) {
      console.error("quickpay_payment_receipt_lookup_error", error instanceof Error ? error.message : "unknown");
    }
  }

  return NextResponse.json({
    payment: {
      id: payment.id,
      amountPence: Number(payment.amount_pence || 0),
      subtotalPence: Number(payment.subtotal_pence || payment.amount_pence || 0),
      taxAmountPence: Number(payment.tax_amount_pence || 0),
      totalAmountPence: Number(payment.total_amount_pence || payment.amount_pence || 0),
      tipPence: Number(payment.tip_amount_pence || 0),
      refundedPence: Number(payment.refunded_pence || 0),
      currency: String(payment.currency || "GBP").toUpperCase(),
      status: payment.status,
      reference: payment.reference,
      staffName: staffResult.data?.display_name || (payment.staff_id ? "Former staff member" : "Not attributed"),
      customerEmail: canViewCustomerEmail ? payment.customer_email : null,
      paidAt: payment.paid_at,
      createdAt: payment.created_at,
      provider: payment.provider
    },
    refunds: (refundResult.data || []).map(refund => ({
      id: refund.id,
      providerRefundReference: refund.provider_refund_id,
      amountPence: Number(refund.amount_pence || 0),
      status: refund.status,
      createdAt: refund.created_at,
      updatedAt: refund.updated_at
    })),
    disputes: (disputeResult.data || []).map(dispute => ({
      id: dispute.id,
      providerDisputeReference: dispute.provider_dispute_id,
      amountPence: Number(dispute.amount_pence || 0),
      currency: String(dispute.currency || "gbp").toUpperCase(),
      reason: dispute.reason,
      status: dispute.status,
      evidenceDueAt: dispute.evidence_due_at,
      isChargeRefundable: dispute.is_charge_refundable,
      createdAt: dispute.provider_created_at || dispute.created_at,
      closedAt: dispute.closed_at
    })),
    receiptUrl
  }, { headers: { "Cache-Control": "no-store" } });
}
