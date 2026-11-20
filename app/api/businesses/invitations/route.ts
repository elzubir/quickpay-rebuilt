import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";

export const runtime = "nodejs";

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.view")) return NextResponse.json({ error: "You do not have permission to view team access." }, { status: 403 });
  if (!["owner", "admin"].includes(context.membership.role)) return NextResponse.json({ invitations: [] });
  const { data, error } = await context.db.from("business_invitations")
    .select("id,invited_email,display_name,job_title,status,expires_at,created_at")
    .eq("business_id", context.business.id).eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load pending invitations." }, { status: 500 });
  return NextResponse.json({ invitations: data || [] });
}

export async function POST(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!["owner", "admin"].includes(context.membership.role)) {
    return NextResponse.json({ error: "Only the business owner or an administrator can invite team members." }, { status: 403 });
  }
  try {
    const body = await request.json() as { displayName?: unknown; email?: unknown; jobTitle?: unknown; phone?: unknown };
    const displayName = clean(body.displayName, 100);
    const email = clean(body.email, 254).toLowerCase();
    const jobTitle = clean(body.jobTitle, 80);
    const phone = clean(body.phone, 40);
    if (displayName.length < 2) return NextResponse.json({ error: "Enter the staff member's name." }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address. Phone invitations are not enabled yet." }, { status: 400 });
    if (email === (context.user.email || "").toLowerCase()) return NextResponse.json({ error: "You are already signed in to this business account." }, { status: 409 });
    const { data: legacyProfile, error: legacyProfileError } = await context.db.from("staff_profiles")
      .select("id").ilike("email", email).maybeSingle();
    if (legacyProfileError) throw legacyProfileError;
    if (legacyProfile) return NextResponse.json({ error: "This email is already attached to a legacy Staff ID profile. It needs migration before it can be invited with the new sign-in." }, { status: 409 });

    const { data: existing, error: existingError } = await context.db.from("business_invitations")
      .select("id").eq("business_id", context.business.id).eq("status", "pending").ilike("invited_email", email).maybeSingle();
    if (existingError) throw existingError;
    if (existing) return NextResponse.json({ error: "An invitation is already pending for this email address." }, { status: 409 });

    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: recentCount, error: rateError } = await context.db.from("business_invitations")
      .select("id", { count: "exact", head: true })
      .eq("business_id", context.business.id).gte("created_at", hourAgo);
    if (rateError) throw rateError;
    if ((recentCount || 0) >= 10) return NextResponse.json({ error: "This business has sent the maximum of 10 invitations in the last hour. Try again later." }, { status: 429 });

    const { data: invitation, error: insertError } = await context.db.from("business_invitations").insert({
      business_id: context.business.id, invited_by: context.user.id, invited_email: email,
      display_name: displayName, job_title: jobTitle || null, phone: phone || null,
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString()
    }).select("id").single();
    if (insertError || !invitation) throw insertError || new Error("Could not create invitation.");

    const redirectTo = new URL("/staff/accept", request.url).toString();
    const { data: invited, error: inviteError } = await context.db.auth.admin.inviteUserByEmail(email, {
      data: { full_name: displayName, quickpay_staff_invitation: invitation.id },
      redirectTo
    });
    if (inviteError || !invited.user) {
      await context.db.from("business_invitations").delete().eq("id", invitation.id).eq("business_id", context.business.id);
      const message = inviteError?.message || "Supabase did not return the invited account.";
      const alreadyExists = /already|registered|exists/i.test(message);
      return NextResponse.json({
        error: alreadyExists
          ? "This email already has a QuickPay account. Invitations for existing accounts are not enabled in this first test version."
          : "Supabase could not send the invitation. Check the project's Auth email/SMTP settings and try again."
      }, { status: 409 });
    }

    const { error: attachError } = await context.db.from("business_invitations")
      .update({ auth_user_id: invited.user.id, updated_at: new Date().toISOString() })
      .eq("id", invitation.id).eq("business_id", context.business.id);
    if (attachError) {
      await context.db.auth.admin.deleteUser(invited.user.id);
      await context.db.from("business_invitations").delete().eq("id", invitation.id);
      throw attachError;
    }

    await context.db.from("business_audit_logs").insert({
      business_id: context.business.id, actor_user_id: context.user.id,
      action: "staff.invited", target_type: "business_invitation", target_id: invitation.id,
      details: { invited_email: email, auth_user_id: invited.user.id }
    });

    return NextResponse.json({ ok: true, invitation: { id: invitation.id, email, displayName, expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() } }, { status: 201 });
  } catch (error) {
    console.error("business_staff_invitation_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not create this invitation. Please try again." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!["owner", "admin"].includes(context.membership.role)) return NextResponse.json({ error: "Only the owner or an administrator can revoke invitations." }, { status: 403 });
  try {
    const body = await request.json() as { invitationId?: unknown };
    const id = typeof body.invitationId === "string" ? body.invitationId : "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Choose a valid invitation." }, { status: 400 });
    const { data: pending, error: lookupError } = await context.db.from("business_invitations")
      .select("id,auth_user_id").eq("id", id).eq("business_id", context.business.id).eq("status", "pending").maybeSingle();
    if (lookupError) throw lookupError;
    if (!pending) return NextResponse.json({ error: "This invitation is no longer pending." }, { status: 404 });
    if (pending.auth_user_id) {
      const { error: memberError } = await context.db.from("business_members").update({ active: false, updated_at: new Date().toISOString() })
        .eq("business_id", context.business.id).eq("user_id", pending.auth_user_id);
      if (memberError) throw memberError;
      const { error: sessionError } = await context.db.from("quickpay_business_sessions")
        .update({ revoked_at: new Date().toISOString(), revoked_reason: "invitation_revoked" })
        .eq("business_id", context.business.id).eq("user_id", pending.auth_user_id).is("revoked_at", null);
      if (sessionError) throw sessionError;
    }
    const { error: revokeError } = await context.db.from("business_invitations")
      .update({ status: "revoked", revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", id).eq("business_id", context.business.id).eq("status", "pending");
    if (revokeError) throw revokeError;
    await context.db.from("business_audit_logs").insert({
      business_id: context.business.id, actor_user_id: context.user.id,
      action: "staff.invitation_revoked", target_type: "business_invitation", target_id: id, details: {}
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not revoke this invitation." }, { status: 500 });
  }
}
