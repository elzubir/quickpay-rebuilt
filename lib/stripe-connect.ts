import Stripe from "stripe";

export const STRIPE_CONNECT_API_VERSION = "2026-10-28.endive";

export type StripeConnectAccountSnapshot = {
  id: string;
  livemode: boolean;
  configuration?: {
    merchant?: {
      capabilities?: {
        card_payments?: { status?: string; status_details?: unknown[] };
        stripe_balance?: {
          payouts?: { status?: string; status_details?: unknown[] };
        };
      };
    };
  };
  requirements?: {
    entries?: Array<{
      id?: string;
      description?: string;
      awaiting_action_from?: "user" | "stripe" | "platform" | string;
      minimum_deadline?: { status?: "currently_due" | "eventually_due" | "past_due" | string | null };
    }>;
    summary?: { disabled_reason?: string | null };
  };
  identity?: { country?: string };
  dashboard?: string;
  defaults?: { responsibilities?: { fees_collector?: string; losses_collector?: string } };
  metadata?: Record<string, string>;
};

export function getStripeConnectSecret(): string {
  if (process.env.STRIPE_CONNECT_ENABLED !== "true") {
    throw new Error("Stripe Connect is not enabled for this environment.");
  }
  if (process.env.STRIPE_CONNECT_TEST_MODE_ONLY !== "true") {
    throw new Error("QuickPay Connect is locked to test mode until the platform has completed its required approvals.");
  }
  const secret = process.env.STRIPE_SECRET_KEY || "";
  if (!secret.startsWith("sk_test_")) {
    throw new Error("QuickPay Connect requires a Stripe test secret key.");
  }
  return secret;
}

async function stripeV2Request<T>(
  secret: string,
  path: string,
  options: { method?: "GET" | "POST"; body?: Record<string, unknown>; idempotencyKey?: string } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secret}`,
    "Stripe-Version": STRIPE_CONNECT_API_VERSION
  };
  if (options.body) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  const response = await fetch(`https://api.stripe.com/v2/${path}`, {
    method: options.method || "GET",
    headers,
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    cache: "no-store"
  });
  const payload = await response.json().catch(() => ({})) as {
    error?: { message?: string; code?: string };
    id?: string;
    url?: string;
    [key: string]: unknown;
  };

  if (!response.ok) {
    const providerMessage = typeof payload.error?.message === "string" ? payload.error.message : "";
    // Keep the provider's message bounded, but never return request credentials.
    throw new Error(providerMessage ? `Stripe: ${providerMessage.slice(0, 240)}` : "Stripe could not complete the connected-account request.");
  }
  return payload as T;
}

export async function createStripeConnectedAccount(secret: string, input: {
  businessId: string;
  businessName: string;
  ownerEmail: string;
  entityType: "individual" | "company" | "non_profit";
}) {
  const include = new URLSearchParams();
  for (const value of ["configuration.merchant", "identity", "defaults", "requirements"]) {
    include.append("include[]", value);
  }
  return stripeV2Request<StripeConnectAccountSnapshot>(secret, `core/accounts?${include.toString()}`, {
    method: "POST",
    idempotencyKey: `quickpay_business_connect_${input.businessId}`,
    body: {
      display_name: input.businessName.slice(0, 100),
      contact_email: input.ownerEmail,
      identity: { country: "GB", entity_type: input.entityType },
      configuration: {
        merchant: {
          capabilities: {
            card_payments: { requested: true }
          }
        }
      },
      defaults: {
        responsibilities: {
          fees_collector: "stripe",
          losses_collector: "stripe"
        },
        currency: "gbp"
      },
      dashboard: "full",
      metadata: {
        quickpay_business_id: input.businessId,
        quickpay_integration: "direct_charges"
      }
    }
  });
}

export async function createStripeOnboardingLink(secret: string, accountId: string, baseUrl: string) {
  return stripeV2Request<{ url?: string }>(secret, "core/account_links", {
    method: "POST",
    body: {
      account: accountId,
      use_case: {
        type: "account_onboarding",
        account_onboarding: {
          configurations: ["merchant"],
          refresh_url: `${baseUrl}/business/dashboard?view=settings&connect=refresh`,
          return_url: `${baseUrl}/business/dashboard?view=settings&connect=return`
        }
      }
    }
  });
}

export async function retrieveStripeConnectedAccount(secret: string, accountId: string) {
  const query = new URLSearchParams();
  query.append("include[]", "configuration.merchant");
  query.append("include[]", "identity");
  query.append("include[]", "defaults");
  query.append("include[]", "requirements");
  return stripeV2Request<StripeConnectAccountSnapshot>(
    secret,
    `core/accounts/${encodeURIComponent(accountId)}?${query.toString()}`
  );
}

export function connectedAccountState(account: StripeConnectAccountSnapshot) {
  const cardCapability = account.configuration?.merchant?.capabilities?.card_payments;
  const payoutsCapability = account.configuration?.merchant?.capabilities?.stripe_balance?.payouts;
  const cardStatus = cardCapability?.status || "inactive";
  const payoutsStatus = payoutsCapability?.status || "inactive";
  const entries = Array.isArray(account.requirements?.entries) ? account.requirements.entries : [];
  const chargesEnabled = cardStatus === "active";
  const payoutsEnabled = payoutsStatus === "active";
  const terminalCapabilityStatuses = new Set(["restricted", "rejected", "unsupported"]);
  const capabilityBlocked = terminalCapabilityStatuses.has(cardStatus) || terminalCapabilityStatuses.has(payoutsStatus);
  // Do not accept funds until Stripe has activated both card payments and
  // the connected account's ability to pay out its Stripe balance.
  const active = chargesEnabled && payoutsEnabled && entries.length === 0;

  const firstStatusCode = (details?: unknown[]) => {
    const first = details?.[0];
    if (!first || typeof first !== "object") return null;
    const code = (first as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
  };
  const disabledReason = account.requirements?.summary?.disabled_reason ||
    firstStatusCode(cardCapability?.status_details) ||
    firstStatusCode(payoutsCapability?.status_details) ||
    (capabilityBlocked ? `card_payments_${cardStatus}_or_payouts_${payoutsStatus}` : null);

  return {
    detailsSubmitted: entries.length === 0,
    chargesEnabled,
    payoutsEnabled,
    connectionStatus: active ? "active" : (entries.length > 0 || capabilityBlocked ? "restricted" : "pending"),
    requirementsDue: entries.map(entry => ({
      id: entry.id || "requirement",
      description: entry.description || "Additional Stripe information is required."
    })),
    disabledReason,
    livemode: account.livemode === true
  } as const;
}

export function stripeCheckoutClient(secret: string) {
  return new Stripe(secret, { maxNetworkRetries: 2, timeout: 20_000 });
}
