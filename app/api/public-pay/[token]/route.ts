import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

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

    const [businessResult, staffResult] = await Promise.all([
      db.from("businesses").select("id,name,status,logo_url,brand_primary_color,brand_accent_color").eq("id", qr.business_id).maybeSingle(),
      db.from("staff_profiles").select("display_name,active").eq("id", qr.staff_id).eq("business_id", qr.business_id).maybeSingle()
    ]);
    if (businessResult.error || staffResult.error || !businessResult.data || !staffResult.data || !staffResult.data.active || businessResult.data.status === "suspended") {
      return NextResponse.json({ error: "This payment profile is currently unavailable." }, { status: 404 });
    }

    await db.from("qr_scans").insert({ business_id: qr.business_id, staff_id: qr.staff_id });

    // The QR profile is intentionally non-payable until the Connect checkout route is implemented and activated.
    return NextResponse.json({
      business: businessResult.data,
      staffName: staffResult.data.display_name,
      paymentReady: false,
      taxReady: Boolean(provider?.tax_enabled)
    });
  } catch {
    return NextResponse.json({ error: "Unable to load this payment profile." }, { status: 503 });
  }
}
