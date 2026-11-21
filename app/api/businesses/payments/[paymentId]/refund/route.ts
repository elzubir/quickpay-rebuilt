import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getBusinessContext } from "@/lib/business-auth";
import { getStripeConnectSecret, stripeCheckoutClient } from "@/lib/stripe-connect";

export const runtime = "nodejs";

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function POST(request: Request, context: { params: Promise<{ paymentId: string }> }) {
  const businessContext = await getBusinessContext(request);
  if (!businessContext.ok) return businessContext.error;
  if (businessContext.membership.role !== "owner" && businessContext.membership.role !== "admin") {
    return NextResponse.json({ error: "Only a business owner or administrator can issue refunds." }, { status: 403 });
  }

  const { paymentId } = await context.params;
  if (!validUuid(paymentId)) return NextResponse.json({ error: "Choose a valid payment." }, { status: 400 });
  const idempotencyKey = request.headers.get("idempotency-key")?.trim() || "";
  if (!validUuid(idempotencyKey)) return NextResponse.json({ error: "Refresh the payment and try again." }, { status: 400 });

  try {
    const body = await request.json().catch(() => ({})) as { amountPence?: unknown };
    const { data: payment, error: paymentError } = await businessContext.db.from("payment_transactions")
      .select("id,provider,provider_account_id,provider_payment_id,stripe_payment_intent_id,amount_pence,refunded_pence,status,livemode")
      .eq("id", paymentId).eq("business_id", businessContext.business.id).maybeSingle();
    if (paymentError) throw paymentError;
    if (!payment) return NextResponse.json({ error: "Payment not found in this business." }, { status: 404 });

    if (payment.provider !== "stripe" || payment.livemode === true) {
      return NextResponse.json({ error: "This payment is not eligible for a test-mode QuickPay refund." }, { status: 409 });
    }
    const providerAccountId = payment.provider_account_id || "";
    const paymentIntentId = payment.provider_payment_id || payment.stripe_payment_intent_id || "";
    if (!providerAccountId || !paymentIntentId) {
      return NextResponse.json({ error: "The provider payment reference is incomplete." }, { status: 409 });
    }

    const remaining = Number(payment.amount_pence) - Number(payment.refunded_pence || 0);
    const amountPence = body.amountPence === undefined ? remaining : Number(body.amountPence);
    if (!Number.isSafeInteger(amountPence) || amountPence < 1 || amountPence > remaining) {
      return NextResponse.json({ error: "Enter a refund amount within the remaining refundable balance." }, { status: 400 });
    }

    const { data: provider, error: providerError } = await businessContext.db.from("business_provider_accounts")
      .select("provider_account_id,connection_status,livemode,account_api_version")
      .eq("business_id", businessContext.business.id).eq("provider", "stripe").maybeSingle();
    if (providerError) throw providerError;
    if (!provider || provider.connection_status !== "active" ||
        provider.provider_account_id !== providerAccountId || provider.livemode !== false ||
        provider.account_api_version !== "v2") {
      return NextResponse.json({ error: "The connected payment account is not currently ready for refunds." }, { status: 409 });
    }

    const secret = getStripeConnectSecret();
    const stripe = stripeCheckoutClient(secret);
    const refund = await stripe.refunds.create({
      payment_intent: paymentIntentId,
      amount: amountPence,
      metadata: {
        quickpay_business_id: businessContext.business.id,
        quickpay_payment_id: payment.id
      }
    }, {
      stripeAccount: providerAccountId,
      idempotencyKey: `qp_refund_${idempotencyKey}`
    });

    // The verified Connect webhook, not this API response, updates the ledger.
    return NextResponse.json({
      refundId: refund.id,
      status: refund.status || "pending",
      amountPence: refund.amount,
      currency: refund.currency.toUpperCase()
    });
  } catch (error) {
    console.error("quickpay_connected_refund_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "The refund could not be started. Check the connected account and try again." }, { status: 502 });
  }
}
