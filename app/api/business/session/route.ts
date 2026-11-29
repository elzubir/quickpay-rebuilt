import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getSessionIdFromJwt } from "@/lib/quickpay-devices";
import { getBusinessUser, registerBusinessSession } from "@/lib/business-auth";

export const runtime = "nodejs";

function hasRecentAuthentication(token: string) {
  try {
    const segment = token.split(".")[1];
    if (!segment) return false;
    const payload = JSON.parse(Buffer.from(segment, "base64url").toString("utf8")) as { auth_time?: unknown };
    const authTime = Number(payload.auth_time);
    const ageSeconds = Date.now() / 1000 - authTime;
    return Number.isFinite(authTime) && ageSeconds >= 0 && ageSeconds <= 10 * 60;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization")?.trim() || "";
  const token = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return NextResponse.json({ error: "Sign in again to register this browser." }, { status: 401 });

  try {
    const db = supabaseAdmin();
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user || !data.user.email_confirmed_at) {
      return NextResponse.json({ error: "Your owner session is invalid or your email is not confirmed." }, { status: 401 });
    }
    if (!getSessionIdFromJwt(token)) return NextResponse.json({ error: "The sign-in session could not be identified." }, { status: 401 });
    const body = await request.json().catch(() => ({})) as {
      rememberDevice?: unknown;
      newSignIn?: unknown;
    };
    const requestedPreferenceChange = body.newSignIn === true;
    // Restoring an unregistered session must never silently opt the browser
    // into persistence. Only an explicit, recent sign-in can set remember=true.
    const remember = requestedPreferenceChange && body.rememberDevice !== false;
    const recentAuthentication = hasRecentAuthentication(token);
    if (requestedPreferenceChange && !recentAuthentication) {
      return NextResponse.json({ error: "Sign in again before changing the remembered-device setting." }, { status: 403 });
    }
    const registered = await registerBusinessSession(
      db, token, data.user, request, remember, requestedPreferenceChange && recentAuthentication
    );
    if (registered.error || !registered.session) {
      const reason = registered.error || "This browser could not be remembered.";
      const status = /migration|could not register|could not be refreshed|temporarily unavailable/i.test(reason) ? 503 : 401;
      return NextResponse.json({ error: reason }, { status });
    }
    return NextResponse.json({
      ok: true,
      rememberDevice: registered.session.remember_device,
      idleExpiresAt: registered.session.idle_expires_at,
      absoluteExpiresAt: registered.session.absolute_expires_at
    });
  } catch {
    return NextResponse.json({ error: "Unable to register this browser right now." }, { status: 503 });
  }
}


export async function DELETE(request: Request) {
  const auth = await getBusinessUser(request);
  if (!auth.ok) return auth.error;
  const { error } = await auth.db.from("quickpay_business_sessions")
    .update({ revoked_at: new Date().toISOString(), revoked_reason: "signed_out" })
    .eq("id", auth.session.id).eq("user_id", auth.user.id).is("revoked_at", null);
  if (error) return NextResponse.json({ error: "This browser could not be signed out securely." }, { status: 503 });
  return NextResponse.json({ ok: true });
}
