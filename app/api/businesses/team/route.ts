import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getBusinessContext } from "@/lib/business-auth";
import { digestPin, hashPin } from "@/lib/pin-auth";

export const runtime = "nodejs";
function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  const { data: staff, error } = await context.db.from("staff_profiles")
    .select("id,username,display_name,email,phone,job_title,active,created_at")
    .eq("business_id", context.business.id).eq("role", "staff").order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Unable to load this business's staff." }, { status: 500 });
  const staffIds = (staff || []).map(person => person.id);
  const { data: qrRows, error: qrError } = staffIds.length
    ? await context.db.from("staff_qr_codes").select("staff_id,public_token,active,created_at").eq("business_id", context.business.id).in("staff_id", staffIds)
    : { data: [], error: null };
  if (qrError) return NextResponse.json({ error: "Unable to load staff QR codes." }, { status: 500 });
  const qrByStaff = new Map((qrRows || []).map(qr => [qr.staff_id, qr]));
  return NextResponse.json({ staff: (staff || []).map(person => ({ ...person, qr: qrByStaff.get(person.id) || null })) });
}

export async function POST(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!["owner", "admin"].includes(context.membership.role)) return NextResponse.json({ error: "Only a business owner or administrator can add staff." }, { status: 403 });
  try {
    const body = await request.json() as { displayName?: unknown; pin?: unknown; email?: unknown; phone?: unknown; jobTitle?: unknown };
    const displayName = clean(body.displayName, 100);
    const email = clean(body.email, 254).toLowerCase();
    const phone = clean(body.phone, 40);
    const jobTitle = clean(body.jobTitle, 80);
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    if (displayName.length < 2) return NextResponse.json({ error: "Enter the staff member's full name." }, { status: 400 });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid staff email address or leave it blank." }, { status: 400 });
    if (!/^\d{6,10}$/.test(pin)) return NextResponse.json({ error: "Staff passcodes must contain 6–10 digits." }, { status: 400 });
    if (email) {
      const { data, error } = await context.db.from("staff_profiles").select("id").ilike("email", email).maybeSingle();
      if (error) throw error;
      if (data) return NextResponse.json({ error: "That staff email address is already in use." }, { status: 409 });
    }
    const pinDigest = digestPin(pin);
    const { data: existing, error: existingError } = await context.db.from("staff_profiles").select("id").eq("pin_digest", pinDigest).maybeSingle();
    if (existingError) throw existingError;
    if (existing) return NextResponse.json({ error: "That passcode is already in use. Choose another one." }, { status: 409 });

    const authEmail = `pin-${randomUUID()}@accounts.quickpay.invalid`;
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
      role: "staff", active: true, business_id: context.business.id, pin_hash: hashPin(pin), pin_digest: pinDigest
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
      staff: { id: staffId, username: staffLoginId, display_name: displayName, email: email || null, phone: phone || null, job_title: jobTitle || null, active: true, qr: { public_token: publicToken, active: true } }
    }, { status: 201 });
  } catch (error) {
    console.error("business_staff_create_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not create this staff account. Check the business database setup and try again." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!["owner", "admin"].includes(context.membership.role)) return NextResponse.json({ error: "Only a business owner or administrator can update staff." }, { status: 403 });
  try {
    const body = await request.json() as { staffId?: unknown; active?: unknown };
    if (typeof body.staffId !== "string" || typeof body.active !== "boolean") return NextResponse.json({ error: "Invalid staff update." }, { status: 400 });
    const { data: member, error: lookupError } = await context.db.from("staff_profiles").select("id")
      .eq("id", body.staffId).eq("business_id", context.business.id).eq("role", "staff").maybeSingle();
    if (lookupError || !member) return NextResponse.json({ error: "Staff member not found in this business." }, { status: 404 });
    const { error: updateError } = await context.db.from("staff_profiles")
      .update({ active: body.active, updated_at: new Date().toISOString() }).eq("id", body.staffId).eq("business_id", context.business.id);
    if (updateError) throw updateError;
    const { error: qrUpdateError } = await context.db.from("staff_qr_codes")
      .update({ active: body.active, updated_at: new Date().toISOString() }).eq("staff_id", body.staffId).eq("business_id", context.business.id);
    if (qrUpdateError) throw qrUpdateError;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not update this staff member." }, { status: 500 });
  }
}
