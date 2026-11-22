import Stripe from "stripe";
import { getStripeConnectSetupStatus } from "@/lib/stripe-connect-config.mjs";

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
  const setup = getStripeConnectSetupStatus();
  if (!setup.ready) {
    const nextRequirement = setup.missingRequirements[0] || "Complete the QuickPay test-mode Connect configuration.";
    throw new Error(`Stripe Connect is not enabled for this test deployment. ${nextRequirement}`);
  }
  return process.env.STRIPE_SECRET_KEY as string;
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
  legalName?: string | null;
  supportPhone?: string | null;
  industry?: string | null;
  businessDescription?: string | null;
  websiteUrl?: string | null;
  businessAddress?: { line1?: string | null; line2?: string | null; city?: string | null; postalCode?: string | null } | null;
}) {
  const include = new URLSearchParams();
  for (const value of ["configuration.merchant", "identity", "defaults", "requirements"]) {
    include.append("include[]", value);
  }
  const businessDetails: Record<string, unknown> = {};
  // Stripe's Accounts v2 identity object accepts a registered legal name and
  // principal-place-of-business address. Do not send payment credentials or
  // personal identity data from QuickPay.
  if (input.entityType !== "individual" && input.legalName) {
    businessDetails.registered_name = input.legalName.slice(0, 160);
  }
  const address = input.businessAddress;
  if (address?.line1 && address.city && address.postalCode) {
    businessDetails.additional_addresses = [{
      purpose: "principal_place_of_business",
      country: "GB",
      line1: address.line1.slice(0, 160),
      ...(address.line2 ? { line2: address.line2.slice(0, 160) } : {}),
      city: address.city.slice(0, 100),
      postal_code: address.postalCode.slice(0, 24)
    }];
  }
  return stripeV2Request<StripeConnectAccountSnapshot>(secret, `core/accounts?${include.toString()}`, {
    method: "POST",
    idempotencyKey: `quickpay_business_connect_${input.businessId}`,
    body: {
      display_name: input.businessName.slice(0, 100),
      contact_email: input.ownerEmail,
      ...(input.supportPhone ? { contact_phone: input.supportPhone.slice(0, 40) } : {}),
      identity: {
        country: "GB",
        entity_type: input.entityType,
        ...(Object.keys(businessDetails).length ? { business_details: businessDetails } : {})
      },
      configuration: {
        merchant: {
          capabilities: {
            card_payments: { requested: true }
          }
        }
      },
      defaults: {
        profile: {
          doing_business_as: input.businessName.slice(0, 500),
          ...(input.businessDescription ? { product_description: input.businessDescription.slice(0, 500) } : {}),
          ...(input.websiteUrl ? { business_url: input.websiteUrl.slice(0, 500) } : {})
        },
        responsibilities: {
          fees_collector: "stripe",
          losses_collector: "stripe"
        },
        currency: "gbp"
      },
      dashboard: "full",
      metadata: {
        quickpay_business_id: input.businessId,
        quickpay_integration: "direct_charges",
        ...(input.industry ? { quickpay_industry: input.industry.slice(0, 80) } : {}),
        ...(input.websiteUrl ? { quickpay_business_website: input.websiteUrl.slice(0, 500) } : {})
      }
    }
  });
}

export async function updateStripeConnectedAccountProfile(secret: string, accountId: string, input: {
  businessName: string;
  businessDescription: string;
  websiteUrl?: string | null;
}) {
  return stripeV2Request<StripeConnectAccountSnapshot>(secret, `core/accounts/${encodeURIComponent(accountId)}`, {
    method: "POST",
    body: {
      display_name: input.businessName.slice(0, 100),
      defaults: {
        profile: {
          doing_business_as: input.businessName.slice(0, 500),
          product_description: input.businessDescription.slice(0, 500),
          ...(input.websiteUrl ? { business_url: input.websiteUrl.slice(0, 500) } : {})
        }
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
