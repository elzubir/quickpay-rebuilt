import test from "node:test";
import assert from "node:assert/strict";
import { summarizePayoutTransactions } from "../lib/payout-reconciliation.mjs";

test("payout reconciliation excludes the payout debit from contributing transactions", () => {
  const result = summarizePayoutTransactions(975, [
    { type: "charge", amount: 1000, fee: 25, net: 975 },
    { type: "payout", amount: -975, fee: 0, net: -975 }
  ], true);
  assert.deepEqual(result, {
    transactionCount: 1,
    totalAmountPence: 1000,
    totalFeesPence: 25,
    totalNetPence: 975,
    payoutAmountPence: 975,
    differencePence: 0,
    complete: true,
    matched: true
  });
});

test("an incomplete provider page is never reported as reconciled", () => {
  const result = summarizePayoutTransactions(975, [
    { type: "charge", amount: 1000, fee: 25, net: 975 }
  ], false);
  assert.equal(result.differencePence, 0);
  assert.equal(result.complete, false);
  assert.equal(result.matched, false);
});

test("payout reconciliation rejects invalid currency-minor-unit amounts", () => {
  assert.throws(() => summarizePayoutTransactions(100, [
    { type: "charge", amount: 100, fee: 1.5, net: 98.5 }
  ], true), RangeError);
  assert.throws(() => summarizePayoutTransactions(-1, [], true), RangeError);
});
