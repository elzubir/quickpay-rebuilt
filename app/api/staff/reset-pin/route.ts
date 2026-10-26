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
    if (!staffId || staffId === ctx.profile.id) {
      return NextResponse.json({ error: "Choose a staff account to reset." }, { status: 400 });
    }

    const { data: staff, error: staffError } = await ctx.db
      .from("staff_profiles").select("id,display_name,role,active").eq("id", staffId).maybeSingle();
    if (staffError) throw staffError;
    if (!staff || staff.role !== "staff") {
      return NextResponse.json({ error: "Staff account not found." }, { status: 404 });
    }

    // Generate a new 8-digit PIN. Only the salted hash and HMAC digest are stored.
    let pin = "";
    let digest = "";
    for (let attempt = 0; attempt < 10; attempt++) {
      pin = String(randomInt(10_000_000, 100_000_000));
      digest = digestPin(pin);
      const { data: collision, error } = await ctx.db.from("staff_profiles")
        .select("id").eq("pin_digest", digest).maybeSingle();
      if (error) throw error;
      if (!collision) break;
      pin = "";
    }
    if (!pin) return NextResponse.json({ error: "Could not generate a unique passcode. Please try again." }, { status: 503 });

    const { error: updateError } = await ctx.db.from("staff_profiles")
      .update({ pin_hash: hashPin(pin), pin_digest: digest }).eq("id", staffId);
    if (updateError) throw updateError;

    return NextResponse.json({
      ok: true,
      displayName: staff.display_name,
      pin,
      message: "Passcode reset. Copy it now and give it directly to the staff member; it will not be shown again."
    });
  } catch (error) {
    console.error("staff_pin_reset_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to reset this staff passcode. Please try again." }, { status: 500 });
  }
}
