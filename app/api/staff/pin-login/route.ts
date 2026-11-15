import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { digestIp, digestPin, hashPin, verifyPin } from "@/lib/pin-auth";
import { describeDevice, hashUserAgent, STAFF_ABSOLUTE_REMEMBERED_MS, STAFF_ABSOLUTE_SHORT_MS, STAFF_IDLE_REMEMBERED_MS, STAFF_IDLE_SHORT_MS } from "@/lib/quickpay-devices";
import { STAFF_SESSION_COOKIE, hashStaffSessionToken } from "@/lib/staff-auth";

export const runtime = "nodejs";

type LoginProfile = {
  id: string; username: string; email: string | null; display_name: string;
  role: string; business_id: string | null; pin_updated_at: string | null;
};

async function issueStaffSession(request: Request, profile: LoginProfile, rememberDevice: boolean) {
  const db = supabaseAdmin();
  const secret = randomBytes(48).toString("base64url");
  const ua = request.headers.get("user-agent") || "";
  const now = Date.now();
  const idleMs = rememberDevice ? STAFF_IDLE_REMEMBERED_MS : STAFF_IDLE_SHORT_MS;
  const absoluteMs = rememberDevice ? STAFF_ABSOLUTE_REMEMBERED_MS : STAFF_ABSOLUTE_SHORT_MS;
  const { error } = await db.from("quickpay_staff_sessions").insert({
    staff_profile_id: profile.id,
    business_id: profile.business_id,
    token_hash: hashStaffSessionToken(secret),
    device_label: describeDevice(ua),
    user_agent_hash: hashUserAgent(ua),
    remember_device: rememberDevice,
    pin_updated_at: profile.pin_updated_at,
    idle_expires_at: new Date(now + idleMs).toISOString(),
    absolute_expires_at: new Date(now + absoluteMs).toISOString()
  });
  if (error) throw error;

  const response = NextResponse.json({
    ok: true,
    profile: { username: profile.username, displayName: profile.display_name, role: profile.role },
    rememberDevice,
    expiresAt: new Date(now + absoluteMs).toISOString()
  });
  response.cookies.set({
    name: STAFF_SESSION_COOKIE,
    value: secret,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(rememberDevice ? { maxAge: Math.floor(absoluteMs / 1000) } : {})
  });
  return response;
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { identifier?: unknown; pin?: unknown; rememberDevice?: unknown };
    const identifier = typeof body.identifier === "string" ? body.identifier.trim().toLowerCase() : "";
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    if (identifier.length < 3 || identifier.length > 254 || /\s/.test(identifier)) {
      return NextResponse.json({ error: "Enter your Staff ID or work email." }, { status: 400 });
    }
    if (!/^\d{6,10}$/.test(pin)) return NextResponse.json({ error: "Enter your 6–10 digit passcode." }, { status: 400 });

    const db = supabaseAdmin();
    const forwarded = request.headers.get("x-real-ip")?.trim() || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const attempt = await db.rpc("quickpay_record_staff_pin_attempt", {
      p_ip_hash: digestIp(forwarded),
      p_identifier_hash: digestIp("staff-identifier:" + identifier)
    });
    if (attempt.error) {
      console.error("staff_pin_rate_limit_error", attempt.error.message);
      return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please try again shortly." }, { status: 503 });
    }
    const attemptRow = Array.isArray(attempt.data) ? attempt.data[0] : attempt.data;
    if (!attemptRow || attemptRow.allowed !== true) {
      return NextResponse.json({ error: "Too many attempts. Please wait 15 minutes and try again." }, { status: 429 });
    }

    const ownerEmail = process.env.QUICKPAY_OWNER_EMAIL?.trim().toLowerCase();
    const bootstrapPin = process.env.QUICKPAY_OWNER_PIN?.trim();
    let matched: LoginProfile | null = null;

    if (ownerEmail) {
      const { data: owner, error } = await db.from("staff_profiles")
        .select("id,username,email,display_name,role,business_id,pin_updated_at,active,pin_hash")
        .eq("email", ownerEmail).maybeSingle();
      if (error) throw error;

      const ownerIdentifierMatches = identifier === ownerEmail ||
        identifier === "quickpay-owner" ||
        Boolean(owner?.username && identifier === owner.username.toLowerCase());

      if (ownerIdentifierMatches && owner?.active && owner.pin_hash && verifyPin(pin, owner.pin_hash)) {
        matched = owner as LoginProfile;
      } else if (ownerIdentifierMatches && owner && (!owner.pin_hash || !owner.active) && bootstrapPin && pin === bootstrapPin) {
        const refreshedAt = new Date().toISOString();
        const { data: refreshed, error: updateError } = await db.from("staff_profiles")
          .update({ role: "owner", active: true, pin_hash: hashPin(pin), pin_digest: digestPin(pin), pin_updated_at: refreshedAt })
          .eq("id", owner.id)
          .select("id,username,email,display_name,role,business_id,pin_updated_at").single();
        if (updateError) throw updateError;
        matched = refreshed as LoginProfile;
      } else if (ownerIdentifierMatches && !owner && bootstrapPin && pin === bootstrapPin) {
        const { data: users, error: usersError } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
        if (usersError) throw usersError;
        const ownerUser = users.users.find(u => u.email?.toLowerCase() === ownerEmail);
        if (!ownerUser) {
          return NextResponse.json({ error: "Owner account is not provisioned. Check the configured owner email and Supabase Auth users." }, { status: 503 });
        }
        const createdAt = new Date().toISOString();
        const { data: created, error: createError } = await db.from("staff_profiles").upsert({
          id: ownerUser.id, email: ownerEmail, username: "quickpay-owner",
          display_name: "QuickPay Owner", role: "owner", active: true,
          pin_hash: hashPin(pin), pin_digest: digestPin(pin), pin_updated_at: createdAt
        }, { onConflict: "id" }).select("id,username,email,display_name,role,business_id,pin_updated_at").single();
        if (createError) throw createError;
        matched = created as LoginProfile;
      }
    }

    if (!matched) {
      let query = db.from("staff_profiles")
        .select("id,username,email,display_name,role,business_id,pin_hash,pin_updated_at")
        .eq("active", true).in("role", ["staff", "admin"]).eq("username", identifier);
      const { data: byUsername, error: usernameError } = await query.maybeSingle();
      if (usernameError) throw usernameError;
      let profile = byUsername;
      if (!profile && identifier.includes("@")) {
        const { data, error } = await db.from("staff_profiles")
          .select("id,username,email,display_name,role,business_id,pin_hash,pin_updated_at")
          .eq("active", true).in("role", ["staff", "admin"]).eq("email", identifier).maybeSingle();
        if (error) throw error;
        profile = data;
      }
      if (profile && verifyPin(pin, profile.pin_hash)) matched = profile as LoginProfile;
    }

    if (!matched) return NextResponse.json({ error: "Staff ID or passcode is incorrect, or the account is inactive." }, { status: 401 });
    return await issueStaffSession(request, matched, body.rememberDevice === true);
  } catch (error) {
    console.error("staff_pin_login_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please try again shortly." }, { status: 503 });
  }
}
