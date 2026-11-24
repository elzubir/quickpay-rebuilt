import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return NextResponse.json({ error: "Sign in with the email address that received the invitation." }, { status: 401 });

  try {
    const db = supabaseAdmin();
    const { data: auth, error: authError } = await db.auth.getUser(token);
    const user = auth.user;
    if (authError || !user?.email || !user.email_confirmed_at) {
      return NextResponse.json({ error: "Verify your email address before accepting this invitation." }, { status: 401 });
    }

    let body: { invitationId?: unknown };
    try { body = await request.json() as { invitationId?: unknown }; }
    catch { return NextResponse.json({ error: "The invitation reference is missing." }, { status: 400 }); }
    const invitationId = typeof body.invitationId === "string" ? body.invitationId.trim() : "";
    if (!/^[0-9a-f-]{36}$/i.test(invitationId)) {
      return NextResponse.json({ error: "Open the invitation link again to verify its reference." }, { status: 400 });
    }

    const { data, error } = await db.rpc("accept_business_invitation", {
      p_invitation_id: invitationId,
      p_user_id: user.id
    });
    if (error) {
      const message = error.message || "";
      if (/different email|belongs to a different/i.test(message)) {
        return NextResponse.json({ error: "This invitation was sent to a different email address. Sign in with the invited address." }, { status: 403 });
      }
      if (/expired/i.test(message)) return NextResponse.json({ error: "This invitation has expired. Ask the business owner to send another." }, { status: 410 });
      if (/no longer pending|no longer active|already an active member/i.test(message)) {
        return NextResponse.json({ error: message }, { status: 409 });
      }
      if (/role is no longer available|role does not/i.test(message)) {
        return NextResponse.json({ error: "The role assigned to this invitation is no longer available. Ask the owner to resend it." }, { status: 409 });
      }
      console.error("business_invitation_accept_rpc_error", message);
      return NextResponse.json({ error: "QuickPay could not activate this invitation. Please try again or contact the business owner." }, { status: 503 });
    }
    const result = typeof data === "object" && data !== null ? data as Record<string, unknown> : {};
    if (result.ok !== true || typeof result.businessId !== "string") {
      return NextResponse.json({ error: "The invitation could not be activated." }, { status: 503 });
    }
    return NextResponse.json({ ok: true, businessId: result.businessId, membershipId: result.membershipId });
  } catch (error) {
    console.error("business_invitation_accept_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "QuickPay team access is temporarily unavailable." }, { status: 503 });
  }
}
