import test from "node:test";
import assert from "node:assert/strict";
import { getStripeTestSecret, isStripeTestSecret } from "../lib/stripe-test-mode.mjs";

test("only a Stripe test secret is accepted", () => {
  assert.equal(isStripeTestSecret("sk_test_123456"), true);
  assert.equal(isStripeTestSecret("sk_live_123456"), false);
  assert.equal(isStripeTestSecret(""), false);
  assert.equal(isStripeTestSecret(null), false);
  assert.equal(isStripeTestSecret(123), false);
});

test("test secret helper returns the secret only when test mode is explicit", () => {
  assert.equal(getStripeTestSecret("sk_test_123456"), "sk_test_123456");
  assert.equal(getStripeTestSecret("sk_live_123456"), null);
  assert.equal(getStripeTestSecret(undefined), null);
});
