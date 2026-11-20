import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";
import { digestPin, hashPin, verifyPin } from "@/lib/pin-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ctx = await getStaffContext(request);
  if ("error" in ctx) return ctx.error;
  try {
    const body = await request.json() as { currentPin?: unknown; newPin?: unknown };
    const currentPin = typeof body.currentPin === "string" ? body.currentPin.trim() : "";
    const newPin = typeof body.newPin === "string" ? body.newPin.trim() : "";
    if (!/^\d{6,10}$/.test(newPin)) return NextResponse.json({ error: "New passcodes must contain 6–10 digits." }, { status: 400 });
    const { data: own, error: ownError } = await ctx.db.from("staff_profiles").select("pin_hash").eq("id", ctx.profile.id).single();
    if (ownError || !verifyPin(currentPin, own?.pin_hash)) return NextResponse.json({ error: "Current passcode is incorrect." }, { status: 401 });
    const { data: existing, error: readError } = await ctx.db.from("staff_profiles").select("id").eq("pin_digest", digestPin(newPin)).neq("id", ctx.profile.id).maybeSingle();
    if (readError) throw readError;
    if (existing) return NextResponse.json({ error: "That passcode is already in use. Choose another." }, { status: 409 });
    // End all sessions before changing the credential. If revocation fails,
    // keep the existing PIN so the change cannot silently leave old sessions live.
    const changedAt = new Date().toISOString();
    const { error: revokeError } = await ctx.db.from("quickpay_staff_sessions")
      .update({ revoked_at: changedAt, revoked_reason: "passcode_changed" })
      .eq("staff_profile_id", ctx.profile.id).is("revoked_at", null);
    if (revokeError) throw revokeError;
    const { data: updated, error } = await ctx.db.from("staff_profiles").update({
      pin_hash: hashPin(newPin), pin_digest: digestPin(newPin), pin_updated_at: changedAt
    }).eq("id", ctx.profile.id).select("id").maybeSingle();
    if (error || !updated) throw error || new Error("Staff account no longer exists.");
    const response = NextResponse.json({ ok: true, message: "Your passcode has been changed. Sign in again to continue." });
    response.cookies.set({ name: "quickpay_staff_session", value: "", httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
    return response;
  } catch (error) {
    console.error("staff_pin_change_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to change passcode. Please try again." }, { status: 500 });
  }
}
