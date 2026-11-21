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
    return NextResponse.json({ error: "This payment code is not valid." }, { status: 404 });
  }

  const idempotencyKey = request.headers.get("idempotency-key")?.trim() || "";
  if (!validUuid(idempotencyKey)) {
    return NextResponse.json({ error: "Refresh the payment page and try again." }, { status: 400 });
  }

  try {
    const body = await request.json() as {
      amount?: unknown;
      reference?: unknown;
      customerEmail?: unknown;
    };
    const amount = typeof body.amount === "string" || typeof body.amount === "number" ? Number(body.amount) : NaN;
    if (!Number.isFinite(amount) || amount < 0.5 || amount > 10000 || Math.round(amount * 100) !== amount * 100) {
      return NextResponse.json({ error: "Enter an amount between £0.50 and £10,000." }, { status: 400 });
    }
    const reference = typeof body.reference === "string"
      ? body.reference.trim().replace(/\s+/g, " ").slice(0, 120)
      : "";
    const customerEmail = typeof body.customerEmail === "string"
      ? body.customerEmail.trim().toLowerCase().slice(0, 254)
      : "";
    if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      return NextResponse.json({ error: "Enter a valid email address or leave it blank." }, { status: 400 });
    }

    const db = supabaseAdmin();
    const allowed = await checkPublicRateLimit(db, request, "business_qr_checkout", 6, 60);
    if (!allowed) {
      return NextResponse.json({ error: "Too many payment attempts. Please wait a minute and try again." }, { status: 429 });
    }

    const { data: qr, error: qrError } = await db.from("staff_qr_codes")
      .select("business_id,staff_id,active")
      .eq("public_token", token).eq("active", true).maybeSingle();
    if (qrError || !qr) return NextResponse.json({ error: "This payment code is not active." }, { status: 404 });

    const [businessResult, staffResult, providerResult] = await Promise.all([
      db.from("businesses").select("id,name,status").eq("id", qr.business_id).maybeSingle(),
      db.from("staff_profiles").select("id,active,role,business_id").eq("id", qr.staff_id).eq("business_id", qr.business_id).maybeSingle(),
      db.from("business_provider_accounts")
        .select("provider_account_id,connection_status,charges_enabled,payouts_enabled,livemode,account_api_version,fees_collector,losses_collector")
        .eq("business_id", qr.business_id).eq("provider", "stripe").maybeSingle()
    ]);
    if (businessResult.error || staffResult.error || providerResult.error ||
        !businessResult.data || businessResult.data.status !== "active" ||
        !staffResult.data || staffResult.data.active !== true || staffResult.data.role !== "staff" ||
        staffResult.data.business_id !== qr.business_id) {
      return NextResponse.json({ error: "This business payment profile is currently unavailable." }, { status: 404 });
    }

    const provider = providerResult.data;
    if (!provider?.provider_account_id || provider.connection_status !== "active" ||
        provider.charges_enabled !== true || provider.payouts_enabled !== true || provider.livemode !== false || provider.account_api_version !== "v2" ||
        provider.fees_collector !== "stripe" || provider.losses_collector !== "stripe") {
      return NextResponse.json({ error: "This business has not completed payment-provider verification yet." }, { status: 409 });
    }

    const secret = getStripeConnectSecret();
    const paymentProvider = createStripePaymentProvider(secret, provider.provider_account_id);
    const amountPence = Math.round(amount * 100);
    const site = appBaseUrl();
    const successUrl = `${site}/pay/${token}?payment=success&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${site}/pay/${token}?payment=cancelled`;

    const metadata = {
      quickpay_checkout: "business_direct",
      business_id: qr.business_id,
      staff_id: qr.staff_id,
      provider_account_id: provider.provider_account_id,
      reference,
      base_amount_pence: String(amountPence),
      tip_amount_pence: "0"
    };
    const session = await paymentProvider.createHostedCheckout({
      amountPence,
      currency: "gbp",
      businessName: businessResult.data.name,
      reference,
      customerEmail: customerEmail || undefined,
      successUrl,
      cancelUrl,
      metadata,
      idempotencyKey
    });

    const { error: attemptError } = await db.from("business_payment_checkouts").upsert({
      business_id: qr.business_id,
      staff_id: qr.staff_id,
      provider: "stripe",
      provider_account_id: provider.provider_account_id,
      provider_checkout_id: session.checkoutId,
      provider_payment_id: session.paymentId,
      amount_pence: amountPence,
      base_amount_pence: amountPence,
      tip_amount_pence: 0,
      currency: "gbp",
      reference: reference || null,
      status: "created",
      expires_at: session.expiresAt ? new Date(session.expiresAt * 1000).toISOString() : null,
      updated_at: new Date().toISOString()
    }, { onConflict: "provider,provider_checkout_id" });

    if (attemptError) {
      // Do not hand out a payment URL that QuickPay cannot reconcile safely.
      // The checkout URL is not returned if the local attempt cannot be stored.
      throw attemptError;
    }

    return NextResponse.json({ url: session.checkoutUrl, mode: "test" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("business_qr_checkout_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({
      error: "We could not start this test payment. The business may need to refresh its provider setup."
    }, { status: 502 });
  }
}
