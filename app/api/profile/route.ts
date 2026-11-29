import { NextResponse } from "next/server";
import { getBusinessUser } from "@/lib/business-auth";
import { normaliseProfilePatch } from "@/lib/profile-validation.mjs";

export const runtime = "nodejs";

type UserProfile = {
  user_id: string;
  full_name: string;
  phone: string | null;
  timezone: string;
  created_at: string;
  updated_at: string;
};

function metadataName(user: { user_metadata?: Record<string, unknown> | null }) {
  const meta = user.user_metadata || {};
  const candidate = typeof meta.full_name === "string" ? meta.full_name
    : typeof meta.name === "string" ? meta.name : "";
  return candidate.trim().replace(/\\s+/g, " ").slice(0, 100);
}

async function getOrCreateProfile(auth: Extract<Awaited<ReturnType<typeof getBusinessUser>>, { ok: true }>) {
  const { data: existing, error: readError } = await auth.db.from("quickpay_user_profiles")
    .select("user_id,full_name,phone,timezone,created_at,updated_at")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (readError) throw readError;

  if (existing) {
    const suggestedName = metadataName(auth.user);
    if (!existing.full_name && suggestedName) {
      const { data: updated, error } = await auth.db.from("quickpay_user_profiles")
        .update({ full_name: suggestedName, updated_at: new Date().toISOString() })
        .eq("user_id", auth.user.id)
        .select("user_id,full_name,phone,timezone,created_at,updated_at")
        .single();
      if (error) throw error;
      return updated as UserProfile;
    }
    return existing as UserProfile;
  }

  const { error: insertError } = await auth.db.from("quickpay_user_profiles").upsert({
    user_id: auth.user.id,
    full_name: metadataName(auth.user),
    timezone: "Europe/London"
  }, { onConflict: "user_id", ignoreDuplicates: true });
  if (insertError) throw insertError;

  const { data: created, error: createdError } = await auth.db.from("quickpay_user_profiles")
    .select("user_id,full_name,phone,timezone,created_at,updated_at")
    .eq("user_id", auth.user.id)
    .single();
  if (createdError || !created) throw createdError || new Error("Profile was not created.");
  return created as UserProfile;
}

export async function GET(request: Request) {
  const auth = await getBusinessUser(request);
  if (!auth.ok) return auth.error;

  try {
    const [profile, sessionsResult] = await Promise.all([
      getOrCreateProfile(auth),
      auth.db.from("quickpay_business_sessions")
        .select("id,device_label,remember_device,created_at,last_seen_at,idle_expires_at")
        .eq("user_id", auth.user.id)
        .is("revoked_at", null)
        .order("last_seen_at", { ascending: false })
        .limit(8)
    ]);
    if (sessionsResult.error) throw sessionsResult.error;

    return NextResponse.json({
      user: {
        id: auth.user.id,
        email: auth.user.email || "",
        emailVerified: Boolean(auth.user.email_confirmed_at),
        joinedAt: auth.user.created_at || null
      },
      profile,
      devices: (sessionsResult.data || []).map(device => ({
        ...device,
        current: device.id === auth.session.id
      })),
      currentSessionId: auth.session.id
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("quickpay_profile_load_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to load your QuickPay profile right now." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  const auth = await getBusinessUser(request);
  if (!auth.ok) return auth.error;

  try {
    const body = await request.json();
    const parsed = normaliseProfilePatch(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    await getOrCreateProfile(auth);
    const { data, error } = await auth.db.from("quickpay_user_profiles")
      .update({
        full_name: parsed.value.fullName,
        phone: parsed.value.phone,
        timezone: parsed.value.timezone,
        updated_at: new Date().toISOString()
      })
      .eq("user_id", auth.user.id)
      .select("user_id,full_name,phone,timezone,created_at,updated_at")
      .single();
    if (error || !data) throw error || new Error("Profile update did not return a record.");

    return NextResponse.json({ profile: data }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("quickpay_profile_update_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not save your profile. Please try again." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const auth = await getBusinessUser(request);
  if (!auth.ok) return auth.error;

  try {
    const body = await request.json() as { sessionId?: unknown; revokeOthers?: unknown };
    if (body.revokeOthers === true) {
      const { data, error } = await auth.db.from("quickpay_business_sessions")
        .update({ revoked_at: new Date().toISOString(), revoked_reason: "user_signed_out_other_devices" })
        .eq("user_id", auth.user.id)
        .neq("id", auth.session.id)
        .is("revoked_at", null)
        .select("id");
      if (error) throw error;
      return NextResponse.json({
        ok: true,
        revokedCount: data?.length || 0
      }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
    }
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
      return NextResponse.json({ error: "Choose a valid remembered device." }, { status: 400 });
    }
    const { data, error } = await auth.db.from("quickpay_business_sessions")
      .update({ revoked_at: new Date().toISOString(), revoked_reason: "user_revoked" })
      .eq("id", sessionId)
      .eq("user_id", auth.user.id)
      .is("revoked_at", null)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "This device session is no longer active." }, { status: 404 });

    return NextResponse.json({ ok: true, currentSessionRevoked: sessionId === auth.session.id });
  } catch (error) {
    console.error("quickpay_profile_revoke_session_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not revoke this device session." }, { status: 503 });
  }
}
