import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getSessionIdFromJwt } from "@/lib/quickpay-devices";
import { getBusinessUser, registerBusinessSession } from "@/lib/business-auth";

export const runtime = "nodejs";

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
    const remember = body.rememberDevice !== false;
    const registered = await registerBusinessSession(db, token, data.user, request, remember, body.newSignIn === true);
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
