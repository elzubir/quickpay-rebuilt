import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";
import { isStripeTestSecret } from "@/lib/stripe-test-mode.mjs";
import { findPublicBusinessQr } from "@/lib/public-business-qr";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!/^[a-f0-9]{64}$/.test(token)) return NextResponse.json({ error: "This payment code is not valid." }, { status: 404 });

  try {
    const db = supabaseAdmin();
    if (!await checkPublicRateLimit(db, request, "public_business_qr_profile", 90, 60)) {
      return NextResponse.json({ error: "Too many requests. Please try again shortly." }, {
        status: 429,
        headers: { "Cache-Control": "no-store" }
      });
    }
    const qr = await findPublicBusinessQr(db, token);
    if (!qr) return NextResponse.json({ error: "This payment code is not active." }, { status: 404 });

    const [businessResult, providerResult] = await Promise.all([
      db.from("businesses").select("id,name,status,logo_url,brand_primary_color,brand_accent_color").eq("id", qr.business_id).maybeSingle(),
      db.from("business_provider_accounts")
        .select("provider_account_id,connection_status,charges_enabled,payouts_enabled,livemode,account_api_version,fees_collector,losses_collector")
        .eq("business_id", qr.business_id).eq("provider", "stripe").maybeSingle()
    ]);
    if (businessResult.error || providerResult.error || !businessResult.data ||
        businessResult.data.status !== "active") {
      return NextResponse.json({ error: "This payment profile is currently unavailable." }, { status: 404 });
    }

    let staffName = "";
    let locationName: string | null = null;
    if (qr.legacy) {
      const { data: staff } = await db.from("staff_profiles")
        .select("display_name,active,role,business_id").eq("id", qr.staff_id)
        .eq("business_id", qr.business_id).maybeSingle();
      if (!staff || !staff.active || staff.role !== "staff") {
        return NextResponse.json({ error: "This payment profile is currently unavailable." }, { status: 404 });
      }
      staffName = staff.display_name;
    } else if (qr.qr_type === "member" && qr.membership_id) {
      const [memberResult, profileResult] = await Promise.all([
        db.from("business_members").select("id,active,removed_at,suspended_at")
          .eq("id", qr.membership_id).eq("business_id", qr.business_id).maybeSingle(),
        db.from("business_member_profiles").select("display_name")
          .eq("membership_id", qr.membership_id).eq("business_id", qr.business_id).maybeSingle()
      ]);
      const member = memberResult.data;
      if (memberResult.error || profileResult.error || !member || !member.active || member.removed_at || member.suspended_at) {
        return NextResponse.json({ error: "This team payment profile is currently unavailable." }, { status: 404 });
      }
      staffName = profileResult.data?.display_name || "Team member";
    } else if (qr.qr_type === "location" && qr.business_location_id) {
      const { data: location, error } = await db.from("business_locations")
        .select("id,name,active").eq("id", qr.business_location_id)
        .eq("business_id", qr.business_id).maybeSingle();
      if (error || !location || !location.active) {
        return NextResponse.json({ error: "This business location is currently unavailable." }, { status: 404 });
      }
      locationName = location.name;
    } else if (qr.qr_type !== "business") {
      return NextResponse.json({ error: "This payment profile is currently unavailable." }, { status: 404 });
    }

    if (qr.business_location_id && !locationName) {
      const { data: location } = await db.from("business_locations")
        .select("id,name,active").eq("id", qr.business_location_id)
        .eq("business_id", qr.business_id).maybeSingle();
      if (!location?.active) return NextResponse.json({ error: "This business location is currently unavailable." }, { status: 404 });
      locationName = location.name;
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
      qrType: qr.qr_type,
      staffName: qr.qr_type === "business" ? "Business payment" : qr.qr_type === "location" ? "Location payment" : staffName,
      locationName,
      paymentReady,
      testMode: true,
      taxReady: false
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("public_business_qr_profile_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to load this payment profile." }, { status: 503 });
  }
}
