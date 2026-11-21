import Stripe from "stripe";
import type {
  PaymentProviderAdapter,
  ProviderCheckoutInput,
  ProviderCheckoutResult,
  ProviderRefundInput,
  ProviderRefundResult
} from "@/lib/payment-providers/types";

export function createStripePaymentProvider(
  secret: string,
  connectedAccountId: string
): PaymentProviderAdapter {
  const stripe = new Stripe(secret, { maxNetworkRetries: 2, timeout: 20_000 });

  return {
    provider: "stripe",

    async createHostedCheckout(input: ProviderCheckoutInput): Promise<ProviderCheckoutResult> {
      if (!Number.isSafeInteger(input.amountPence) || input.amountPence < 50) {
        throw new Error("Payment amount must be at least 50 pence.");
      }
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        line_items: [{
          price_data: {
            currency: input.currency.toLowerCase(),
            unit_amount: input.amountPence,
            product_data: {
              name: input.businessName.slice(0, 120),
              description: input.reference ? `Payment reference: ${input.reference.slice(0, 120)}` : "Business payment"
            }
          },
          quantity: 1
        }],
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        ...(input.customerEmail ? { customer_email: input.customerEmail } : {}),
        metadata: input.metadata,
        payment_intent_data: { metadata: input.metadata },
        expires_at: Math.floor(Date.now() / 1000) + 2 * 60 * 60,
        billing_address_collection: "auto",
        automatic_tax: { enabled: false }
      }, {
        stripeAccount: connectedAccountId,
        idempotencyKey: `qp_${input.idempotencyKey}`
      });

      if (!session.url) throw new Error("Stripe did not return a hosted Checkout URL.");
      return {
        checkoutId: session.id,
        paymentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || null,
        checkoutUrl: session.url,
        expiresAt: session.expires_at || null
      };
    },

    async createRefund(input: ProviderRefundInput): Promise<ProviderRefundResult> {
      if (!Number.isSafeInteger(input.amountPence) || input.amountPence < 1) {
        throw new Error("Refund amount must be a positive number of pence.");
      }
      const refund = await stripe.refunds.create({
        payment_intent: input.paymentId,
        amount: input.amountPence,
        metadata: input.metadata
      }, {
        stripeAccount: connectedAccountId,
        idempotencyKey: `qp_refund_${input.idempotencyKey}`
      });
      return {
        refundId: refund.id,
        status: refund.status || "pending",
        amountPence: refund.amount,
        currency: refund.currency.toUpperCase()
      };
    }
  };
}
