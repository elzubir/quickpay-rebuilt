import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { connectedAccountState, type StripeConnectAccountSnapshot } from "@/lib/stripe-connect";

export const runtime = "nodejs";

type ThinEventNotification = {
  id: string;
  type: string;
  livemode: boolean;
  related_object?: { id?: string; type?: string; url?: string } | null;
  fetchRelatedObject?: () => Promise<unknown>;
};

async function finishEvent(
  db: ReturnType<typeof supabaseAdmin>,
  eventId: string,
  leaseToken: string,
  status: "processed" | "ignored" | "failed",
  error: string | null = null
) {
  const { data, error: finishError } = await db.rpc("quickpay_finish_stripe_webhook_event", {
    p_stripe_event_id: eventId,
    p_lease_token: leaseToken,
    p_status: status,
    p_error: error?.slice(0, 500) || null
  });
  if (finishError || data !== true) throw finishError || new Error("The webhook processing lease could not be completed.");
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_SECRET_KEY || "";
  const webhookSecret = process.env.STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET || "";

  if (
    process.env.STRIPE_CONNECT_ENABLED !== "true" ||
    process.env.STRIPE_CONNECT_TEST_MODE_ONLY !== "true" ||
    !secret.startsWith("sk_test_") ||
    !webhookSecret
  ) {
    return NextResponse.json({ error: "The Connect account-event webhook is not configured for test mode." }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing Stripe signature." }, { status: 400 });

  const raw = await request.text();
  const stripe = new Stripe(secret, { maxNetworkRetries: 2, timeout: 20_000 });
  let notification: ThinEventNotification;
  try {
    notification = stripe.parseEventNotification(raw, signature, webhookSecret) as unknown as ThinEventNotification;
  } catch {
    return NextResponse.json({ error: "Invalid Stripe event-notification signature or payload." }, { status: 400 });
  }

  if (notification.livemode) {
    return NextResponse.json({ error: "Live-mode events are not accepted by this test-only endpoint." }, { status: 400 });
  }

  const db = supabaseAdmin();
  let leaseToken: string | null = null;

  try {
    const accountEvent = notification.type.startsWith("v2.core.account.");
    const accountPropertyEvent = notification.type.startsWith("v2.core.account[");
    const supportedAccountEvent = accountEvent || accountPropertyEvent;

    const accountId = notification.related_object?.id || null;
    const { data: claims, error: claimError } = await db.rpc("quickpay_claim_stripe_webhook_event", {
      p_stripe_event_id: notification.id,
      p_event_type: notification.type,
      p_connected_account_id: accountId,
      p_livemode: false,
      p_lease_seconds: 120
    });
    if (claimError) throw claimError;

    const claim = Array.isArray(claims) ? claims[0] : null;
    if (!claim) throw new Error("Webhook event claim returned no result.");
    if (claim.claimed !== true) {
      if (claim.terminal === true) return NextResponse.json({ received: true, duplicate: true });
      return NextResponse.json({ error: "This event is already being processed." }, { status: 500 });
    }

    leaseToken = typeof claim.lease_token === "string" ? claim.lease_token : null;
    if (!leaseToken) throw new Error("Webhook event claim did not provide a processing lease.");

    if (!supportedAccountEvent || !accountId?.startsWith("acct_")) {
      await finishEvent(db, notification.id, leaseToken, "ignored", "This endpoint only handles connected Accounts v2 account events.");
      return NextResponse.json({ received: true, ignored: true });
    }

    const { data: linked, error: lookupError } = await db.from("business_provider_accounts")
      .select("business_id,provider_account_id")
      .eq("provider", "stripe")
      .eq("provider_account_id", accountId)
      .maybeSingle();
    if (lookupError) throw lookupError;

    if (!linked) {
      await finishEvent(db, notification.id, leaseToken, "ignored", "The connected account is not linked to a QuickPay business.");
      return NextResponse.json({ received: true, ignored: true });
    }

    let state: ReturnType<typeof connectedAccountState> | {
      connectionStatus: "restricted";
      detailsSubmitted: false;
      chargesEnabled: false;
      payoutsEnabled: false;
      requirementsDue: { id: string; description: string }[];
      disabledReason: string;
      livemode?: false;
    };

    if (notification.type === "v2.core.account.closed") {
      state = {
        connectionStatus: "restricted",
        detailsSubmitted: false,
        chargesEnabled: false,
        payoutsEnabled: false,
        requirementsDue: [{ id: "account_closed", description: "This Stripe connected account has been closed." }],
        disabledReason: "account_closed",
        livemode: false
      };
    } else {
      if (!notification.fetchRelatedObject) {
        throw new Error("The Accounts v2 event does not include a related account fetch method.");
      }
      const account = await notification.fetchRelatedObject() as StripeConnectAccountSnapshot | null;
      if (!account || account.id !== accountId || account.livemode !== false) {
        throw new Error("Stripe returned an account that does not match this test-mode event.");
      }

      if (account.metadata?.quickpay_business_id && account.metadata.quickpay_business_id !== linked.business_id) {
        throw new Error("The connected-account business metadata does not match the saved QuickPay relationship.");
      }
      state = connectedAccountState(account);
    }

    const { error: updateError } = await db.from("business_provider_accounts").update({
      connection_status: state.connectionStatus,
      details_submitted: state.detailsSubmitted,
      charges_enabled: state.chargesEnabled,
      payouts_enabled: state.payoutsEnabled,
      requirements_due: state.requirementsDue,
      disabled_reason: state.disabledReason,
      livemode: false,
      last_synced_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }).eq("business_id", linked.business_id).eq("provider", "stripe")
      .eq("provider_account_id", accountId);

    if (updateError) throw updateError;
    await finishEvent(db, notification.id, leaseToken, "processed");
    return NextResponse.json({ received: true, updated: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Connect account-event webhook error";
    if (leaseToken) {
      try {
        await finishEvent(db, notification.id, leaseToken, "failed", message);
      } catch (finishError) {
        console.error("quickpay_connect_platform_webhook_finish_error", finishError instanceof Error ? finishError.message : "unknown");
      }
    }
    console.error("quickpay_connect_platform_webhook_error", message);
    return NextResponse.json({ error: "Connect account status could not be synced; Stripe should retry this event." }, { status: 500 });
  }
}
