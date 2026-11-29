import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  BUSINESS_ABSOLUTE_REMEMBERED_MS, BUSINESS_ABSOLUTE_SHORT_MS,
  BUSINESS_IDLE_REMEMBERED_MS, BUSINESS_IDLE_SHORT_MS,
  describeDevice, getSessionIdFromJwt, hashUserAgent
} from "@/lib/quickpay-devices";

type AdminDb = ReturnType<typeof supabaseAdmin>;
export type BusinessSession = {
  id: string; auth_session_id: string; user_id: string; device_label: string;
  remember_device: boolean; created_at: string; last_seen_at: string;
  idle_expires_at: string; absolute_expires_at: string; revoked_at: string | null;
};
type PermissionMap = Record<string, boolean>;
type BusinessMembership = {
  id: string; business_id: string; role: string; active: boolean; last_active_at?: string | null; permissions: Record<string, unknown> | null;
  role_id: string | null; permission_overrides: Record<string, unknown> | null;
  role_name: string; role_system_key: string | null; resolved_permissions: PermissionMap;
};
type BusinessUserResult =
  | { ok: true; db: AdminDb; user: User; session: BusinessSession }
  | { ok: false; error: NextResponse };
type BusinessContextResult =
  | { ok: false; error: NextResponse }
  | {
      ok: true; db: AdminDb; user: User; session: BusinessSession;
      membership: BusinessMembership;
      business: {
        id: string; name: string; legal_name: string | null; business_type: string;
        industry: string | null; business_description: string | null; website_url: string | null;
        company_number: string | null; slug: string; status: string; logo_url: string | null;
        brand_primary_color: string; brand_accent_color: string;
        support_email: string | null; support_phone: string | null;
        country_code: string; currency: string;
      };
    };

function expiry(remember: boolean) {
  const now = Date.now();
  return {
    idle: new Date(now + (remember ? BUSINESS_IDLE_REMEMBERED_MS : BUSINESS_IDLE_SHORT_MS)).toISOString(),
    absolute: new Date(now + (remember ? BUSINESS_ABSOLUTE_REMEMBERED_MS : BUSINESS_ABSOLUTE_SHORT_MS)).toISOString()
  };
}

export async function registerBusinessSession(
  db: AdminDb,
  token: string,
  user: User,
  request: Request,
  rememberDevice: boolean,
  updatePreference = false
): Promise<{ session: BusinessSession | null; error: string | null }> {
  const authSessionId = getSessionIdFromJwt(token);
  if (!authSessionId) return { session: null, error: "Your sign-in session could not be identified. Sign in again." };
  const { data: existing, error: readError } = await db.from("quickpay_business_sessions")
    .select("id,auth_session_id,user_id,device_label,remember_device,created_at,last_seen_at,idle_expires_at,absolute_expires_at,revoked_at")
    .eq("auth_session_id", authSessionId).maybeSingle();
  if (readError) return { session: null, error: "The device-session migration must be applied before sign-in can continue." };
  if (existing) {
    if (existing.user_id !== user.id || existing.revoked_at) return { session: null, error: "This device session has been revoked. Sign in again." };
    const now = Date.now();
    if (new Date(existing.absolute_expires_at).getTime() <= now || new Date(existing.idle_expires_at).getTime() <= now) {
      await db.from("quickpay_business_sessions").update({ revoked_at: new Date().toISOString(), revoked_reason: "expired" }).eq("id", existing.id);
      return { session: null, error: "Your remembered session has expired. Sign in again." };
    }
    const ua = request.headers.get("user-agent") || "";
    // The database is the source of truth. Only an explicit, freshly
    // authenticated sign-in may change the remembered-device preference.
    const effectiveRemember = updatePreference ? rememberDevice : existing.remember_device;
    const durations = updatePreference ? expiry(effectiveRemember) : null;
    const absoluteExpiry = durations?.absolute || existing.absolute_expires_at;
    const nextIdle = new Date(Math.min(
      now + (effectiveRemember ? BUSINESS_IDLE_REMEMBERED_MS : BUSINESS_IDLE_SHORT_MS),
      new Date(absoluteExpiry).getTime()
    )).toISOString();
    const update: Record<string, unknown> = {
      last_seen_at: new Date().toISOString(),
      idle_expires_at: nextIdle
    };
    if (updatePreference) {
      update.remember_device = effectiveRemember;
      update.absolute_expires_at = absoluteExpiry;
    }
    if (!existing.device_label || existing.device_label === "Unknown browser") update.device_label = describeDevice(ua);
    const { data: refreshed, error: updateError } = await db.from("quickpay_business_sessions").update(update)
      .eq("id", existing.id).is("revoked_at", null)
      .select("id,auth_session_id,user_id,device_label,remember_device,created_at,last_seen_at,idle_expires_at,absolute_expires_at,revoked_at").single();
    if (updateError || !refreshed) return { session: null, error: "Your device session could not be refreshed. Sign in again." };
    return { session: refreshed as BusinessSession, error: null };
  }
  const ua = request.headers.get("user-agent") || "";
  const durations = expiry(rememberDevice);
  const { data: created, error: insertError } = await db.from("quickpay_business_sessions").insert({
    auth_session_id: authSessionId, user_id: user.id, device_label: describeDevice(ua),
    user_agent_hash: hashUserAgent(ua), remember_device: rememberDevice,
    idle_expires_at: durations.idle, absolute_expires_at: durations.absolute
  }).select("id,auth_session_id,user_id,device_label,remember_device,created_at,last_seen_at,idle_expires_at,absolute_expires_at,revoked_at").single();
  if (insertError || !created) return { session: null, error: "Could not register this device. Sign in again." };
  return { session: created as BusinessSession, error: null };
}

async function validateRegisteredBusinessSession(
  db: AdminDb, token: string, user: User, request: Request
): Promise<{ session: BusinessSession | null; error: string | null }> {
  const authSessionId = getSessionIdFromJwt(token);
  if (!authSessionId) return { session: null, error: "Your sign-in session could not be identified. Sign in again." };
  const { data: existing, error: readError } = await db.from("quickpay_business_sessions")
    .select("id,auth_session_id,user_id,device_label,remember_device,created_at,last_seen_at,idle_expires_at,absolute_expires_at,revoked_at")
    .eq("auth_session_id", authSessionId).maybeSingle();
  if (readError) return { session: null, error: "The device-session migration must be applied before continuing." };
  if (!existing || existing.user_id !== user.id) return { session: null, error: "This browser session is not registered. Sign in again." };
  if (existing.revoked_at) return { session: null, error: "This device session has been revoked. Sign in again." };
  const now = Date.now();
  if (new Date(existing.absolute_expires_at).getTime() <= now || new Date(existing.idle_expires_at).getTime() <= now) {
    await db.from("quickpay_business_sessions").update({ revoked_at: new Date().toISOString(), revoked_reason: "expired" })
      .eq("id", existing.id).is("revoked_at", null);
    return { session: null, error: "Your remembered session has expired. Sign in again." };
  }
  const userAgent = request.headers.get("user-agent") || "";
  const idleWindow = existing.remember_device ? BUSINESS_IDLE_REMEMBERED_MS : BUSINESS_IDLE_SHORT_MS;
  const idleExpiry = new Date(Math.min(now + idleWindow, new Date(existing.absolute_expires_at).getTime())).toISOString();
  const update: Record<string, string> = { last_seen_at: new Date().toISOString(), idle_expires_at: idleExpiry };
  if (!existing.device_label || existing.device_label === "Unknown browser") update.device_label = describeDevice(userAgent);
  const { data: refreshed, error: updateError } = await db.from("quickpay_business_sessions").update(update)
    .eq("id", existing.id).eq("user_id", user.id).is("revoked_at", null)
    .select("id,auth_session_id,user_id,device_label,remember_device,created_at,last_seen_at,idle_expires_at,absolute_expires_at,revoked_at")
    .maybeSingle();
  if (updateError || !refreshed) return { session: null, error: "Your device session is no longer active. Sign in again." };
  return { session: refreshed as BusinessSession, error: null };
}

export async function getBusinessUser(request: Request): Promise<BusinessUserResult> {
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  const token = authorization.slice(0, 7).toLowerCase() === "bearer " ? authorization.slice(7).trim() : "";
  if (!token) return { ok: false, error: NextResponse.json({ error: "Sign in to your business account." }, { status: 401 }) };
  try {
    const db = supabaseAdmin();
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return { ok: false, error: NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 }) };
    if (!data.user.email_confirmed_at) return { ok: false, error: NextResponse.json({ error: "Confirm your email address before managing a business." }, { status: 403 }) };
    const registered = await validateRegisteredBusinessSession(db, token, data.user, request);
    if (registered.error || !registered.session) {
      const status = registered.error?.includes("migration") ? 503 : 401;
      return { ok: false, error: NextResponse.json({ error: registered.error || "Device session unavailable." }, { status }) };
    }
    return { ok: true, db, user: data.user, session: registered.session };
  } catch {
    return { ok: false, error: NextResponse.json({ error: "Business services are temporarily unavailable." }, { status: 503 }) };
  }
}

export function hasBusinessPermission(
  context: { membership: { role: string; resolved_permissions?: Record<string, boolean>; permissions?: unknown; permission_overrides?: unknown } },
  permission: string
): boolean {
  if (context.membership.role === "owner") return true;
  const resolved = context.membership.resolved_permissions;
  if (resolved && typeof resolved[permission] === "boolean") return resolved[permission];
  const overrides = context.membership.permission_overrides;
  if (overrides && typeof overrides === "object" && typeof (overrides as Record<string, unknown>)[permission] === "boolean") {
    return (overrides as Record<string, boolean>)[permission];
  }
  const legacy = context.membership.permissions;
  return !!legacy && typeof legacy === "object" && (legacy as Record<string, unknown>)[permission] === true;
}

export async function getBusinessContext(request: Request): Promise<BusinessContextResult> {
  const auth = await getBusinessUser(request);
  if (!auth.ok) return { ok: false, error: auth.error };
  const requestedBusinessId = request.headers.get("x-business-id")?.trim();
  let query = auth.db.from("business_members")
     .select("id,business_id,role,active,last_active_at,permissions,role_id,permission_overrides")
    .eq("user_id", auth.user.id).eq("active", true);
  if (requestedBusinessId) query = query.eq("business_id", requestedBusinessId);
  const { data: memberships, error: membershipError } = await query.limit(2);
  if (membershipError) return { ok: false, error: NextResponse.json({ error: "Could not verify your business access." }, { status: 500 }) };
  if (!memberships?.length) return { ok: false, error: NextResponse.json({ error: "You do not have access to this business." }, { status: 403 }) };
  if (!requestedBusinessId && memberships.length > 1) {
    return { ok: false, error: NextResponse.json({ error: "Choose a business before continuing.", requiresBusinessSelection: true }, { status: 409 }) };
  }

  const membership = memberships[0];
  const lastSeen = membership.last_active_at ? new Date(membership.last_active_at).getTime() : 0;
  if (!lastSeen || Date.now() - lastSeen > 5 * 60 * 1000) {
    // Throttle activity writes so routine API requests do not create a row
    // update on every dashboard request.
    await auth.db.from("business_members").update({ last_active_at: new Date().toISOString() })
      .eq("id", membership.id).eq("active", true);
  }
  let roleName = membership.role === "collector" ? "Staff" : membership.role.charAt(0).toUpperCase() + membership.role.slice(1);
  let roleSystemKey: string | null = membership.role;
  const resolvedPermissions: Record<string, boolean> = {};

  if (membership.role_id) {
    const { data: role, error: roleError } = await auth.db.from("business_roles")
      .select("id,name,system_key,is_system,archived_at")
      .eq("id", membership.role_id).eq("business_id", membership.business_id).is("archived_at", null).maybeSingle();
    if (roleError || !role) {
      return { ok: false, error: NextResponse.json({ error: "Your business role could not be verified. Contact the business owner." }, { status: 403 }) };
    }
    roleName = role.name;
    roleSystemKey = role.system_key;
    const { data: grants, error: grantsError } = await auth.db.from("business_role_permissions")
      .select("permission_key").eq("role_id", role.id);
    if (grantsError) return { ok: false, error: NextResponse.json({ error: "Your permissions could not be loaded." }, { status: 503 }) };
    for (const grant of grants || []) resolvedPermissions[grant.permission_key] = true;
  } else {
    // Compatibility fallback for pre-catalogue records while they are migrated.
    if (membership.role === "admin" || membership.role === "owner") {
      for (const key of ["overview.view","payments.view","payments.export","payments.create","operations.view","operations.manage","team.view","team.invite","team.manage","team.manage_members","business.settings","settings.manage"]) resolvedPermissions[key] = true;
    } else {
      const old = membership.permissions && typeof membership.permissions === "object" ? membership.permissions as Record<string, unknown> : {};
      for (const [key, value] of Object.entries(old)) if (typeof value === "boolean") resolvedPermissions[key] = value;
    }
  }

  // Membership-level overrides are explicit allow/deny exceptions to the role.
  const overrides = membership.permission_overrides && typeof membership.permission_overrides === "object"
    ? membership.permission_overrides as Record<string, unknown> : {};
  for (const [key,value] of Object.entries(overrides)) {
    if (typeof value === "boolean") resolvedPermissions[key] = value;
  }
  // Legacy JSON permissions are consulted only until a membership has been
  // attached to a catalogue role. The migration copied prior individual
  // grants into permission_overrides, so merging the old role blob again
  // would let stale values bypass the role catalogue.

  const { data: business, error: businessError } = await auth.db.from("businesses")
    .select("id,name,legal_name,business_type,industry,business_description,website_url,company_number,slug,status,logo_url,brand_primary_color,brand_accent_color,support_email,support_phone,country_code,currency")
    .eq("id", membership.business_id).maybeSingle();
  if (businessError || !business) return { ok: false, error: NextResponse.json({ error: "Business workspace not found." }, { status: 404 }) };
  if (business.status === "suspended") return { ok: false, error: NextResponse.json({ error: "This business workspace is suspended." }, { status: 403 }) };

  return {
    ok: true, db: auth.db, user: auth.user, session: auth.session,
    membership: {
      ...membership, role_name: roleName, role_system_key: roleSystemKey,
      resolved_permissions: resolvedPermissions
    },
    business
  };
}
