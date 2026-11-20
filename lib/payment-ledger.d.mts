export type RefundStatus = "paid" | "partially_refunded" | "refunded";
export function getRefundStatus(amountPence: number, refundedPence: number): RefundStatus;
export function allocateCombinedRefund(
  totalRefundPence: number,
  baseAmountPence: number,
  donationAmountPence?: number
): { baseRefundPence: number; donationRefundPence: number };
