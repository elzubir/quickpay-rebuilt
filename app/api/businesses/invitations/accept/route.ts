import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return NextResponse.json({ error: "Open the invitation link and sign in first." }, { status: 401 });
  try {
    const db = supabaseAdmin();
    const { data: auth, error: authError } = await db.auth.getUser(token);
    const user = auth.user;
    if (authError || !user?.email || !user.email_confirmed_at) {
      return NextResponse.json({ error: "Verify the invited email address before accepting this invitation." }, { status: 401 });
    }
    const { data: invite, error: inviteError } = await db.from("business_invitations")
      .select("id,business_id,auth_user_id,invited_email,display_name,job_title,phone,permissions,status,expires_at")
      .eq("auth_user_id", user.id).in("status", ["pending", "accepted"]).maybeSingle();
    if (inviteError) throw inviteError;
    if (!invite || invite.invited_email.toLowerCase() !== user.email.toLowerCase()) {
      return NextResponse.json({ error: "No active invitation was found for this QuickPay account." }, { status: 404 });
    }
    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      await db.from("business_invitations").update({ status: "expired", updated_at: new Date().toISOString() }).eq("id", invite.id);
      return NextResponse.json({ error: "This invitation has expired. Ask the business owner to send a new one." }, { status: 410 });
    }

    const { data: existingMembership, error: membershipReadError } = await db.from("business_members")
      .select("role,active").eq("business_id", invite.business_id).eq("user_id", user.id).maybeSingle();
    if (membershipReadError) throw membershipReadError;
    if (invite.status === "accepted") {
      if (existingMembership?.role === "collector" && existingMembership.active) {
        return NextResponse.json({ ok: true, businessId: invite.business_id });
      }
      return NextResponse.json({ error: "This invitation has already been accepted, but your business access is no longer active. Ask the owner to restore it." }, { status: 409 });
    }
    if (existingMembership && existingMembership.role !== "collector") {
      return NextResponse.json({ error: "This account already has a different role in this business. Ask the owner to manage its existing access." }, { status: 409 });
    }
    const { data: existingProfile, error: profileReadError } = await db.from("staff_profiles").select("id,business_id,role").eq("id", user.id).maybeSingle();
    if (profileReadError) throw profileReadError;
    if (existingProfile && existingProfile.role !== "staff") {
      return NextResponse.json({ error: "This QuickPay account already has a different account type and cannot be converted into staff access." }, { status: 409 });
    }
    if (existingProfile && existingProfile.business_id && existingProfile.business_id !== invite.business_id) {
      return NextResponse.json({ error: "This first version supports one staff business per QuickPay account. Contact the business owner for help." }, { status: 409 });
    }

    const { error: memberError } = await db.from("business_members").upsert({
      business_id: invite.business_id, user_id: user.id, role: "collector", active: false,
      permissions: invite.permissions || { "overview.view": true, "payments.view": true, "operations.view": true, "team.view": true },
      updated_at: new Date().toISOString()
    }, { onConflict: "business_id,user_id" });
    if (memberError) throw memberError;

    const username = "staff-" + randomUUID().replace(/-/g, "").slice(0, 12);
    const { error: profileError } = await db.from("staff_profiles").upsert({
      id: user.id, username, email: user.email.toLowerCase(), display_name: invite.display_name,
      role: "staff", active: true, business_id: invite.business_id,
      phone: invite.phone || null, job_title: invite.job_title || null,
      pin_hash: null, pin_digest: null
    }, { onConflict: "id" });
    if (profileError) throw profileError;

    const { error: activateError } = await db.from("business_members")
      .update({ active: true, updated_at: new Date().toISOString() })
      .eq("business_id", invite.business_id).eq("user_id", user.id);
    if (activateError) throw activateError;

    const { error: acceptedError } = await db.from("business_invitations")
      .update({ status: "accepted", accepted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", invite.id).eq("status", "pending");
    if (acceptedError) throw acceptedError;

    await db.from("business_audit_logs").insert({
      business_id: invite.business_id, actor_user_id: user.id,
      action: "staff.invitation_accepted", target_type: "business_invitation", target_id: invite.id, details: {}
    });
    return NextResponse.json({ ok: true, businessId: invite.business_id });
  } catch (error) {
    console.error("business_staff_accept_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not activate your team access. Please try again or ask the owner to resend the invitation." }, { status: 503 });
  }
}
