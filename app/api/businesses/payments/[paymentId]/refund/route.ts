import { NextResponse } from "next/server";
import { getBusinessContext } from "@/lib/business-auth";
import { getStripeConnectSecret } from "@/lib/stripe-connect";
import { createStripePaymentProvider } from "@/lib/payment-providers/stripe";

export const runtime = "nodejs";

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function statusCode(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const value = (error as { statusCode?: unknown }).statusCode;
  return typeof value === "number" ? value : null;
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

  let refundAttemptId: string | null = null;
  try {
    const body = await request.json().catch(() => ({})) as { amountPence?: unknown };
    const amountPence = Number(body.amountPence);
    if (!Number.isSafeInteger(amountPence) || amountPence < 1) {
      return NextResponse.json({ error: "Enter a valid refund amount in pence." }, { status: 400 });
    }

    const { data: payment, error: paymentError } = await businessContext.db.from("payment_transactions")
      .select("id,provider,provider_account_id,provider_payment_id,stripe_payment_intent_id,amount_pence,refunded_pence,status,provider_livemode")
      .eq("id", paymentId).eq("business_id", businessContext.business.id).maybeSingle();
    if (paymentError) throw paymentError;
    if (!payment) return NextResponse.json({ error: "Payment not found in this business." }, { status: 404 });

    if (payment.provider !== "stripe" || payment.provider_livemode === true) {
      return NextResponse.json({ error: "This payment is not eligible for a test-mode QuickPay refund." }, { status: 409 });
    }
    const providerAccountId = payment.provider_account_id || "";
    const paymentIntentId = payment.provider_payment_id || payment.stripe_payment_intent_id || "";
    if (!providerAccountId || !paymentIntentId) {
      return NextResponse.json({ error: "The provider payment reference is incomplete." }, { status: 409 });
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

    // Reserve the amount under a row lock before calling Stripe. This accounts
    // for refunds already succeeded in Stripe but not yet projected into the
    // payment ledger, and prevents parallel requests reserving the same balance.
    const { data: attemptId, error: reserveError } = await businessContext.db.rpc("quickpay_reserve_connected_refund", {
      p_business_id: businessContext.business.id,
      p_payment_transaction_id: payment.id,
      p_provider: "stripe",
      p_provider_account_id: providerAccountId,
      p_provider_payment_id: paymentIntentId,
      p_amount_pence: amountPence,
      p_idempotency_key: idempotencyKey
    });
    if (reserveError || typeof attemptId !== "string") {
      console.error("quickpay_refund_reservation_error", reserveError?.message || "no attempt id returned");
      return NextResponse.json({
        error: "A refund is already being processed or the remaining refundable balance has changed. Refresh the payment record."
      }, { status: 409 });
    }
    refundAttemptId = attemptId;

    const secret = getStripeConnectSecret();
    const paymentProvider = createStripePaymentProvider(secret, providerAccountId);
    const refund = await paymentProvider.createRefund({
      paymentId: paymentIntentId,
      amountPence,
      metadata: {
        quickpay_business_id: businessContext.business.id,
        quickpay_payment_id: payment.id,
        quickpay_refund_attempt_id: refundAttemptId
      },
      idempotencyKey
    });

    const { error: updateError } = await businessContext.db.from("business_payment_refund_attempts").update({
      provider_refund_id: refund.refundId,
      updated_at: new Date().toISOString()
    }).eq("id", refundAttemptId).eq("status", "pending");
    if (updateError) throw updateError;

    // The signed connected-account refund webhook resolves the reservation and
    // updates the cumulative payment ledger. A redirect/API response is not proof.
    return NextResponse.json({
      ...refund,
      status: refund.status === "succeeded" ? "succeeded" : "pending",
      ledgerStatus: "awaiting_provider_confirmation"
    });
  } catch (error) {
    const providerStatus = statusCode(error);
    // A clear client-side Stripe rejection means no refund was created. Timeouts,
    // rate limits, conflicts and server failures stay reserved until webhook
    // reconciliation proves the final provider state.
    if (refundAttemptId && providerStatus !== null &&
        providerStatus >= 400 && providerStatus < 500 &&
        providerStatus !== 409 && providerStatus !== 429) {
      const { error: releaseError } = await businessContext.db.from("business_payment_refund_attempts").update({
        status: "failed",
        updated_at: new Date().toISOString()
      }).eq("id", refundAttemptId).eq("status", "pending");
      if (releaseError) console.error("quickpay_refund_reservation_release_error", releaseError.message);
    }

    console.error("quickpay_connected_refund_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({
      error: refundAttemptId
        ? "Stripe did not confirm the refund request. QuickPay has held this attempt to prevent a duplicate refund; check the Stripe test payment before trying again."
        : "The refund could not be started. Check the connected account and try again."
    }, { status: 502 });
  }
}
