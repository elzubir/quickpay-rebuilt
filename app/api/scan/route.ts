import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";
import { findPublicBusinessQr } from "@/lib/public-business-qr";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const db = supabaseAdmin();
    const allowed = await checkPublicRateLimit(db, request, "qr_scan", 30, 60);
    if (!allowed) return NextResponse.json({ ok: true });
    const body = await request.json() as { staffId?: unknown; token?: unknown };

    if (typeof body.token === "string" && /^[a-f0-9]{64}$/.test(body.token)) {
      const qr = await findPublicBusinessQr(db, body.token);
      if (!qr) return NextResponse.json({ ok: true });

      const { data: business } = await db.from("businesses").select("id,status")
        .eq("id", qr.business_id).maybeSingle();
      if (!business || business.status !== "active") return NextResponse.json({ ok: true });

      let staffId = qr.staff_id;
      if (qr.legacy) {
        const { data: staff } = await db.from("staff_profiles")
          .select("id,active,role,business_id").eq("id", qr.staff_id).maybeSingle();
        if (!staff?.active || staff.role !== "staff" || staff.business_id !== qr.business_id) {
          return NextResponse.json({ ok: true });
        }
      } else if (qr.qr_type === "member" && qr.membership_id) {
        const { data: member } = await db.from("business_members")
          .select("id,active,removed_at,suspended_at").eq("id", qr.membership_id)
          .eq("business_id", qr.business_id).maybeSingle();
        if (!member || !member.active || member.removed_at || member.suspended_at) return NextResponse.json({ ok: true });
        const { data: profile } = await db.from("business_member_profiles")
          .select("legacy_staff_profile_id,business_location_id").eq("membership_id", qr.membership_id)
          .eq("business_id", qr.business_id).maybeSingle();
        staffId = profile?.legacy_staff_profile_id || null;
      } else if (qr.qr_type === "location" && qr.business_location_id) {
        const { data: location } = await db.from("business_locations")
          .select("id,active").eq("id", qr.business_location_id).eq("business_id", qr.business_id).maybeSingle();
        if (!location?.active) return NextResponse.json({ ok: true });
      }

      const { error } = await db.from("qr_scans").insert({
        business_id: qr.business_id,
        staff_id: staffId,
        qr_code_id: qr.legacy ? null : qr.id,
        membership_id: qr.membership_id,
        business_location_id: qr.business_location_id
      });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // Standalone legacy staff QR tracking remains supported.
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
