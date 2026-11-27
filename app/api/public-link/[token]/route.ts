import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";
import { isStripeTestSecret } from "@/lib/stripe-test-mode.mjs";
export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{64}$/.test(token)) return NextResponse.json({ error: "This payment link is not valid." }, { status: 404 });
  try {
    const db = supabaseAdmin();
    if (!await checkPublicRateLimit(db, request, "public_business_link_profile", 90, 60)) {
      return NextResponse.json({ error: "Too many requests. Please try again shortly." }, {
        status: 429,
        headers: { "Cache-Control": "no-store" }
      });
    }
    const { data: link, error } = await db.from("business_payment_links")
      .select("id,business_id,title,description,amount_mode,amount_pence,minimum_amount_pence,maximum_amount_pence,currency,allow_tips,expires_at,active")
      .eq("public_token", token).eq("active", true).maybeSingle();
    if (error || !link || (link.expires_at && new Date(link.expires_at).getTime() < Date.now())) {
      return NextResponse.json({ error: "This payment link is unavailable or has expired." }, { status: 404 });
    }
    const { data: business, error: businessError } = await db.from("businesses")
      .select("name,logo_url,brand_primary_color,brand_accent_color,support_email,status")
      .eq("id", link.business_id).neq("status", "suspended").maybeSingle();
    if (businessError || !business) return NextResponse.json({ error: "This business is not currently available." }, { status: 404 });
    const { data: provider, error: providerError } = await db.from("business_provider_accounts")
      .select("provider_account_id,charges_enabled,payouts_enabled,details_submitted,connection_status,livemode,account_api_version,fees_collector,losses_collector")
      .eq("business_id", link.business_id).eq("provider", "stripe").maybeSingle();
    if (providerError) throw providerError;
    const paymentReady = process.env.STRIPE_CONNECT_ENABLED === "true" &&
      process.env.STRIPE_CONNECT_TEST_MODE_ONLY === "true" &&
      isStripeTestSecret(process.env.STRIPE_SECRET_KEY) &&
      business.status === "active" &&
      Boolean(provider?.provider_account_id) &&
      provider?.connection_status === "active" &&
      provider?.charges_enabled === true &&
      provider?.payouts_enabled === true &&
      provider?.livemode === false &&
      provider?.account_api_version === "v2" &&
      provider?.fees_collector === "stripe" &&
      provider?.losses_collector === "stripe";
    return NextResponse.json({ link, business, paymentReady, testMode: true }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch {
    return NextResponse.json({ error: "Unable to load this payment link." }, { status: 503 });
  }
}
