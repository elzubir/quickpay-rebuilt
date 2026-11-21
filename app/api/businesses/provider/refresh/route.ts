import { NextResponse } from "next/server";
import { getBusinessContext } from "@/lib/business-auth";
import {
  connectedAccountState,
  getStripeConnectSecret,
  retrieveStripeConnectedAccount
} from "@/lib/stripe-connect";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (context.membership.role !== "owner" && context.membership.role !== "admin") {
    return NextResponse.json({ error: "Only a business owner or administrator can refresh provider status." }, { status: 403 });
  }

  try {
    const { data: provider, error: lookupError } = await context.db.from("business_provider_accounts")
      .select("provider_account_id,account_api_version")
      .eq("business_id", context.business.id).eq("provider", "stripe").maybeSingle();
    if (lookupError) throw lookupError;
    if (!provider?.provider_account_id) {
      return NextResponse.json({ error: "Connect a Stripe account first." }, { status: 404 });
    }
    if (provider.account_api_version !== "v2") {
      return NextResponse.json({ error: "This Stripe account needs a reviewed migration before status can be refreshed." }, { status: 409 });
    }

    const secret = getStripeConnectSecret();
    const account = await retrieveStripeConnectedAccount(secret, provider.provider_account_id);
    if (account.livemode === true) {
      return NextResponse.json({ error: "A live-mode account cannot be attached while QuickPay is in test-only mode." }, { status: 409 });
    }
    const state = connectedAccountState(account);
    const { error: updateError } = await context.db.from("business_provider_accounts").update({
      connection_status: state.connectionStatus,
      details_submitted: state.detailsSubmitted,
      charges_enabled: state.chargesEnabled,
      payouts_enabled: state.payoutsEnabled,
      requirements_due: state.requirementsDue,
      disabled_reason: state.disabledReason,
      livemode: false,
      last_synced_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }).eq("business_id", context.business.id).eq("provider", "stripe");
    if (updateError) throw updateError;

    return NextResponse.json({
      provider: {
        provider: "stripe",
        connection_status: state.connectionStatus,
        details_submitted: state.detailsSubmitted,
        charges_enabled: state.chargesEnabled,
        payouts_enabled: state.payoutsEnabled,
        requirements_due: state.requirementsDue,
        disabled_reason: state.disabledReason,
        livemode: false
      }
    });
  } catch (error) {
    console.error("quickpay_connect_refresh_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to refresh Stripe status. Try again later." }, { status: 502 });
  }
}
