import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";
import { hashPin, verifyPin } from "@/lib/pin-auth";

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
    const { data: others, error: readError } = await ctx.db.from("staff_profiles").select("id,pin_hash").not("pin_hash", "is", null).neq("id", ctx.profile.id).limit(500);
    if (readError) throw readError;
    if ((others || []).some(p => verifyPin(newPin, p.pin_hash))) return NextResponse.json({ error: "That passcode is already in use. Choose another." }, { status: 409 });
    const { error } = await ctx.db.from("staff_profiles").update({ pin_hash: hashPin(newPin) }).eq("id", ctx.profile.id);
    if (error) throw error;
    return NextResponse.json({ ok: true, message: "Your passcode has been changed." });
  } catch (error) {
    console.error("staff_pin_change_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to change passcode. Please try again." }, { status: 500 });
  }
}
