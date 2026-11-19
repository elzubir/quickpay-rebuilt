import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const db = supabaseAdmin();
    const allowed = await checkPublicRateLimit(db, request, "qr_scan", 30, 60);
    if (!allowed) return NextResponse.json({ ok: true });
    const body = await request.json() as { staffId?: unknown; token?: unknown };

    // Business QR scans are recorded only after the visitor's browser explicitly
    // posts the event; the public profile GET remains read-only.
    if (typeof body.token === "string" && /^[a-f0-9]{64}$/.test(body.token)) {
      const { data: qr, error: qrError } = await db.from("staff_qr_codes")
        .select("business_id,staff_id,active").eq("public_token", body.token).eq("active", true).maybeSingle();
      if (qrError || !qr) return NextResponse.json({ ok: true });
      const [businessResult, staffResult] = await Promise.all([
        db.from("businesses").select("id,status").eq("id", qr.business_id).maybeSingle(),
        db.from("staff_profiles").select("id,active,role,business_id").eq("id", qr.staff_id).maybeSingle()
      ]);
      if (businessResult.data?.status === "suspended" || !businessResult.data ||
          !staffResult.data?.active || staffResult.data.role !== "staff" ||
          staffResult.data.business_id !== qr.business_id) {
        return NextResponse.json({ ok: true });
      }
      const { error } = await db.from("qr_scans").insert({ business_id: qr.business_id, staff_id: qr.staff_id });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // Legacy staff QR tracking remains supported.
    const id = typeof body.staffId === "string" ? body.staffId : null;
    if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ ok: true });
    }
    const { data } = await db.from("staff_profiles").select("id,active,role,business_id").eq("id", id).maybeSingle();
    if (data?.active && data.role === "staff" && data.business_id === null) {
      const { error } = await db.from("qr_scans").insert({ staff_id: id });
      if (error) throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("qr_scan_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Scan tracking is temporarily unavailable." }, { status: 503 });
  }
}
