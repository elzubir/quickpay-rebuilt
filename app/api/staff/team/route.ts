import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { digestPin, hashPin } from "@/lib/pin-auth";

export const runtime = "nodejs";

async function makeTemporaryPin(db: ReturnType<typeof supabaseAdmin>) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const pin = String(randomInt(10_000_000, 100_000_000));
    const digest = digestPin(pin);
    const { data, error } = await db.from("staff_profiles").select("id").eq("pin_digest", digest).maybeSingle();
    if (error) throw error;
    if (!data) return { pin, digest };
  }
  throw new Error("Could not generate a unique temporary passcode.");
}

export async function GET(request: Request) {
  const c = await getStaffContext(request);
  if ("error" in c) return c.error;
  if (c.profile.role !== "owner") return NextResponse.json({ error: "Only the owner can manage the staff team." }, { status: 403 });

  let query = c.db.from("staff_profiles")
    .select("id,username,email,display_name,role,active,created_at,removed_at")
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
    const body = await request.json() as { staffId?: unknown; active?: unknown; remove?: unknown; restore?: unknown };
    const staffId = typeof body.staffId === "string" ? body.staffId.trim() : "";
    if (!staffId || staffId === c.profile.id) return NextResponse.json({ error: "Choose a staff account, not your owner account." }, { status: 400 });
    if (body.active !== undefined && typeof body.active !== "boolean") return NextResponse.json({ error: "Invalid staff access status." }, { status: 400 });
    if (body.remove !== undefined && typeof body.remove !== "boolean") return NextResponse.json({ error: "Invalid removal request." }, { status: 400 });
    if (body.restore !== undefined && typeof body.restore !== "boolean") return NextResponse.json({ error: "Invalid restoration request." }, { status: 400 });
    const removalAction = body.remove === true || body.restore === true;
    if (body.remove === true && body.restore === true) return NextResponse.json({ error: "Choose remove or restore, not both." }, { status: 400 });
    if (removalAction && body.active !== undefined) return NextResponse.json({ error: "Removal or restoration must be a separate action." }, { status: 400 });
    if (!removalAction && typeof body.active !== "boolean") return NextResponse.json({ error: "Choose pause or reactivate." }, { status: 400 });

    let lookup = c.db.from("staff_profiles").select("id,username,display_name,role,active,removed_at").eq("id", staffId).eq("role", "staff");
    lookup = c.profile.business_id ? lookup.eq("business_id", c.profile.business_id) : lookup.is("business_id", null);
    const { data: staff, error: lookupError } = await lookup.maybeSingle();
    if (lookupError) throw lookupError;
    if (!staff) return NextResponse.json({ error: "Staff member not found in this workspace." }, { status: 404 });

    const now = new Date().toISOString();
    const updateData: Record<string, unknown> = { updated_at: now };
    let temporaryPin: string | undefined;
    let action = "staff.access_paused";
    if (body.remove === true) {
      if (staff.removed_at) return NextResponse.json({ error: "This staff account has already been removed." }, { status: 409 });
      updateData.active = false;
      updateData.removed_at = now;
      updateData.removed_by = c.profile.id;
      updateData.pin_hash = null;
      updateData.pin_digest = null;
      updateData.pin_updated_at = now;
      action = "staff.removed";
    } else if (body.restore === true) {
      if (!staff.removed_at) return NextResponse.json({ error: "This staff account is not removed." }, { status: 409 });
      const generated = await makeTemporaryPin(c.db);
      temporaryPin = generated.pin;
      updateData.active = true;
      updateData.removed_at = null;
      updateData.removed_by = null;
      updateData.pin_hash = hashPin(generated.pin);
      updateData.pin_digest = generated.digest;
      updateData.pin_updated_at = now;
      action = "staff.restored";
    } else {
      if (staff.removed_at) return NextResponse.json({ error: "Restore this staff account before changing its access." }, { status: 409 });
      updateData.active = body.active as boolean;
      // Bump the PIN version as well so any legacy 12-hour bearer token is
      // invalidated even if an access-state change is later reversed.
      updateData.pin_updated_at = now;
      action = body.active ? "staff.access_reactivated" : "staff.access_paused";
    }

    let update = c.db.from("staff_profiles").update(updateData).eq("id", staffId);
    update = c.profile.business_id ? update.eq("business_id", c.profile.business_id) : update.is("business_id", null);
    const { error: updateError } = await update;
    if (updateError) throw updateError;

    // Revoke all old browser sessions on every access-state change. This prevents
    // a paused account's old session from becoming valid again after reactivation.
    const { error: revokeSessionsError } = await c.db.from("quickpay_staff_sessions")
      .update({ revoked_at: now, revoked_reason: action })
      .eq("staff_profile_id", staffId).is("revoked_at", null);
    if (revokeSessionsError) throw revokeSessionsError;

    if (c.profile.business_id) {
      const qrActive = body.remove === true ? false : body.restore === true ? true : body.active as boolean;
      const { error: qrError } = await c.db.from("staff_qr_codes")
        .update({ active: qrActive, updated_at: now })
        .eq("staff_id", staffId).eq("business_id", c.profile.business_id);
      if (qrError) throw qrError;
      const { error: auditError } = await c.db.from("business_audit_logs").insert({
        business_id: c.profile.business_id,
        actor_user_id: c.profile.id,
        action,
        target_type: "staff",
        target_id: staffId,
        details: { previousStatus: staff.removed_at ? "removed" : staff.active ? "active" : "paused", action }
      });
      if (auditError) throw auditError;
    }

    return NextResponse.json({
      ok: true,
      displayName: staff.display_name,
      username: staff.username,
      action,
      ...(temporaryPin ? { temporaryPin } : {})
    });
  } catch (error) {
    console.error("staff_team_access_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not update this staff account. Please try again." }, { status: 500 });
  }
}
