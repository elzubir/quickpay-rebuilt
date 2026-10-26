import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createPinSession, digestIp, digestPin, hashPin, verifyPin } from "@/lib/pin-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { pin?: unknown };
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    if (!/^\d{6,10}$/.test(pin)) return NextResponse.json({ error: "Enter your 6–10 digit passcode." }, { status: 400 });

    const db = supabaseAdmin();
    const forwarded = request.headers.get("x-real-ip")?.trim() || request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "unknown";
    const ipHash = digestIp(forwarded);
    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count } = await db.from("staff_pin_login_attempts").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("attempted_at", since);
    if ((count || 0) >= 10) return NextResponse.json({ error: "Too many attempts. Please wait 15 minutes and try again." }, { status: 429 });
    await db.from("staff_pin_login_attempts").insert({ ip_hash: ipHash });

    const ownerEmail = (process.env.QUICKPAY_OWNER_EMAIL || "elzubirkuk@gmail.com").trim().toLowerCase();
    const bootstrapPin = process.env.QUICKPAY_OWNER_PIN?.trim();
    const { data: ownerProfileRow } = await db.from("staff_profiles").select("id,email,display_name,role,active,pin_hash,pin_digest").eq("email", ownerEmail).maybeSingle();
    let ownerProfile: { id: string; email: string | null; display_name: string; role: string; active: boolean; pin_hash?: string | null; pin_digest?: string | null } | null = ownerProfileRow;

    if (ownerProfile?.pin_hash && ownerProfile.active && verifyPin(pin, ownerProfile.pin_hash)) {
      return NextResponse.json({ token: createPinSession(ownerProfile.id) });
    }

    if ((!ownerProfile || !ownerProfile.pin_hash) && bootstrapPin && pin === bootstrapPin) {
      if (!ownerProfile) {
        const { data: users, error: usersError } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
        if (usersError) throw usersError;
        const owner = users.users.find(u => u.email?.toLowerCase() === ownerEmail);
        if (!owner) return NextResponse.json({ error: "Owner account is not provisioned. Check QUICKPAY_OWNER_EMAIL and Supabase Auth users." }, { status: 503 });
        const { data: created, error } = await db.from("staff_profiles").upsert({ id: owner.id, email: ownerEmail, username: "quickpay-owner", display_name: "QuickPay Owner", role: "owner", active: true, pin_hash: hashPin(pin), pin_digest: digestPin(pin) }, { onConflict: "id" }).select("id,email,display_name,role,active").single();
        if (error) throw error;
        ownerProfile = created;
      } else {
        const { data: refreshed, error } = await db.from("staff_profiles").update({ role: "owner", active: true, pin_hash: hashPin(pin), pin_digest: digestPin(pin) }).eq("id", ownerProfile.id).select("id,email,display_name,role,active").single();
        if (error) throw error;
        ownerProfile = refreshed;
      }
      if (!ownerProfile) return NextResponse.json({ error: "Owner profile could not be created." }, { status: 503 });
      return NextResponse.json({ token: createPinSession(ownerProfile.id) });
    }

    const { data: profiles, error } = await db.from("staff_profiles").select("id,pin_hash").eq("active", true).eq("role", "staff").eq("pin_digest", digestPin(pin)).limit(2);
    if (error) throw error;
    const match = (profiles || []).find(p => verifyPin(pin, p.pin_hash));
    if (!match) return NextResponse.json({ error: "Incorrect passcode or inactive account." }, { status: 401 });
    return NextResponse.json({ token: createPinSession(match.id) });
  } catch (error) {
    console.error("staff_pin_login_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Sign-in is temporarily unavailable. Check the staff portal database setup." }, { status: 503 });
  }
}
