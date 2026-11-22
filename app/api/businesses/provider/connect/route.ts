import { NextResponse } from "next/server";
import { getBusinessContext } from "@/lib/business-auth";
import {
  connectedAccountState,
  createStripeConnectedAccount,
  createStripeOnboardingLink,
  getStripeConnectSecret
} from "@/lib/stripe-connect";

export const runtime = "nodejs";

function siteBaseUrl() {
  const configured = process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  if (!configured) throw new Error("Set NEXT_PUBLIC_APP_URL or provide the Vercel deployment URL.");
  const url = new URL(configured);
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("QuickPay's canonical app URL must use HTTPS.");
  }
  return url.origin;
}

export async function POST(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (context.membership.role !== "owner" && context.membership.role !== "admin") {
    return NextResponse.json({ error: "Only a business owner or administrator can connect a payment provider." }, { status: 403 });
  }

  try {
    const entityType = context.business.business_type === "sole_trader"
      ? "individual"
      : context.business.business_type === "charity"
        ? "non_profit"
        : ["limited_company", "partnership", "llp"].includes(context.business.business_type)
          ? "company"
          : null;
    if (!entityType) {
      return NextResponse.json({
        error: "Choose a supported legal business structure in Business settings before connecting Stripe."
      }, { status: 400 });
    }
    if (!context.user.email) {
      return NextResponse.json({ error: "Your verified QuickPay account needs an email address before Stripe can be connected." }, { status: 400 });
    }

    const secret = getStripeConnectSecret();
    const { data: existing, error: lookupError } = await context.db.from("business_provider_accounts")
      .select("id,provider_account_id,account_api_version")
      .eq("business_id", context.business.id).eq("provider", "stripe").maybeSingle();
    if (lookupError) throw lookupError;
    if (existing?.provider_account_id && existing.account_api_version !== "v2") {
      return NextResponse.json({ error: "This business has an older Stripe connection. It needs a reviewed migration before it can be used with the new payment flow." }, { status: 409 });
    }

    let accountId = existing?.provider_account_id || "";
    if (!accountId) {
      const { data: mainLocation, error: locationError } = await context.db.from("business_locations")
        .select("address_line_1,address_line_2,city,postcode,country_code")
        .eq("business_id", context.business.id).eq("is_default", true).maybeSingle();
      if (locationError) throw locationError;

      const account = await createStripeConnectedAccount(secret, {
        businessId: context.business.id,
        businessName: context.business.name,
        ownerEmail: context.user.email,
        entityType,
        legalName: context.business.legal_name,
        supportPhone: context.business.support_phone,
        industry: context.business.industry,
        businessDescription: context.business.business_description,
        websiteUrl: context.business.website_url,
        businessAddress: mainLocation ? {
          line1: mainLocation.address_line_1,
          line2: mainLocation.address_line_2,
          city: mainLocation.city,
          postalCode: mainLocation.postcode
        } : null
      });
      if (!account.id) throw new Error("Stripe did not return a connected-account ID.");
      accountId = account.id;
      const state = connectedAccountState(account);
      const { error: saveError } = await context.db.from("business_provider_accounts").upsert({
        business_id: context.business.id,
        provider: "stripe",
        provider_account_id: accountId,
        account_api_version: "v2",
        dashboard: "full",
        fees_collector: "stripe",
        losses_collector: "stripe",
        connection_status: state.connectionStatus,
        details_submitted: state.detailsSubmitted,
        charges_enabled: state.chargesEnabled,
        payouts_enabled: state.payoutsEnabled,
        requirements_due: state.requirementsDue,
        disabled_reason: state.disabledReason,
        livemode: false,
        last_synced_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }, { onConflict: "business_id,provider" });
      if (saveError) throw saveError;
    }

    const link = await createStripeOnboardingLink(secret, accountId, siteBaseUrl());
    if (!link.url) throw new Error("Stripe did not return a secure onboarding URL.");
    return NextResponse.json({ url: link.url, status: "pending", mode: "test" });
  } catch (error) {
    console.error("quickpay_connect_onboarding_error", error instanceof Error ? error.message : "unknown");
    const message = error instanceof Error ? error.message : "";
    const status = message.includes("not enabled") || message.includes("test secret key") || message.includes("locked to test")
      ? 503 : 502;
    return NextResponse.json({
      error: status === 503
        ? "Stripe Connect is not enabled for this test environment yet."
        : "We could not start Stripe onboarding. Check the Connect platform setup and try again."
    }, { status });
  }
}
