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

export async function POST(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.manage")) return NextResponse.json({ error: "You do not have permission to add staff." }, { status: 403 });
  try {
    const body = await request.json() as { displayName?: unknown; pin?: unknown; email?: unknown; phone?: unknown; jobTitle?: unknown; locationId?: unknown };
    const displayName = clean(body.displayName, 100);
    const email = clean(body.email, 254).toLowerCase();
    const phone = clean(body.phone, 40);
    const jobTitle = clean(body.jobTitle, 80);
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    const locationId = typeof body.locationId === "string" ? body.locationId.trim() : "";
    if (displayName.length < 2) return NextResponse.json({ error: "Enter the staff member's full name." }, { status: 400 });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid staff email address or leave it blank." }, { status: 400 });
    if (!/^\d{6,10}$/.test(pin)) return NextResponse.json({ error: "Staff passcodes must contain 6–10 digits." }, { status: 400 });
    if (email) {
      const { data, error } = await context.db.from("staff_profiles").select("id").ilike("email", email).maybeSingle();
      if (error) throw error;
      if (data) return NextResponse.json({ error: "That staff email address is already in use." }, { status: 409 });
    }
    if (locationId) {
      const { data, error } = await context.db.from("business_locations").select("id").eq("id", locationId).eq("business_id", context.business.id).eq("active", true).maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: "Choose an active location in this business." }, { status: 400 });
    }
    const pinDigest = digestPin(pin);
    const { data: existing, error: existingError } = await context.db.from("staff_profiles").select("id").eq("pin_digest", pinDigest).maybeSingle();
    if (existingError) throw existingError;
    if (existing) return NextResponse.json({ error: "That passcode is already in use. Choose another one." }, { status: 409 });

    const authEmail = `pin-${randomBytes(16).toString("hex")}@accounts.quickpay.invalid`;
    const staffLoginId = `staff-${randomUUID().replace(/-/g, "").slice(0, 10)}`;
    const { data: created, error: createError } = await context.db.auth.admin.createUser({
      email: authEmail, email_confirm: true, password: randomUUID() + randomUUID(),
      user_metadata: { full_name: displayName, quickpay_business_staff: true, job_title: jobTitle }
    });
    if (createError || !created.user) throw createError || new Error("Staff login could not be created.");
    const staffId = created.user.id;
    const { error: profileError } = await context.db.from("staff_profiles").insert({
      id: staffId, username: staffLoginId, email: email || null,
      display_name: displayName, phone: phone || null, job_title: jobTitle || null,
      role: "staff", active: true, business_id: context.business.id,
      business_location_id: locationId || null, pin_hash: hashPin(pin), pin_digest: pinDigest
    });
    if (profileError) {
      await context.db.auth.admin.deleteUser(staffId);
      throw profileError;
    }
    const publicToken = randomBytes(32).toString("hex");
    const { error: qrError } = await context.db.from("staff_qr_codes").insert({
      business_id: context.business.id, staff_id: staffId, public_token: publicToken, active: true
    });
    if (qrError) {
      await context.db.from("staff_profiles").delete().eq("id", staffId);
      await context.db.auth.admin.deleteUser(staffId);
      throw qrError;
    }
    return NextResponse.json({
      staff: { id: staffId, username: staffLoginId, display_name: displayName, email: email || null, phone: phone || null, job_title: jobTitle || null, business_location_id: locationId || null, active: true, qr: { public_token: publicToken, active: true } }
    }, { status: 201 });
  } catch (error) {
    console.error("business_staff_create_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not create this staff account. Check the business database setup and try again." }, { status: 500 });
  }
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
      const generated = await generateUniquePin(context);
      temporaryPin = generated.pin;
      update.active = true;
      update.removed_at = null;
      update.removed_by = null;
      update.pin_hash = hashPin(generated.pin);
      update.pin_digest = generated.digest;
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

    const { error: updateError } = await context.db.from("staff_profiles").update(update)
      .eq("id", staffId).eq("business_id", context.business.id);
    if (updateError) throw updateError;

    const mustRevokeSessions = typeof body.active === "boolean" || body.remove === true || body.restore === true || body.resetPin === true;
    if (mustRevokeSessions) {
      const { error: sessionRevokeError } = await context.db.from("quickpay_staff_sessions")
        .update({ revoked_at: new Date().toISOString(), revoked_reason: body.remove === true ? "staff_removed" : body.restore === true ? "staff_restored" : body.resetPin === true ? "passcode_reset" : "staff_access_changed" })
        .eq("staff_profile_id", staffId).is("revoked_at", null);
      if (sessionRevokeError) throw sessionRevokeError;
    }

    if (typeof body.active === "boolean" || body.remove === true || body.restore === true) {
      const qrActive = body.remove === true ? false : body.restore === true ? true : body.active as boolean;
      const { error: qrUpdateError } = await context.db.from("staff_qr_codes")
        .update({ active: qrActive, updated_at: new Date().toISOString() })
        .eq("staff_id", staffId).eq("business_id", context.business.id);
      if (qrUpdateError) throw qrUpdateError;
    }
    const action = body.remove === true ? "staff.removed" :
      body.restore === true ? "staff.restored" :
      body.resetPin === true ? "staff.passcode_reset" : "staff.updated";
    const { error: auditError } = await context.db.from("business_audit_logs").insert({
      business_id: context.business.id,
      actor_user_id: context.user.id,
      action,
      target_type: "staff",
      target_id: staffId,
      details: { fields: Object.keys(body).filter(key => key !== "staffId" && key !== "resetPin"), passcodeReset: body.resetPin === true }
    });
    if (auditError) throw auditError;

    return NextResponse.json({
      ok: true,
      displayName: member.display_name,
      username: member.username,
      ...(temporaryPin ? { temporaryPin } : {})
    });
  } catch (error) {
    console.error("business_staff_update_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not update this staff member. Please try again." }, { status: 500 });
  }
}
