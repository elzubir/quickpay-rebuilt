export type ProviderCheckoutInput = {
  amountPence: number;
  tipAmountPence?: number;
  currency: string;
  businessName: string;
  reference: string;
  customerEmail?: string;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
  idempotencyKey: string;
};

export type ProviderCheckoutResult = {
  checkoutId: string;
  paymentId: string | null;
  checkoutUrl: string;
  expiresAt: number | null;
};

export type ProviderRefundInput = {
  paymentId: string;
  amountPence: number;
  metadata: Record<string, string>;
  idempotencyKey: string;
};

export type ProviderRefundResult = {
  refundId: string;
  status: string;
  amountPence: number;
  currency: string;
};

export interface PaymentProviderAdapter {
  readonly provider: string;
  createHostedCheckout(input: ProviderCheckoutInput): Promise<ProviderCheckoutResult>;
  createRefund(input: ProviderRefundInput): Promise<ProviderRefundResult>;
}
