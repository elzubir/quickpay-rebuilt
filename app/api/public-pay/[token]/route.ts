import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isStripeTestSecret } from "@/lib/stripe-test-mode.mjs";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!/^[a-f0-9]{64}$/.test(token)) return NextResponse.json({ error: "This payment code is not valid." }, { status: 404 });

  try {
    const db = supabaseAdmin();
    const { data: qr, error } = await db.from("staff_qr_codes")
      .select("business_id,staff_id,active")
      .eq("public_token", token).eq("active", true).maybeSingle();
    if (error || !qr) return NextResponse.json({ error: "This payment code is not active." }, { status: 404 });

    const [businessResult, staffResult, providerResult] = await Promise.all([
      db.from("businesses").select("id,name,status,logo_url,brand_primary_color,brand_accent_color").eq("id", qr.business_id).maybeSingle(),
      db.from("staff_profiles").select("display_name,active,role,business_id").eq("id", qr.staff_id).eq("business_id", qr.business_id).maybeSingle(),
      db.from("business_provider_accounts")
        .select("provider_account_id,connection_status,charges_enabled,payouts_enabled,livemode,account_api_version,fees_collector,losses_collector")
        .eq("business_id", qr.business_id).eq("provider", "stripe").maybeSingle()
    ]);
    if (businessResult.error || staffResult.error || providerResult.error || !businessResult.data || businessResult.data.status !== "active" || !staffResult.data || staffResult.data.active !== true || staffResult.data.role !== "staff" || staffResult.data.business_id !== qr.business_id) {
      return NextResponse.json({ error: "This payment profile is currently unavailable." }, { status: 404 });
    }

    const provider = providerResult.data;
    const paymentReady = process.env.STRIPE_CONNECT_ENABLED === "true" &&
      process.env.STRIPE_CONNECT_TEST_MODE_ONLY === "true" &&
      isStripeTestSecret(process.env.STRIPE_SECRET_KEY) &&
      Boolean(provider?.provider_account_id) &&
      provider?.connection_status === "active" &&
      provider?.charges_enabled === true &&
      provider?.payouts_enabled === true &&
      provider?.livemode === false &&
      provider?.account_api_version === "v2" &&
      provider?.fees_collector === "stripe" &&
      provider?.losses_collector === "stripe";

    return NextResponse.json({
      business: businessResult.data,
      staffName: staffResult.data.display_name,
      paymentReady,
      testMode: true,
      taxReady: false
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to load this payment profile." }, { status: 503 });
  }
}
