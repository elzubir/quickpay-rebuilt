import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";
import { digestPin, hashPin } from "@/lib/pin-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ctx = await getStaffContext(request);
  if ("error" in ctx) return ctx.error;
  if (ctx.profile.role !== "owner") return NextResponse.json({ error: "Only the owner can add staff." }, { status: 403 });
  try {
    const body = await request.json() as { pin?: unknown; displayName?: unknown };
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    const displayName = typeof body.displayName === "string" ? body.displayName.trim().slice(0, 100) : "";
    if (!displayName) return NextResponse.json({ error: "Enter the staff member's name." }, { status: 400 });
    if (!/^\d{6,10}$/.test(pin)) return NextResponse.json({ error: "Passcodes must contain 6–10 digits." }, { status: 400 });

    const { data: existing, error: readError } = await ctx.db.from("staff_profiles").select("id").eq("pin_digest", digestPin(pin)).maybeSingle();
    if (readError) throw readError;
    if (existing) return NextResponse.json({ error: "That passcode is already in use. Choose a different one." }, { status: 409 });

    const fakeEmail = `pin-${randomUUID()}@accounts.quickpay.invalid`;
    const staffLoginId = `staff-${randomUUID().replace(/-/g, "").slice(0, 8)}`;
    const { data: created, error: createError } = await ctx.db.auth.admin.createUser({
      email: fakeEmail, email_confirm: true, password: randomUUID() + randomUUID(),
      user_metadata: { full_name: displayName, quickpay_pin_account: true }
    });
    if (createError || !created.user) return NextResponse.json({ error: createError?.message || "Could not create staff account." }, { status: 500 });
    const { error: saveError } = await ctx.db.from("staff_profiles").insert({
      id: created.user.id, username: staffLoginId, email: null, display_name: displayName, role: "staff", active: true, business_id: ctx.profile.business_id, pin_hash: hashPin(pin), pin_digest: digestPin(pin)
    });
    if (saveError) {
      await ctx.db.auth.admin.deleteUser(created.user.id);
      throw saveError;
    }
    let publicToken: string | null = null;
    if (ctx.profile.business_id) {
      publicToken = randomBytes(32).toString("hex");
      const { error: qrError } = await ctx.db.from("staff_qr_codes").insert({
        business_id: ctx.profile.business_id, staff_id: created.user.id, public_token: publicToken, active: true
      });
      if (qrError) {
        await ctx.db.from("staff_profiles").delete().eq("id", created.user.id);
        await ctx.db.auth.admin.deleteUser(created.user.id);
        throw qrError;
      }
      const { error: auditError } = await ctx.db.from("business_audit_logs").insert({
        business_id: ctx.profile.business_id, actor_user_id: ctx.profile.id,
        action: "staff.created", target_type: "staff", target_id: created.user.id,
        details: { username: staffLoginId, source: "staff_owner_console" }
      });
      if (auditError) {
        const qrRollback = await ctx.db.from("staff_qr_codes").delete().eq("staff_id", created.user.id).eq("business_id", ctx.profile.business_id);
        const profileRollback = await ctx.db.from("staff_profiles").delete().eq("id", created.user.id);
        const userRollback = await ctx.db.auth.admin.deleteUser(created.user.id);
        if (qrRollback.error || profileRollback.error || userRollback.error) {
          console.error("staff_invite_audit_rollback_error", qrRollback.error?.message || profileRollback.error?.message || userRollback.error?.message);
        }
        throw auditError;
      }
    }
    return NextResponse.json({
      ok: true, username: staffLoginId, displayName, publicToken,
      message: `${displayName} can now sign in using the Staff ID and passcode below.`
    });
  } catch (error) {
    console.error("staff_pin_account_create_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not create the account. Ensure the PIN-login migration has been applied." }, { status: 500 });
  }
}
