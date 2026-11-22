import { isStripeTestSecret } from "./stripe-test-mode.mjs";

function hasValue(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function resolveCanonicalBaseUrl(value) {
  if (!hasValue(value)) return null;
  try {
    const url = new URL(value.trim());
    const isLocalHttp = url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1");
    if (url.protocol !== "https:" && !isLocalHttp) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Readiness checks for the QuickPay Stripe Connect test environment.
 * Only boolean readiness and safe instructions are returned; secret values
 * are never included in the result.
 */
export function getStripeConnectSetupStatus(env = process.env) {
  const baseUrl = resolveCanonicalBaseUrl(env.NEXT_PUBLIC_APP_URL);
  const hasTestSecret = isStripeTestSecret(env.STRIPE_SECRET_KEY);
  const hasConnectedAccountWebhookSecret = hasValue(env.STRIPE_CONNECT_WEBHOOK_SECRET);
  const hasPlatformWebhookSecret = hasValue(env.STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET);
  const testModeOnly = env.STRIPE_CONNECT_TEST_MODE_ONLY === "true";
  const connectEnabledFlag = env.STRIPE_CONNECT_ENABLED === "true";

  const missingRequirements = [];

  if (!hasTestSecret) {
    missingRequirements.push("Set STRIPE_SECRET_KEY to a Stripe test secret key beginning with sk_test_. Live keys are rejected.");
  }
  if (!hasConnectedAccountWebhookSecret) {
    missingRequirements.push("Create the connected-account test webhook destination and save its signing secret as STRIPE_CONNECT_WEBHOOK_SECRET.");
  }
  if (!hasPlatformWebhookSecret) {
    missingRequirements.push("Create the Accounts v2 test event destination and save its signing secret as STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET.");
  }
  if (!baseUrl) {
    missingRequirements.push("Set NEXT_PUBLIC_APP_URL to the canonical HTTPS production URL, for example https://quickpay-rebuilt.vercel.app.");
  }
  if (!testModeOnly) {
    missingRequirements.push("Set STRIPE_CONNECT_TEST_MODE_ONLY=true. QuickPay Connect must remain test-mode-only.");
  }
  if (!connectEnabledFlag) {
    missingRequirements.push("Set STRIPE_CONNECT_ENABLED=true only after all other test-mode checks and webhook destinations are complete.");
  }

  return {
    ready: missingRequirements.length === 0,
    testModeOnly,
    missingRequirements,
    webhookEndpoints: baseUrl
      ? {
          connectedAccounts: `${baseUrl}/api/stripe/connect-webhook`,
          accountStatusEvents: `${baseUrl}/api/stripe/connect-platform-webhook`
        }
      : null
  };
}
