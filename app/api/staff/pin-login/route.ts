import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createPinSession, digestIp, digestPin, hashPin, verifyPin } from "@/lib/pin-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { identifier?: unknown; pin?: unknown };
    const identifier = typeof body.identifier === "string" ? body.identifier.trim().toLowerCase() : "";
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    if (identifier.length < 3 || identifier.length > 254 || /\s/.test(identifier)) {
      return NextResponse.json({ error: "Enter your Staff ID or account email." }, { status: 400 });
    }
    if (!/^\d{6,10}$/.test(pin)) {
      return NextResponse.json({ error: "Enter your 6–10 digit passcode." }, { status: 400 });
    }

    const db = supabaseAdmin();
    const forwarded = request.headers.get("x-real-ip")?.trim() || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ipHash = digestIp(forwarded);
    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count, error: attemptCountError } = await db.from("staff_pin_login_attempts")
      .select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("attempted_at", since);
    if (attemptCountError) throw attemptCountError;
    if ((count || 0) >= 10) {
      return NextResponse.json({ error: "Too many attempts. Please wait 15 minutes and try again." }, { status: 429 });
    }
    const { error: attemptInsertError } = await db.from("staff_pin_login_attempts").insert({ ip_hash: ipHash });
    if (attemptInsertError) throw attemptInsertError;

    const ownerEmail = process.env.QUICKPAY_OWNER_EMAIL?.trim().toLowerCase();
    if (!ownerEmail) return NextResponse.json({ error: "Owner sign-in is not configured. Set QUICKPAY_OWNER_EMAIL in the server environment." }, { status: 503 });
    const bootstrapPin = process.env.QUICKPAY_OWNER_PIN?.trim();
    const { data: ownerProfileRow } = await db.from("staff_profiles")
      .select("id,email,username,display_name,role,active,pin_hash,pin_updated_at")
      .eq("email", ownerEmail).maybeSingle();
    let ownerProfile = ownerProfileRow;

    if (ownerProfile && (identifier === ownerEmail || identifier === ownerProfile.username)) {
      if (ownerProfile.pin_hash && ownerProfile.active && verifyPin(pin, ownerProfile.pin_hash)) {
        return NextResponse.json({ token: createPinSession(ownerProfile.id, ownerProfile.pin_updated_at ?? null) });
      }
      if ((!ownerProfile.pin_hash || !ownerProfile.active) && bootstrapPin && pin === bootstrapPin) {
        const { data: refreshed, error } = await db.from("staff_profiles")
          .update({ role: "owner", active: true, pin_hash: hashPin(pin), pin_digest: digestPin(pin), pin_updated_at: new Date().toISOString() })
          .eq("id", ownerProfile.id)
          .select("id,email,username,display_name,role,active,pin_updated_at").single();
        if (error) throw error;
        if (!refreshed) return NextResponse.json({ error: "Owner account could not be refreshed." }, { status: 503 });
        return NextResponse.json({ token: createPinSession(refreshed.id, refreshed.pin_updated_at ?? null) });
      }
    }

    if (ownerEmail && !ownerProfile && (identifier === ownerEmail || identifier === "quickpay-owner") && bootstrapPin && pin === bootstrapPin) {
      const { data: users, error: usersError } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (usersError) throw usersError;
      const owner = users.users.find(u => u.email?.toLowerCase() === ownerEmail);
      if (!owner) {
        return NextResponse.json({ error: "Owner account is not provisioned. Check the configured owner email and Supabase Auth users." }, { status: 503 });
      }
      const { data: created, error } = await db.from("staff_profiles").upsert({
        id: owner.id, email: ownerEmail, username: "quickpay-owner", display_name: "QuickPay Owner",
        role: "owner", active: true, pin_hash: hashPin(pin), pin_digest: digestPin(pin), pin_updated_at: new Date().toISOString()
      }, { onConflict: "id" }).select("id,email,username,display_name,role,active,pin_updated_at").single();
      if (error) throw error;
      return NextResponse.json({ token: createPinSession(created.id, created.pin_updated_at ?? null) });
    }

    let profileQuery = db.from("staff_profiles")
      .select("id,username,email,pin_hash,pin_updated_at")
      .eq("active", true)
      .in("role", ["staff", "admin"])
      .eq("username", identifier);
    let { data: profile, error } = await profileQuery.maybeSingle();
    if (error) throw error;
    if (!profile && identifier.includes("@")) {
      const emailResult = await db.from("staff_profiles")
        .select("id,username,email,pin_hash")
        .eq("active", true)
        .in("role", ["staff", "admin"])
        .eq("email", identifier).maybeSingle();
      if (emailResult.error) throw emailResult.error;
      profile = emailResult.data;
    }
    if (!profile || !verifyPin(pin, profile.pin_hash)) {
      return NextResponse.json({ error: "Staff ID or passcode is incorrect, or this account is inactive." }, { status: 401 });
    }
    return NextResponse.json({ token: createPinSession(profile.id, profile.pin_updated_at ?? null) });
  } catch (error) {
    console.error("staff_pin_login_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please try again shortly." }, { status: 503 });
  }
}
