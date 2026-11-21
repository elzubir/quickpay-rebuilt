import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { isStripeTestSecret } from "@/lib/stripe-test-mode.mjs";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "business.settings")) {
    return NextResponse.json({ error: "You do not have permission to view payment-provider settings." }, { status: 403 });
  }

  const { data, error } = await context.db.from("business_provider_accounts")
    .select("provider,provider_account_id,connection_status,details_submitted,charges_enabled,payouts_enabled,livemode,account_api_version,dashboard,fees_collector,losses_collector,requirements_due,disabled_reason,last_synced_at")
    .eq("business_id", context.business.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: "Unable to load payment-provider status." }, { status: 500 });
  return NextResponse.json({
    providers: (data || []).map(provider => ({
      provider: provider.provider,
      hasConnectedAccount: Boolean(provider.provider_account_id),
      accountReferenceLast4: provider.provider_account_id ? String(provider.provider_account_id).slice(-4) : null,
      connection_status: provider.connection_status,
      details_submitted: provider.details_submitted,
      charges_enabled: provider.charges_enabled,
      payouts_enabled: provider.payouts_enabled,
      livemode: provider.livemode,
      account_api_version: provider.account_api_version,
      dashboard: provider.dashboard,
      fees_collector: provider.fees_collector,
      losses_collector: provider.losses_collector,
      requirements_due: provider.requirements_due,
      disabled_reason: provider.disabled_reason,
      last_synced_at: provider.last_synced_at
    })),
    connectEnabled: process.env.STRIPE_CONNECT_ENABLED === "true" &&
      process.env.STRIPE_CONNECT_TEST_MODE_ONLY === "true" &&
      isStripeTestSecret(process.env.STRIPE_SECRET_KEY),
    testModeOnly: process.env.STRIPE_CONNECT_TEST_MODE_ONLY === "true"
  });
}
