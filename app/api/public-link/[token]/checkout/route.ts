import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";
import { getStripeConnectSecret } from "@/lib/stripe-connect";
import { createStripePaymentProvider } from "@/lib/payment-providers/stripe";

export const runtime = "nodejs";

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function appBaseUrl() {
  const configured = process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  if (!configured) throw new Error("Set NEXT_PUBLIC_APP_URL or provide the Vercel deployment URL.");
  const url = new URL(configured);
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("The canonical QuickPay URL must use HTTPS.");
  }
  return url.origin;
}

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return NextResponse.json({ error: "This payment link is not valid." }, { status: 404 });
  }

  const idempotencyKey = request.headers.get("idempotency-key")?.trim() || "";
  if (!validUuid(idempotencyKey)) {
    return NextResponse.json({ error: "Refresh the payment page and try again." }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({})) as {
      amount?: unknown;
      tipAmount?: unknown;
      customerEmail?: unknown;
    };
    const customerEmail = typeof body.customerEmail === "string"
      ? body.customerEmail.trim().toLowerCase().slice(0, 254)
      : "";
    if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      return NextResponse.json({ error: "Enter a valid email address or leave it blank." }, { status: 400 });
    }

    const db = supabaseAdmin();
    const allowed = await checkPublicRateLimit(db, request, "business_link_checkout", 6, 60);
    if (!allowed) {
      return NextResponse.json({ error: "Too many payment attempts. Please wait a minute and try again." }, { status: 429 });
    }

    const { data: link, error: linkError } = await db.from("business_payment_links")
      .select("id,business_id,title,description,amount_mode,amount_pence,minimum_amount_pence,maximum_amount_pence,currency,allow_tips,expires_at,active")
      .eq("public_token", token).eq("active", true).maybeSingle();
    if (linkError || !link || (link.expires_at && new Date(link.expires_at).getTime() < Date.now())) {
      return NextResponse.json({ error: "This payment link is unavailable or has expired." }, { status: 404 });
    }
    if (String(link.currency || "gbp").toLowerCase() !== "gbp") {
      return NextResponse.json({ error: "This payment link does not use GBP." }, { status: 409 });
    }

    const [businessResult, providerResult] = await Promise.all([
      db.from("businesses").select("id,name,status").eq("id", link.business_id).maybeSingle(),
      db.from("business_provider_accounts")
        .select("provider_account_id,connection_status,charges_enabled,payouts_enabled,livemode,account_api_version,fees_collector,losses_collector")
        .eq("business_id", link.business_id).eq("provider", "stripe").maybeSingle()
    ]);
    if (businessResult.error || providerResult.error || !businessResult.data || businessResult.data.status !== "active") {
      return NextResponse.json({ error: "This business is not currently accepting payments." }, { status: 409 });
    }

    const provider = providerResult.data;
    if (!provider?.provider_account_id || provider.connection_status !== "active" ||
        provider.charges_enabled !== true || provider.payouts_enabled !== true || provider.livemode !== false ||
        provider.account_api_version !== "v2" || provider.fees_collector !== "stripe" ||
        provider.losses_collector !== "stripe") {
      return NextResponse.json({ error: "This business has not completed payment-provider verification yet." }, { status: 409 });
    }

    let amountPence: number;
    if (link.amount_mode === "fixed") {
      amountPence = Number(link.amount_pence);
    } else {
      const amount = typeof body.amount === "string" || typeof body.amount === "number" ? Number(body.amount) : NaN;
      const minimum = Number(link.minimum_amount_pence || 50);
      const maximum = Number(link.maximum_amount_pence || 1_000_000);
      if (!Number.isFinite(amount) || amount < minimum / 100 || amount > maximum / 100 ||
          Math.round(amount * 100) !== amount * 100) {
        return NextResponse.json({
          error: "Enter an amount within the payment link's permitted range."
        }, { status: 400 });
      }
      amountPence = Math.round(amount * 100);
    }
    if (!Number.isSafeInteger(amountPence) || amountPence < 50 || amountPence > 1_000_000) {
      return NextResponse.json({ error: "This payment link has an invalid amount." }, { status: 409 });
    }

    const requestedTip = typeof body.tipAmount === "string" || typeof body.tipAmount === "number"
      ? Number(body.tipAmount) : 0;
    if (!Number.isFinite(requestedTip) || requestedTip < 0 || Math.round(requestedTip * 100) !== requestedTip * 100) {
      return NextResponse.json({ error: "Enter a valid tip amount or leave it at zero." }, { status: 400 });
    }
    const tipAmountPence = link.allow_tips === true ? Math.round(requestedTip * 100) : 0;
    if (tipAmountPence < 0 || tipAmountPence > 1_000_000 || amountPence + tipAmountPence > 1_000_000) {
      return NextResponse.json({ error: "The total payment, including any tip, cannot exceed £10,000." }, { status: 400 });
    }
    const totalAmountPence = amountPence + tipAmountPence;

    const secret = getStripeConnectSecret();
    const paymentProvider = createStripePaymentProvider(secret, provider.provider_account_id);
    const site = appBaseUrl();
    const successUrl = `${site}/link/${token}?payment=success&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${site}/link/${token}?payment=cancelled`;
    const metadata = {
      quickpay_checkout: "business_link",
      business_id: link.business_id,
      provider_account_id: provider.provider_account_id,
      link_id: link.id,
      link_title: link.title,
      staff_id: "",
      base_amount_pence: String(amountPence),
      tip_amount_pence: String(tipAmountPence),
      reference: link.title
    };

    const session = await paymentProvider.createHostedCheckout({
      amountPence,
      tipAmountPence,
      currency: "gbp",
      businessName: businessResult.data.name,
      reference: link.title,
      customerEmail: customerEmail || undefined,
      successUrl,
      cancelUrl,
      metadata,
      idempotencyKey
    });

    const { error: attemptError } = await db.from("business_payment_checkouts").upsert({
      business_id: link.business_id,
      staff_id: null,
      provider: "stripe",
      provider_account_id: provider.provider_account_id,
      provider_checkout_id: session.checkoutId,
      provider_payment_id: session.paymentId,
      payment_link_id: link.id,
      amount_pence: totalAmountPence,
      base_amount_pence: amountPence,
      tip_amount_pence: tipAmountPence,
      currency: "gbp",
      reference: link.title,
      status: "created",
      expires_at: session.expiresAt ? new Date(session.expiresAt * 1000).toISOString() : null,
      updated_at: new Date().toISOString()
    }, { onConflict: "provider,provider_checkout_id" });
    if (attemptError) throw attemptError;

    return NextResponse.json({ url: session.checkoutUrl, mode: "test" }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    console.error("business_payment_link_checkout_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({
      error: "We could not start this test payment. Please refresh the link and try again."
    }, { status: 502 });
  }
}
