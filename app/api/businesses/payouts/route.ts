import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { getStripeConnectSecret } from "@/lib/stripe-connect";

export const runtime = "nodejs";

function isoTimestamp(seconds: number | null | undefined) {
  return seconds && seconds > 0 ? new Date(seconds * 1000).toISOString() : null;
}

function payoutSummary(payout: Stripe.Payout) {
  return {
    id: payout.id,
    amount: payout.amount,
    currency: payout.currency.toUpperCase(),
    status: payout.status,
    arrivalAt: isoTimestamp(payout.arrival_date),
    createdAt: isoTimestamp(payout.created),
    method: payout.method,
    type: payout.type,
    description: payout.description,
    failureCode: payout.failure_code
  };
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "payments.view")) {
    return NextResponse.json({ error: "You do not have permission to view payouts." }, { status: 403 });
  }

  const { data: provider, error: providerError } = await context.db.from("business_provider_accounts")
    .select("provider_account_id,connection_status,charges_enabled,payouts_enabled,livemode,account_api_version")
    .eq("business_id", context.business.id)
    .eq("provider", "stripe")
    .maybeSingle();
  if (providerError) return NextResponse.json({ error: "Unable to load payment-provider status." }, { status: 500 });
  if (!provider?.provider_account_id) {
    return NextResponse.json({ error: "Connect a Stripe account before viewing payouts." }, { status: 409 });
  }
  if (
    provider.connection_status !== "active" ||
    provider.payouts_enabled !== true ||
    provider.livemode !== false ||
    provider.account_api_version !== "v2"
  ) {
    return NextResponse.json({ error: "Payout information is unavailable until the connected Stripe test account is verified and payout-enabled." }, { status: 409 });
  }

  try {
    const stripe = new Stripe(getStripeConnectSecret(), { maxNetworkRetries: 2, timeout: 20_000 });
    const [balance, payoutList] = await Promise.all([
      stripe.balance.retrieve({}, { stripeAccount: provider.provider_account_id }),
      stripe.payouts.list({ limit: 30 }, { stripeAccount: provider.provider_account_id })
    ]);

    const gbpPayouts = payoutList.data.filter(payout => payout.currency.toLowerCase() === "gbp");
    if (gbpPayouts.length) {
      const rows = gbpPayouts.map(payout => ({
        business_id: context.business.id,
        provider: "stripe",
        provider_account_id: provider.provider_account_id,
        provider_payout_id: payout.id,
        amount_pence: payout.amount,
        currency: "gbp",
        status: payout.status,
        arrival_at: isoTimestamp(payout.arrival_date),
        method: payout.method || null,
        payout_type: payout.type || null,
        description: payout.description || null,
        failure_code: payout.failure_code || null,
        provider_created_at: isoTimestamp(payout.created),
        paid_at: payout.status === "paid" ? isoTimestamp(payout.created) : null,
        failed_at: payout.status === "failed" ? isoTimestamp(payout.created) : null,
        updated_at: new Date().toISOString()
      }));
      const { error: syncError } = await context.db.from("business_provider_payouts").upsert(rows, {
        onConflict: "provider,provider_account_id,provider_payout_id"
      });
      if (syncError) throw syncError;
    }

    const toAmounts = (items: Stripe.Balance.Available[] | undefined) => (items || []).map(item => ({
      amount: item.amount,
      currency: item.currency.toUpperCase()
    }));
    return NextResponse.json({
      testMode: true,
      refreshedAt: new Date().toISOString(),
      balance: {
        available: toAmounts(balance.available),
        pending: toAmounts(balance.pending),
        instantAvailable: toAmounts(balance.instant_available)
      },
      payouts: payoutList.data.map(payoutSummary),
      reconciliation: {
        providerPayoutsChecked: payoutList.data.length,
        localGbpPayoutsSynced: gbpPayouts.length
      },
      stale: false
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("business_payouts_provider_error", error instanceof Error ? error.message : "unknown");
    const { data: savedPayouts, error: savedError } = await context.db.from("business_provider_payouts")
      .select("provider_payout_id,amount_pence,currency,status,arrival_at,provider_created_at,method,payout_type,description,failure_code")
      .eq("business_id", context.business.id)
      .eq("provider", "stripe")
      .eq("provider_account_id", provider.provider_account_id)
      .order("provider_created_at", { ascending: false })
      .limit(30);
    if (savedError || !savedPayouts?.length) {
      return NextResponse.json({ error: "Stripe could not refresh payout information. Try again later." }, { status: 502 });
    }
    return NextResponse.json({
      testMode: true,
      refreshedAt: new Date().toISOString(),
      balance: null,
      payouts: savedPayouts.map(payout => ({
        id: payout.provider_payout_id,
        amount: Number(payout.amount_pence || 0),
        currency: String(payout.currency || "GBP").toUpperCase(),
        status: payout.status,
        arrivalAt: payout.arrival_at,
        createdAt: payout.provider_created_at,
        method: payout.method,
        type: payout.payout_type,
        description: payout.description,
        failureCode: payout.failure_code
      })),
      reconciliation: { providerPayoutsChecked: 0, localGbpPayoutsSynced: 0 },
      stale: true
    }, { headers: { "Cache-Control": "no-store" } });
  }
}
