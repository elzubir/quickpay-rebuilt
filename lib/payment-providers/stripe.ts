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
      const tipAmountPence = input.tipAmountPence ?? 0;
      const totalAmountPence = input.amountPence + tipAmountPence;
      if (!Number.isSafeInteger(input.amountPence) || input.amountPence < 50 ||
          !Number.isSafeInteger(tipAmountPence) || tipAmountPence < 0 ||
          !Number.isSafeInteger(totalAmountPence) || totalAmountPence > 1_000_000) {
        throw new Error("Checkout must be at least 50 pence and cannot exceed £10,000.");
      }
      const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [{
        price_data: {
          currency: input.currency.toLowerCase(),
          unit_amount: input.amountPence,
          product_data: {
            name: input.businessName.slice(0, 120),
            description: input.reference ? `Payment reference: ${input.reference.slice(0, 120)}` : "Business payment"
          }
        },
        quantity: 1
      }];
      if (tipAmountPence > 0) {
        lineItems.push({
          price_data: {
            currency: input.currency.toLowerCase(),
            unit_amount: tipAmountPence,
            product_data: {
              name: "Optional tip",
              description: `Tip for ${input.businessName.slice(0, 100)}`
            }
          },
          quantity: 1
        });
      }
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        line_items: lineItems,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        ...(input.customerEmail ? { customer_email: input.customerEmail } : {}),
        metadata: input.metadata,
        payment_intent_data: {
          metadata: input.metadata,
          ...(input.customerEmail ? { receipt_email: input.customerEmail } : {})
        },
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
