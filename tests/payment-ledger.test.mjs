import test from "node:test";
import assert from "node:assert/strict";
import { allocateCombinedRefund, getRefundStatus } from "../lib/payment-ledger.mjs";

test("refund status distinguishes paid, partial and full refunds", () => {
  assert.equal(getRefundStatus(1000, 0), "paid");
  assert.equal(getRefundStatus(1000, 1), "partially_refunded");
  assert.equal(getRefundStatus(1000, 999), "partially_refunded");
  assert.equal(getRefundStatus(1000, 1000), "refunded");
});

test("combined refund is allocated to the service amount before the donation", () => {
  assert.deepEqual(allocateCombinedRefund(400, 1000, 200), {
    baseRefundPence: 400,
    donationRefundPence: 0
  });
  assert.deepEqual(allocateCombinedRefund(1100, 1000, 200), {
    baseRefundPence: 1000,
    donationRefundPence: 100
  });
});

test("refund allocation is bounded by the combined amount", () => {
  assert.deepEqual(allocateCombinedRefund(9999, 1000, 200), {
    baseRefundPence: 1000,
    donationRefundPence: 200
  });
});

test("invalid non-integer or out-of-range refund values are rejected", () => {
  assert.throws(() => getRefundStatus(1000, 1000.5), RangeError);
  assert.throws(() => getRefundStatus(1000, 1001), RangeError);
  assert.throws(() => allocateCombinedRefund(-1, 1000, 0), RangeError);
});
