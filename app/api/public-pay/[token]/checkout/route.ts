import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";
import { getStripeConnectSecret } from "@/lib/stripe-connect";
import { createStripePaymentProvider } from "@/lib/payment-providers/stripe";
import { findPublicBusinessQr } from "@/lib/public-business-qr";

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

    const qr = await findPublicBusinessQr(db, token);
    if (!qr) return NextResponse.json({ error: "This payment code is not active." }, { status: 404 });

    const [businessResult, providerResult] = await Promise.all([
      db.from("businesses").select("id,name,status").eq("id", qr.business_id).maybeSingle(),
      db.from("business_provider_accounts")
        .select("provider_account_id,connection_status,charges_enabled,payouts_enabled,livemode,account_api_version,fees_collector,losses_collector")
        .eq("business_id", qr.business_id).eq("provider", "stripe").maybeSingle()
    ]);
    if (businessResult.error || providerResult.error ||
        !businessResult.data || businessResult.data.status !== "active") {
      return NextResponse.json({ error: "This business payment profile is currently unavailable." }, { status: 404 });
    }

    let membershipId: string | null = qr.membership_id;
    let locationId: string | null = qr.business_location_id;
    let staffId: string | null = qr.staff_id;

    if (qr.legacy) {
      const { data: staff } = await db.from("staff_profiles").select("id,active,role,business_id")
        .eq("id", qr.staff_id).eq("business_id", qr.business_id).maybeSingle();
      if (!staff || !staff.active || staff.role !== "staff") {
        return NextResponse.json({ error: "This business payment profile is currently unavailable." }, { status: 404 });
      }
    } else if (qr.qr_type === "member" && qr.membership_id) {
      const [memberResult, profileResult] = await Promise.all([
        db.from("business_members").select("id,active,removed_at,suspended_at")
          .eq("id", qr.membership_id).eq("business_id", qr.business_id).maybeSingle(),
        db.from("business_member_profiles").select("legacy_staff_profile_id,business_location_id")
          .eq("membership_id", qr.membership_id).eq("business_id", qr.business_id).maybeSingle()
      ]);
      const member = memberResult.data;
      if (memberResult.error || profileResult.error || !member || !member.active || member.removed_at || member.suspended_at) {
        return NextResponse.json({ error: "This team payment profile is currently unavailable." }, { status: 404 });
      }
      staffId = profileResult.data?.legacy_staff_profile_id || null;
      locationId = locationId || profileResult.data?.business_location_id || null;
    } else if (qr.qr_type === "location" && qr.business_location_id) {
      const { data: location } = await db.from("business_locations").select("id,active")
        .eq("id", qr.business_location_id).eq("business_id", qr.business_id).maybeSingle();
      if (!location?.active) return NextResponse.json({ error: "This business location is currently unavailable." }, { status: 404 });
    } else if (qr.qr_type !== "business") {
      return NextResponse.json({ error: "This business payment profile is currently unavailable." }, { status: 404 });
    }

    if (locationId) {
      const { data: location } = await db.from("business_locations").select("id,active")
        .eq("id", locationId).eq("business_id", qr.business_id).maybeSingle();
      if (!location?.active) return NextResponse.json({ error: "This business location is currently unavailable." }, { status: 404 });
    }

    const provider = providerResult.data;
    if (!provider?.provider_account_id || provider.connection_status !== "active" ||
        provider.charges_enabled !== true || provider.payouts_enabled !== true || provider.livemode !== false ||
        provider.account_api_version !== "v2" || provider.fees_collector !== "stripe" || provider.losses_collector !== "stripe") {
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
      provider_account_id: provider.provider_account_id,
      reference,
      base_amount_pence: String(amountPence),
      tip_amount_pence: "0",
      ...(qr.legacy ? {} : { qr_code_id: qr.id }),
      ...(membershipId ? { membership_id: membershipId } : {}),
      ...(locationId ? { business_location_id: locationId } : {}),
      ...(staffId ? { staff_id: staffId } : {})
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
      staff_id: staffId,
      qr_code_id: qr.legacy ? null : qr.id,
      membership_id: membershipId,
      business_location_id: locationId,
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
      // Never return a checkout URL when QuickPay cannot reconcile it.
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
