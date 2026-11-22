import test from "node:test";
import assert from "node:assert/strict";
import { getStripeConnectSetupStatus } from "../lib/stripe-connect-config.mjs";

const completeTestConfig = {
  STRIPE_SECRET_KEY: "sk_test_123456789",
  STRIPE_CONNECT_WEBHOOK_SECRET: "whsec_connected_test",
  STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET: "whsec_platform_test",
  NEXT_PUBLIC_APP_URL: "https://quickpay-rebuilt.vercel.app",
  STRIPE_CONNECT_TEST_MODE_ONLY: "true",
  STRIPE_CONNECT_ENABLED: "true"
};

test("Connect is not ready by default and reports safe missing requirements", () => {
  const status = getStripeConnectSetupStatus({});
  assert.equal(status.ready, false);
  assert.equal(status.testModeOnly, false);
  assert.ok(status.missingRequirements.some(item => item.includes("STRIPE_SECRET_KEY")));
  assert.ok(status.missingRequirements.some(item => item.includes("STRIPE_CONNECT_WEBHOOK_SECRET")));
  assert.ok(status.missingRequirements.some(item => item.includes("STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET")));
  assert.ok(status.missingRequirements.some(item => item.includes("NEXT_PUBLIC_APP_URL")));
  assert.ok(status.missingRequirements.some(item => item.includes("STRIPE_CONNECT_TEST_MODE_ONLY")));
  assert.ok(status.missingRequirements.some(item => item.includes("STRIPE_CONNECT_ENABLED")));
  assert.equal(status.webhookEndpoints, null);
});

test("Connect becomes ready only when all test-mode safeguards and both webhook secrets exist", () => {
  const status = getStripeConnectSetupStatus(completeTestConfig);
  assert.equal(status.ready, true);
  assert.equal(status.testModeOnly, true);
  assert.deepEqual(status.missingRequirements, []);
  assert.deepEqual(status.webhookEndpoints, {
    connectedAccounts: "https://quickpay-rebuilt.vercel.app/api/stripe/connect-webhook",
    accountStatusEvents: "https://quickpay-rebuilt.vercel.app/api/stripe/connect-platform-webhook"
  });
});

test("Connect rejects live Stripe keys even when every other setting is present", () => {
  const status = getStripeConnectSetupStatus({
    ...completeTestConfig,
    STRIPE_SECRET_KEY: "sk_live_123456789"
  });
  assert.equal(status.ready, false);
  assert.ok(status.missingRequirements.some(item => item.includes("Live keys are rejected")));
});

test("Connect rejects missing or reused webhook configuration", () => {
  const { STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET, ...missingPlatformSecret } = completeTestConfig;
  const status = getStripeConnectSetupStatus(missingPlatformSecret);
  assert.equal(status.ready, false);
  assert.ok(status.missingRequirements.some(item => item.includes("STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET")));
});

test("Connect only accepts HTTPS app URLs outside local development", () => {
  const status = getStripeConnectSetupStatus({
    ...completeTestConfig,
    NEXT_PUBLIC_APP_URL: "http://quickpay.example"
  });
  assert.equal(status.ready, false);
  assert.ok(status.missingRequirements.some(item => item.includes("canonical HTTPS")));
});
