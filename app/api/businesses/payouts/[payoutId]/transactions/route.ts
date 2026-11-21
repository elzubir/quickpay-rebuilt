import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { getStripeConnectSecret } from "@/lib/stripe-connect";

export const runtime = "nodejs";

function validPayoutId(value: string) {
  return /^po_[A-Za-z0-9]+$/.test(value);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ payoutId: string }> }
) {
  const businessContext = await getBusinessContext(request);
  if (!businessContext.ok) return businessContext.error;
  if (!hasBusinessPermission(businessContext, "payments.view")) {
    return NextResponse.json({ error: "You do not have permission to view payout details." }, { status: 403 });
  }

  const { payoutId } = await context.params;
  if (!validPayoutId(payoutId)) return NextResponse.json({ error: "Choose a valid payout." }, { status: 400 });

  const { data: provider, error: providerError } = await businessContext.db.from("business_provider_accounts")
    .select("provider_account_id,connection_status,payouts_enabled,livemode,account_api_version")
    .eq("business_id", businessContext.business.id)
    .eq("provider", "stripe")
    .maybeSingle();
  if (providerError) return NextResponse.json({ error: "Unable to load payment-provider status." }, { status: 500 });
  if (!provider?.provider_account_id || provider.connection_status !== "active" ||
      provider.payouts_enabled !== true || provider.livemode !== false ||
      provider.account_api_version !== "v2") {
    return NextResponse.json({ error: "The connected Stripe test account is not ready for payout details." }, { status: 409 });
  }

  const { data: savedPayout, error: savedPayoutError } = await businessContext.db.from("business_provider_payouts")
    .select("provider_payout_id,amount_pence,currency,status")
    .eq("business_id", businessContext.business.id)
    .eq("provider", "stripe")
    .eq("provider_account_id", provider.provider_account_id)
    .eq("provider_payout_id", payoutId)
    .maybeSingle();
  if (savedPayoutError) return NextResponse.json({ error: "Unable to verify the payout belongs to this business." }, { status: 500 });
  if (!savedPayout) return NextResponse.json({ error: "Payout not found for this business." }, { status: 404 });
  if (String(savedPayout.currency).toLowerCase() !== "gbp") {
    return NextResponse.json({ error: "Itemised QuickPay payout details are currently available for GBP payouts only." }, { status: 409 });
  }

  try {
    const stripe = new Stripe(getStripeConnectSecret(), { maxNetworkRetries: 2, timeout: 20_000 });
    const payout = await stripe.payouts.retrieve(payoutId, {}, {
      stripeAccount: provider.provider_account_id
    });
    if (payout.id !== payoutId || payout.livemode !== false ||
        payout.currency.toLowerCase() !== "gbp" ||
        payout.amount !== Number(savedPayout.amount_pence)) {
      return NextResponse.json({ error: "The provider payout does not match the saved business payout record." }, { status: 409 });
    }

    const transactions: Stripe.BalanceTransaction[] = [];
    let startingAfter: string | undefined;
    let complete = false;
    // A payout usually has relatively few transactions. Bound pagination so
    // one dashboard request cannot create an unbounded provider/API workload.
    for (let page = 0; page < 10; page += 1) {
      const result = await stripe.balanceTransactions.list({
        payout: payoutId,
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {})
      }, { stripeAccount: provider.provider_account_id });

      transactions.push(...result.data);
      if (!result.has_more) {
        complete = true;
        break;
      }
      startingAfter = result.data[result.data.length - 1]?.id;
      if (!startingAfter) break;
    }

    // Stripe also represents the payout itself as a balance transaction in
    // some reports. Exclude that settlement debit from the contributing items
    // used to compare the batch net with the payout sent to the bank.
    const contributing = transactions.filter(item => item.type !== "payout");
    const totalAmountPence = contributing.reduce((sum, item) => sum + item.amount, 0);
    const totalFeesPence = contributing.reduce((sum, item) => sum + item.fee, 0);
    const totalNetPence = contributing.reduce((sum, item) => sum + item.net, 0);
    const differencePence = totalNetPence - payout.amount;

    return NextResponse.json({
      payout: {
        id: payout.id,
        amountPence: payout.amount,
        currency: payout.currency.toUpperCase(),
        status: payout.status,
        arrivalDate: payout.arrival_date ? new Date(payout.arrival_date * 1000).toISOString() : null
      },
      summary: {
        transactionCount: contributing.length,
        totalAmountPence,
        totalFeesPence,
        totalNetPence,
        payoutAmountPence: payout.amount,
        differencePence,
        complete,
        matched: complete && differencePence === 0
      },
      transactions: contributing.map(item => {
        const source: unknown = item.source;
        const sourceId = typeof source === "string"
          ? source
          : source && typeof source === "object" && "id" in source
            ? String((source as { id: unknown }).id)
            : null;
        return {
          id: item.id,
          type: item.type,
          description: item.description,
          sourceId,
          amountPence: item.amount,
          feePence: item.fee,
          netPence: item.net,
          currency: item.currency.toUpperCase(),
          status: item.status,
          createdAt: new Date(item.created * 1000).toISOString(),
          availableAt: item.available_on ? new Date(item.available_on * 1000).toISOString() : null
        };
      })
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("business_payout_breakdown_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Stripe could not load the payout's transaction breakdown. Try again later." }, { status: 502 });
  }
}
