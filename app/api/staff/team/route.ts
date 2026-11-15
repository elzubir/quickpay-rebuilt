import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const c = await getStaffContext(request);
  if ("error" in c) return c.error;
  if (c.profile.role !== "owner") return NextResponse.json({ error: "Only the owner can manage the staff team." }, { status: 403 });

  let query = c.db.from("staff_profiles")
    .select("id,username,email,display_name,role,active,created_at")
    .eq("role", "staff")
    .order("created_at", { ascending: false });
  query = c.profile.business_id ? query.eq("business_id", c.profile.business_id) : query.is("business_id", null);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Unable to load staff team. Apply the latest Supabase schema." }, { status: 500 });
  return NextResponse.json({ staff: data || [] });
}

export async function PATCH(request: Request) {
  const c = await getStaffContext(request);
  if ("error" in c) return c.error;
  if (c.profile.role !== "owner") return NextResponse.json({ error: "Only the owner can manage the staff team." }, { status: 403 });
  try {
    const body = await request.json() as { staffId?: unknown; active?: unknown };
    if (typeof body.staffId !== "string" || typeof body.active !== "boolean") return NextResponse.json({ error: "Invalid staff update." }, { status: 400 });
    if (body.staffId === c.profile.id) return NextResponse.json({ error: "You cannot deactivate your own owner account." }, { status: 400 });

    let lookup = c.db.from("staff_profiles").select("id").eq("id", body.staffId).eq("role", "staff");
    lookup = c.profile.business_id ? lookup.eq("business_id", c.profile.business_id) : lookup.is("business_id", null);
    const { data: staff, error: lookupError } = await lookup.maybeSingle();
    if (lookupError || !staff) return NextResponse.json({ error: "Staff member not found in this workspace." }, { status: 404 });

    let update = c.db.from("staff_profiles").update({ active: body.active }).eq("id", body.staffId);
    update = c.profile.business_id ? update.eq("business_id", c.profile.business_id) : update.is("business_id", null);
    const { error } = await update;
    if (error) return NextResponse.json({ error: "Could not update this staff member." }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
