import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { getCanonicalAppOrigin } from "@/lib/site-url.mjs";

export const runtime = "nodejs";

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}
function isUuid(value: string) { return /^[0-9a-f-]{36}$/i.test(value); }

function getPublicAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase Auth public configuration is missing.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

async function validateInvitedRole(
  context: Extract<Awaited<ReturnType<typeof getBusinessContext>>, { ok: true }>,
  roleId: string
) {
  const { data: role, error: roleError } = await context.db.from("business_roles")
    .select("id,name,system_key,is_assignable,archived_at").eq("id", roleId)
    .eq("business_id", context.business.id).maybeSingle();
  if (roleError) throw roleError;
  if (!role || !role.is_assignable || role.archived_at || role.system_key === "owner") return null;
  const { data: grants, error } = await context.db.from("business_role_permissions")
    .select("permission_key").eq("role_id", roleId);
  if (error) throw error;
  const keys = (grants || []).map(item => item.permission_key);
  if (!keys.includes("overview.view")) return null;
  if (keys.some(key => !hasBusinessPermission(context, key))) return null;
  if (keys.some(key => ["business.delete", "team.owner_transfer", "team.manage_roles"].includes(key))) return null;
  return { role, keys };
}

async function sendInvitationEmail(
  context: Extract<Awaited<ReturnType<typeof getBusinessContext>>, { ok: true }>,
  email: string,
  displayName: string,
  redirectTo: string,
  isResend = false,
  authUserId: string | null = null
) {
  if (isResend && authUserId) {
    const resent = await context.db.auth.resend({ type: "signup", email, options: { emailRedirectTo: redirectTo } });
    if (!resent.error) return { delivery: "signup_confirmation" as const, authUserId };
  }

  const invited = await context.db.auth.admin.inviteUserByEmail(email, {
    data: { full_name: displayName, quickpay_staff_invitation: new URL(redirectTo).searchParams.get("invitation") },
    redirectTo
  });
  if (!invited.error && invited.data.user) return { delivery: "account_invitation" as const, authUserId: invited.data.user.id };

  const message = invited.error?.message || "Supabase did not return an invited account.";
  if (!/already|registered|exists|user.*found/i.test(message) && !isResend) {
    throw new Error("SUPABASE_INVITE_FAILED: " + message);
  }

  // An existing QuickPay identity is sent a one-time sign-in link. It is never
  // recreated, re-invited as a second account, or given another password.
  const existingRedirect = new URL(redirectTo);
  existingRedirect.searchParams.set("mode", "existing");
  const magic = await getPublicAuthClient().auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: existingRedirect.toString() }
  });
  if (magic.error) throw new Error("SUPABASE_EXISTING_USER_EMAIL_FAILED: " + magic.error.message);
  return { delivery: "existing_account_magic_link" as const, authUserId: null };
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.invite")) {
    return NextResponse.json({ error: "You do not have permission to view invitation details." }, { status: 403 });
  }
  const { data, error } = await context.db.from("business_invitations")
    .select("id,invited_email,display_name,job_title,phone,role_id,permissions,status,expires_at,accepted_at,created_at,updated_at")
    .eq("business_id", context.business.id).in("status", ["pending", "accepted", "revoked", "expired"])
    .order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: "Could not load invitation history." }, { status: 500 });

  const roleIds = [...new Set((data || []).map(item => item.role_id).filter((id): id is string => Boolean(id)))];
  const { data: roles, error: roleError } = roleIds.length
    ? await context.db.from("business_roles").select("id,name").in("id", roleIds)
    : { data: [], error: null };
  if (roleError) return NextResponse.json({ error: "Could not load invitation roles." }, { status: 500 });
  const roleNames = new Map((roles || []).map(role => [role.id, role.name]));
  return NextResponse.json({
    invitations: (data || []).map(invite => ({ ...invite, role_name: roleNames.get(invite.role_id) || "Archived role" }))
  });
}

export async function POST(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.invite")) {
    return NextResponse.json({ error: "You do not have permission to invite people to this business." }, { status: 403 });
  }
  try {
    const body = await request.json() as { displayName?: unknown; email?: unknown; jobTitle?: unknown; phone?: unknown; roleId?: unknown; department?: unknown; locationId?: unknown };
    const displayName = clean(body.displayName, 100);
    const email = clean(body.email, 254).toLowerCase();
    const jobTitle = clean(body.jobTitle, 80);
    const phone = clean(body.phone, 40);
    const department = clean(body.department, 80);
    const roleIdInput = typeof body.roleId === "string" ? body.roleId.trim() : "";
    if (displayName.length < 2) return NextResponse.json({ error: "Enter the team member's full name." }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    if (email === (context.user.email || "").toLowerCase()) return NextResponse.json({ error: "You are already signed in to this business." }, { status: 409 });

    let locationId: string | null = null;
    if (typeof body.locationId === "string" && body.locationId.trim()) {
      locationId = body.locationId.trim();
      const { data: location, error } = await context.db.from("business_locations").select("id")
        .eq("id", locationId).eq("business_id", context.business.id).eq("active", true).maybeSingle();
      if (error) throw error;
      if (!location) return NextResponse.json({ error: "Choose an active location in this business." }, { status: 400 });
    }

    let roleId = roleIdInput;
    if (!roleId) {
      const { data: defaultRole, error } = await context.db.from("business_roles").select("id")
        .eq("business_id", context.business.id).eq("system_key", "collector").eq("is_assignable", true).is("archived_at", null).maybeSingle();
      if (error || !defaultRole) throw error || new Error("Default staff role is not configured.");
      roleId = defaultRole.id;
    }
    const selected = await validateInvitedRole(context, roleId);
    if (!selected) return NextResponse.json({ error: "The selected role is unavailable or contains permissions you cannot grant." }, { status: 403 });

    const { data: matchingProfiles, error: matchingProfilesError } = await context.db.from("business_member_profiles")
      .select("user_id").eq("business_id", context.business.id).ilike("email", email);
    if (matchingProfilesError) throw matchingProfilesError;
    const matchingUserIds = [...new Set((matchingProfiles || []).map(profile => profile.user_id))];
    if (matchingUserIds.length) {
      const { data: existingMembers, error: membershipError } = await context.db.from("business_members")
        .select("id,active").eq("business_id", context.business.id).in("user_id", matchingUserIds);
      if (membershipError) throw membershipError;
      if ((existingMembers || []).some(member => member.active)) {
        return NextResponse.json({ error: "This person is already an active member of this business." }, { status: 409 });
      }
    }

    const { data: previousPending, error: pendingError } = await context.db.from("business_invitations")
      .select("id,expires_at").eq("business_id", context.business.id).eq("status", "pending").ilike("invited_email", email).maybeSingle();
    if (pendingError) throw pendingError;
    if (previousPending && new Date(previousPending.expires_at).getTime() > Date.now()) {
      return NextResponse.json({ error: "An invitation is already pending. Use Resend or revoke it before creating another." }, { status: 409 });
    }
    if (previousPending) {
      await context.db.from("business_invitations").update({ status: "expired", updated_at: new Date().toISOString() })
        .eq("id", previousPending.id).eq("business_id", context.business.id);
    }

    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count, error: rateError } = await context.db.from("business_invitations")
      .select("id", { count: "exact", head: true }).eq("business_id", context.business.id).gte("created_at", hourAgo);
    if (rateError) throw rateError;
    if ((count || 0) >= 10) return NextResponse.json({ error: "This business has reached the invitation limit of 10 per hour." }, { status: 429 });

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const { data: invitation, error: insertError } = await context.db.from("business_invitations").insert({
      business_id: context.business.id, invited_by: context.user.id,
      invited_email: email, display_name: displayName, job_title: jobTitle || null,
      phone: phone || null, department: department || null, business_location_id: locationId, role_id: roleId, permissions: {}, expires_at: expiresAt
    }).select("id").single();
    if (insertError || !invitation) throw insertError || new Error("Could not create invitation.");

    const redirect = new URL("/staff/accept", getCanonicalAppOrigin());
    redirect.searchParams.set("invitation", invitation.id);
    redirect.searchParams.set("mode", "new");
    try {
      const delivery = await sendInvitationEmail(context, email, displayName, redirect.toString());
      const { error: attachError } = await context.db.from("business_invitations")
        .update({ auth_user_id: delivery.authUserId, updated_at: new Date().toISOString() })
        .eq("id", invitation.id).eq("business_id", context.business.id);
      if (attachError) throw attachError;
      await context.db.from("business_audit_logs").insert({
        business_id: context.business.id, actor_user_id: context.user.id,
        action: "team.invitation_created", target_type: "business_invitation", target_id: invitation.id,
        details: { invited_email: email, role_id: roleId, delivery: delivery.delivery }
      });
      return NextResponse.json({
        ok: true, invitation: { id: invitation.id, email, displayName, roleName: selected.role.name, expiresAt },
        delivery: delivery.delivery
      }, { status: 201 });
    } catch (error) {
      await context.db.from("business_invitations").delete().eq("id", invitation.id).eq("business_id", context.business.id);
      throw error;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.error("business_team_invitation_error", message);
    if (message.startsWith("SUPABASE_EXISTING_USER_EMAIL_FAILED:")) {
      return NextResponse.json({ error: "QuickPay could not send a secure sign-in link to this existing account. Check the Auth email provider and allowed redirect URLs." }, { status: 502 });
    }
    if (message.startsWith("SUPABASE_INVITE_FAILED:")) {
      return NextResponse.json({ error: "QuickPay could not send the invitation. Check the Auth email provider and retry." }, { status: 502 });
    }
    return NextResponse.json({ error: "Could not create this team invitation." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.invite")) {
    return NextResponse.json({ error: "You do not have permission to resend invitations." }, { status: 403 });
  }
  try {
    const body = await request.json() as { invitationId?: unknown };
    const id = typeof body.invitationId === "string" ? body.invitationId.trim() : "";
    if (!isUuid(id)) return NextResponse.json({ error: "Choose a valid invitation." }, { status: 400 });
    const { data: invitation, error } = await context.db.from("business_invitations")
      .select("id,auth_user_id,invited_email,display_name,role_id,status,expires_at")
      .eq("id", id).eq("business_id", context.business.id).eq("status", "pending").maybeSingle();
    if (error) throw error;
    if (!invitation) return NextResponse.json({ error: "This invitation is no longer pending." }, { status: 404 });
    const role = await validateInvitedRole(context, invitation.role_id);
    if (!role) return NextResponse.json({ error: "The invitation role is no longer available. Recreate the invitation with a valid role." }, { status: 409 });

    const redirect = new URL("/staff/accept", getCanonicalAppOrigin());
    redirect.searchParams.set("invitation", invitation.id);
    redirect.searchParams.set("mode", invitation.auth_user_id ? "new" : "existing");
    const delivery = await sendInvitationEmail(context, invitation.invited_email, invitation.display_name, redirect.toString(), true, invitation.auth_user_id);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const { error: updateError } = await context.db.from("business_invitations")
      .update({ expires_at: expiresAt, updated_at: new Date().toISOString() })
      .eq("id", invitation.id).eq("business_id", context.business.id).eq("status", "pending");
    if (updateError) throw updateError;
    await context.db.from("business_audit_logs").insert({
      business_id: context.business.id, actor_user_id: context.user.id,
      action: "team.invitation_resent", target_type: "business_invitation", target_id: invitation.id,
      details: { delivery: delivery.delivery }
    });
    return NextResponse.json({ ok: true, expiresAt, delivery: delivery.delivery });
  } catch (error) {
    console.error("business_team_invitation_resend_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not resend this invitation." }, { status: 502 });
  }
}

export async function DELETE(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.invite")) {
    return NextResponse.json({ error: "You do not have permission to revoke invitations." }, { status: 403 });
  }
  try {
    const body = await request.json() as { invitationId?: unknown };
    const id = typeof body.invitationId === "string" ? body.invitationId.trim() : "";
    if (!isUuid(id)) return NextResponse.json({ error: "Choose a valid invitation." }, { status: 400 });
    const { data: invitation, error: lookupError } = await context.db.from("business_invitations")
      .select("id,status").eq("id", id).eq("business_id", context.business.id).eq("status", "pending").maybeSingle();
    if (lookupError) throw lookupError;
    if (!invitation) return NextResponse.json({ error: "This invitation is no longer pending." }, { status: 404 });
    const { error: revokeError } = await context.db.from("business_invitations")
      .update({ status: "revoked", revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", id).eq("business_id", context.business.id).eq("status", "pending");
    if (revokeError) throw revokeError;
    await context.db.from("business_audit_logs").insert({
      business_id: context.business.id, actor_user_id: context.user.id,
      action: "team.invitation_revoked", target_type: "business_invitation", target_id: id, details: {}
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("business_team_invitation_revoke_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not revoke this invitation." }, { status: 500 });
  }
}
