/**
 * Monetary helpers for Stripe ledger updates.
 * All amounts are integer pence; no floating-point currency values are accepted.
 */

/** @param {number} amountPence @param {number} refundedPence */
export function getRefundStatus(amountPence, refundedPence) {
  if (!Number.isSafeInteger(amountPence) || amountPence <= 0) {
    throw new RangeError("amountPence must be a positive safe integer");
  }
  if (!Number.isSafeInteger(refundedPence) || refundedPence < 0 || refundedPence > amountPence) {
    throw new RangeError("refundedPence must be an integer between zero and amountPence");
  }
  if (refundedPence === 0) return "paid";
  if (refundedPence === amountPence) return "refunded";
  return "partially_refunded";
}

/** @param {number} totalRefundPence @param {number} baseAmountPence @param {number} [donationAmountPence] */
export function allocateCombinedRefund(totalRefundPence, baseAmountPence, donationAmountPence = 0) {
  if (!Number.isSafeInteger(baseAmountPence) || baseAmountPence < 0 ||
      !Number.isSafeInteger(donationAmountPence) || donationAmountPence < 0 ||
      !Number.isSafeInteger(totalRefundPence) || totalRefundPence < 0) {
    throw new RangeError("Refund amounts must be non-negative safe integers");
  }
  const totalAmount = baseAmountPence + donationAmountPence;
  if (!Number.isSafeInteger(totalAmount)) throw new RangeError("Combined amount is too large");
  const boundedRefund = Math.min(totalRefundPence, totalAmount);
  const baseRefundPence = Math.min(baseAmountPence, boundedRefund);
  const donationRefundPence = Math.min(donationAmountPence, Math.max(0, boundedRefund - baseAmountPence));
  return { baseRefundPence, donationRefundPence };
}
