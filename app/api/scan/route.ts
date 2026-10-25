import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try { const body = await request.json() as { staffId?: unknown }; const staffId = typeof body.staffId === "string" ? body.staffId : null;
    if (!staffId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(staffId)) return NextResponse.json({ ok: true });
    const db = supabaseAdmin(); const { data } = await db.from("staff_profiles").select("id,active").eq("id",staffId).maybeSingle(); if (data?.active) await db.from("qr_scans").insert({ staff_id: staffId });
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ ok: true }); }
}
