import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";
import { digestPin, hashPin } from "@/lib/pin-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ctx = await getStaffContext(request);
  if ("error" in ctx) return ctx.error;
  if (ctx.profile.role !== "owner") return NextResponse.json({ error: "Only the owner can reset staff passcodes." }, { status: 403 });

  try {
    const body = await request.json() as { staffId?: unknown };
    const staffId = typeof body.staffId === "string" ? body.staffId : "";
    if (!staffId || staffId === ctx.profile.id) return NextResponse.json({ error: "Choose a staff account to reset." }, { status: 400 });

    let staffQuery = ctx.db.from("staff_profiles").select("id,username,display_name,role,active").eq("id", staffId);
    staffQuery = ctx.profile.business_id ? staffQuery.eq("business_id", ctx.profile.business_id) : staffQuery.is("business_id", null);
    const { data: staff, error: staffError } = await staffQuery.maybeSingle();
    if (staffError) throw staffError;
    if (!staff || staff.role !== "staff") return NextResponse.json({ error: "Staff account not found." }, { status: 404 });
    if (staff.active !== true) return NextResponse.json({ error: "Reactivate this staff account before resetting its passcode." }, { status: 409 });

    let pin = "";
    let digest = "";
    for (let attempt = 0; attempt < 10; attempt++) {
      pin = String(randomInt(10_000_000, 100_000_000));
      digest = digestPin(pin);
      const { data: collision, error } = await ctx.db.from("staff_profiles").select("id").eq("pin_digest", digest).maybeSingle();
      if (error) throw error;
      if (!collision) break;
      pin = "";
    }
    if (!pin) return NextResponse.json({ error: "Could not generate a unique passcode. Please try again." }, { status: 503 });

    // Revoke first: if the registry is unavailable, do not rotate the PIN and
    // risk leaving a newly-issued credential behind without terminating sessions.
    const revokedAt = new Date().toISOString();
    const { error: revokeError } = await ctx.db.from("quickpay_staff_sessions")
      .update({ revoked_at: revokedAt, revoked_reason: "passcode_reset" })
      .eq("staff_profile_id", staffId).is("revoked_at", null);
    if (revokeError) throw revokeError;

    let updateQuery = ctx.db.from("staff_profiles").update({
      pin_hash: hashPin(pin), pin_digest: digest, pin_updated_at: revokedAt
    }).eq("id", staffId);
    updateQuery = ctx.profile.business_id ? updateQuery.eq("business_id", ctx.profile.business_id) : updateQuery.is("business_id", null);
    const { data: updated, error: updateError } = await updateQuery.select("id").maybeSingle();
    if (updateError || !updated) throw updateError || new Error("Staff account no longer exists.");

    return NextResponse.json({ ok: true, displayName: staff.display_name, username: staff.username, pin,
      message: "Passcode reset. Copy it now and give it directly to the staff member; all previous staff sessions have been invalidated." });
  } catch (error) {
    console.error("staff_pin_reset_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to reset this staff passcode. Please try again." }, { status: 500 });
  }
}
