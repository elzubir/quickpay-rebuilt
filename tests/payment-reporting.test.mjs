import test from "node:test";
import assert from "node:assert/strict";
import { canSearchCustomerEmail, sanitizePaymentSearch, paymentDateCutoff } from "../lib/payment-reporting.mjs";

test("customer email search is restricted to business owners and admins", () => {
  assert.equal(canSearchCustomerEmail("owner"), true);
  assert.equal(canSearchCustomerEmail("admin"), true);
  assert.equal(canSearchCustomerEmail("manager"), false);
  assert.equal(canSearchCustomerEmail("collector"), false);
  assert.equal(canSearchCustomerEmail(null), false);
});

test("payment search preserves useful reference and email characters", () => {
  assert.equal(sanitizePaymentSearch("  INV-2026.04  "), "INV-2026.04");
  assert.equal(sanitizePaymentSearch("Customer+tag@example.com"), "Customer+tag@example.com");
});

test("payment search removes filter-expression characters and normalizes whitespace", () => {
  assert.equal(sanitizePaymentSearch("Alice,(status.eq.paid)%"), "Alice status.eq.paid");
  assert.equal(sanitizePaymentSearch("  one\n\t two  "), "one two");
});

test("payment search is bounded to 80 characters", () => {
  assert.equal(sanitizePaymentSearch("x".repeat(200)).length, 80);
});

test("payment date ranges are consistent rolling intervals", () => {
  const now = Date.parse("2026-11-21T12:00:00.000Z");
  assert.equal(paymentDateCutoff("all", now), null);
  assert.equal(paymentDateCutoff("7d", now), "2026-11-14T12:00:00.000Z");
  assert.equal(paymentDateCutoff("30d", now), "2026-10-22T12:00:00.000Z");
});

test("invalid payment date ranges and timestamps are rejected", () => {
  assert.throws(() => paymentDateCutoff("90d", Date.now()), RangeError);
  assert.throws(() => paymentDateCutoff("7d", Number.NaN), RangeError);
});
