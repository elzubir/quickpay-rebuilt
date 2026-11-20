import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { digestPin, hashPin } from "@/lib/pin-auth";

export const runtime = "nodejs";
function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

async function generateUniquePin(context: Extract<Awaited<ReturnType<typeof getBusinessContext>>, { ok: true }>) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const pin = String(randomInt(10_000_000, 100_000_000));
    const digest = digestPin(pin);
    const { data, error } = await context.db.from("staff_profiles").select("id").eq("pin_digest", digest).maybeSingle();
    if (error) throw error;
    if (!data) return { pin, digest };
  }
  throw new Error("Could not generate a unique passcode.");
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.view")) return NextResponse.json({ error: "You do not have permission to view the staff directory." }, { status: 403 });
  if (context.membership.role === "collector") {
    const [selfResult, selfQrResult] = await Promise.all([
      context.db.from("staff_profiles").select("id,username,display_name,email,phone,job_title,active,created_at,business_location_id,removed_at")
        .eq("business_id", context.business.id).eq("id", context.user.id).maybeSingle(),
      context.db.from("staff_qr_codes").select("staff_id,public_token,active,created_at")
        .eq("business_id", context.business.id).eq("staff_id", context.user.id).maybeSingle()
    ]);
    if (selfResult.error || selfQrResult.error) return NextResponse.json({ error: "Unable to load your staff profile." }, { status: 500 });
    return NextResponse.json({ staff: selfResult.data ? [{ ...selfResult.data, location_name: null, qr: selfQrResult.data || null }] : [] });
  }
  const [staffResult, qrResult, locationResult] = await Promise.all([
    context.db.from("staff_profiles")
      .select("id,username,display_name,email,phone,job_title,active,created_at,business_location_id,removed_at")
      .eq("business_id", context.business.id).eq("role", "staff").order("created_at", { ascending: false }),
    context.db.from("staff_qr_codes").select("staff_id,public_token,active,created_at").eq("business_id", context.business.id),
    context.db.from("business_locations").select("id,name,active").eq("business_id", context.business.id)
  ]);
  if (staffResult.error || qrResult.error || locationResult.error) {
    return NextResponse.json({ error: "Unable to load this business's staff directory." }, { status: 500 });
  }
  const qrByStaff = new Map((qrResult.data || []).map(qr => [qr.staff_id, qr]));
  const locationById = new Map((locationResult.data || []).map(location => [location.id, location]));
  return NextResponse.json({
    staff: (staffResult.data || []).map(person => ({
      ...person,
      location_name: person.business_location_id ? locationById.get(person.business_location_id)?.name || null : null,
      qr: qrByStaff.get(person.id) || null
    }))
  });
}

export async function POST() {
  return NextResponse.json({ error: "Staff ID and PIN creation has been retired. Send an email invitation instead." }, { status: 410 });
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.manage")) return NextResponse.json({ error: "You do not have permission to update staff." }, { status: 403 });
  try {
    const body = await request.json() as {
      staffId?: unknown; active?: unknown; displayName?: unknown; email?: unknown; phone?: unknown;
      jobTitle?: unknown; locationId?: unknown; resetPin?: unknown; remove?: unknown; restore?: unknown
    };
    const staffId = typeof body.staffId === "string" ? body.staffId.trim() : "";
    if (!staffId) return NextResponse.json({ error: "Choose a staff member." }, { status: 400 });
    if (body.resetPin === true) return NextResponse.json({ error: "PIN resets have been retired. Staff sign in with their verified QuickPay account." }, { status: 410 });
    if (body.restore === true) {
      const { data: existingMembership, error: membershipLookupError } = await context.db.from("business_members")
        .select("role").eq("business_id", context.business.id).eq("user_id", staffId).maybeSingle();
      if (membershipLookupError) throw membershipLookupError;
      if (existingMembership?.role !== "collector") return NextResponse.json({ error: "This is a legacy PIN-only profile and cannot be restored with the new sign-in. Send a fresh invitation to a new email address." }, { status: 409 });
    }

    const { data: member, error: lookupError } = await context.db.from("staff_profiles")
      .select("id,username,display_name,role,removed_at").eq("id", staffId)
      .eq("business_id", context.business.id).eq("role", "staff").maybeSingle();
    if (lookupError) throw lookupError;
    if (!member) return NextResponse.json({ error: "Staff member not found in this business." }, { status: 404 });

    if (body.remove !== undefined && typeof body.remove !== "boolean") {
      return NextResponse.json({ error: "Invalid staff removal request." }, { status: 400 });
    }
    if (body.restore !== undefined && typeof body.restore !== "boolean") {
      return NextResponse.json({ error: "Invalid staff restoration request." }, { status: 400 });
    }
    if (body.remove === true && body.restore === true) {
      return NextResponse.json({ error: "Choose either remove or restore, not both." }, { status: 400 });
    }
    if ((body.remove === true || body.restore === true) &&
        (body.active !== undefined || body.displayName !== undefined || body.email !== undefined ||
         body.phone !== undefined || body.jobTitle !== undefined || body.locationId !== undefined || body.resetPin !== undefined)) {
      return NextResponse.json({ error: "Removal or restoration must be completed as a separate action." }, { status: 400 });
    }
    if (member.removed_at && body.restore !== true) {
      return NextResponse.json({ error: "This staff member has been removed. Restore their access before making other changes." }, { status: 409 });
    }

    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    let hasChanges = false;
    if (body.remove === true) {
      if (member.removed_at) return NextResponse.json({ error: "This staff member has already been removed." }, { status: 409 });
      update.active = false;
      update.removed_at = new Date().toISOString();
      update.removed_by = context.user.id;
      update.pin_hash = null;
      update.pin_digest = null;
      update.pin_updated_at = new Date().toISOString();
      hasChanges = true;
    }
    let temporaryPin: string | null = null;
    if (body.restore === true) {
      if (!member.removed_at) return NextResponse.json({ error: "This staff member is not removed." }, { status: 409 });
      update.active = true;
      update.removed_at = null;
      update.removed_by = null;
      update.pin_hash = null;
      update.pin_digest = null;
      update.pin_updated_at = new Date().toISOString();
      hasChanges = true;
    }
    if (body.active !== undefined) {
      if (typeof body.active !== "boolean") return NextResponse.json({ error: "Invalid staff access status." }, { status: 400 });
      update.active = body.active;
      update.pin_updated_at = new Date().toISOString();
      hasChanges = true;
    }
    if (body.displayName !== undefined) {
      const value = clean(body.displayName, 100);
      if (value.length < 2) return NextResponse.json({ error: "Staff name must contain at least 2 characters." }, { status: 400 });
      update.display_name = value;
      hasChanges = true;
    }
    if (body.email !== undefined) {
      const value = clean(body.email, 254).toLowerCase();
      if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return NextResponse.json({ error: "Enter a valid staff email address." }, { status: 400 });
      if (value) {
        const { data: duplicate, error } = await context.db.from("staff_profiles").select("id")
          .ilike("email", value).eq("business_id", context.business.id).neq("id", staffId).maybeSingle();
        if (error) throw error;
        if (duplicate) return NextResponse.json({ error: "That email address is already used by another staff member." }, { status: 409 });
      }
      update.email = value || null;
      hasChanges = true;
    }
    if (body.phone !== undefined) { update.phone = clean(body.phone, 40) || null; hasChanges = true; }
    if (body.jobTitle !== undefined) { update.job_title = clean(body.jobTitle, 80) || null; hasChanges = true; }
    if (body.locationId !== undefined) {
      const locationId = typeof body.locationId === "string" ? body.locationId.trim() : "";
      if (locationId) {
        const { data: location, error } = await context.db.from("business_locations").select("id")
          .eq("id", locationId).eq("business_id", context.business.id).eq("active", true).maybeSingle();
        if (error) throw error;
        if (!location) return NextResponse.json({ error: "Choose an active location in this business." }, { status: 400 });
      }
      update.business_location_id = locationId || null;
      hasChanges = true;
    }

    if (body.resetPin !== undefined && typeof body.resetPin !== "boolean") {
      return NextResponse.json({ error: "Invalid passcode reset request." }, { status: 400 });
    }
    if (body.resetPin === true) {
      if (member.removed_at) return NextResponse.json({ error: "Restore this staff member before resetting their passcode." }, { status: 409 });
      const generated = await generateUniquePin(context);
      temporaryPin = generated.pin;
      update.pin_hash = hashPin(generated.pin);
      update.pin_digest = generated.digest;
      update.pin_updated_at = new Date().toISOString();
      hasChanges = true;
    }
    if (!hasChanges) return NextResponse.json({ error: "There are no staff changes to save." }, { status: 400 });

    const action = body.remove === true ? "staff.removed" :
      body.restore === true ? "staff.restored" :
      body.resetPin === true ? "staff.passcode_reset" : "staff.updated";

    const shouldDeactivate = body.remove === true || body.active === false;
    const shouldActivate = body.restore === true || body.active === true;
    if (shouldDeactivate) {
      const { error: membershipError } = await context.db.from("business_members")
        .update({ active: false, updated_at: new Date().toISOString() })
        .eq("business_id", context.business.id).eq("user_id", staffId);
      if (membershipError) throw membershipError;
      const { error: sessionError } = await context.db.from("quickpay_business_sessions")
        .update({ revoked_at: new Date().toISOString(), revoked_reason: "business_access_removed" })
        .eq("business_id", context.business.id).eq("user_id", staffId).is("revoked_at", null);
      if (sessionError) throw sessionError;
    }

    const { data: updatedStaff, error: updateError } = await context.db.rpc("quickpay_update_business_staff", {
      p_business_id: context.business.id,
      p_staff_id: staffId,
      p_actor_user_id: context.user.id,
      p_patch: update,
      p_action: action
    });
    if (updateError || !updatedStaff) throw updateError || new Error("Staff update returned no result.");

    if (shouldActivate) {
      const { error: membershipError } = await context.db.from("business_members")
        .update({ active: true, updated_at: new Date().toISOString() })
        .eq("business_id", context.business.id).eq("user_id", staffId);
      if (membershipError) throw membershipError;
    }

    return NextResponse.json({
      ok: true,
      displayName: updatedStaff.display_name || member.display_name,
      username: updatedStaff.username || member.username,
      ...(temporaryPin ? { temporaryPin } : {})
    });
  } catch (error) {
    console.error("business_staff_update_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not update this staff member. Please try again." }, { status: 500 });
  }
}
