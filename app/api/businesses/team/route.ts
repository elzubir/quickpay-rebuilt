import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";

export const runtime = "nodejs";

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.view")) {
    return NextResponse.json({ error: "You do not have permission to view the team directory." }, { status: 403 });
  }

  const canViewQr = hasBusinessPermission(context, "qr.view");
  let qrQuery = context.db.from("business_qr_codes")
    .select("id,membership_id,qr_type,business_location_id,public_token,active,created_at")
    .eq("business_id", context.business.id).eq("qr_type", "member").eq("active", true);
  if (!hasBusinessPermission(context, "payments.view_all")) {
    qrQuery = qrQuery.eq("membership_id", context.membership.id);
  }
  const [{ data: memberships, error: memberError }, { data: profiles, error: profileError }, { data: roles, error: rolesError }, { data: staffProfiles, error: staffError }, { data: locations, error: locationError }, { data: qrCodes, error: qrError }] = await Promise.all([
    context.db.from("business_members")
      .select("id,user_id,role,role_id,active,created_at,last_active_at,removed_at,suspended_at")
      .eq("business_id", context.business.id).order("created_at", { ascending: true }),
    context.db.from("business_member_profiles")
      .select("membership_id,user_id,display_name,email,phone,job_title,department,business_location_id,legacy_staff_profile_id")
      .eq("business_id", context.business.id),
    context.db.from("business_roles")
      .select("id,name,system_key,is_system").eq("business_id", context.business.id).is("archived_at", null),
    context.db.from("staff_profiles")
      .select("id,active,removed_at,business_location_id,created_at,role")
      .eq("business_id", context.business.id),
    context.db.from("business_locations").select("id,name,active").eq("business_id", context.business.id),
    canViewQr ? qrQuery : Promise.resolve({ data: [], error: null })
  ]);
  if (memberError || profileError || rolesError || staffError || locationError || qrError) {
    return NextResponse.json({ error: "Unable to load the organisation team directory." }, { status: 500 });
  }

  const roleById = new Map((roles || []).map(role => [role.id, role]));
  const profileByMembership = new Map((profiles || []).map(profile => [profile.membership_id, profile]));
  const staffById = new Map((staffProfiles || []).map(profile => [profile.id, profile]));
  const locationById = new Map((locations || []).map(location => [location.id, location]));
  const qrByMembership = new Map((qrCodes || []).map(qr => [qr.membership_id, qr]));

  let visible = memberships || [];
  if (context.membership.role_system_key === "collector") {
    visible = visible.filter(member => member.user_id === context.user.id);
  }

  return NextResponse.json({
    staff: visible.map(member => {
      const profile = profileByMembership.get(member.id);
      const role = member.role_id ? roleById.get(member.role_id) : null;
      const legacy = profile?.legacy_staff_profile_id ? staffById.get(profile.legacy_staff_profile_id) : staffById.get(member.user_id);
      const locationId = profile?.business_location_id || legacy?.business_location_id || null;
      const qr = qrByMembership.get(member.id);
      return {
        id: member.user_id,
        membership_id: member.id,
        role_id: member.role_id,
        role_name: role?.name || (member.role === "collector" ? "Staff" : member.role[0].toUpperCase() + member.role.slice(1)),
        role_system_key: role?.system_key || member.role,
        display_name: profile?.display_name || "QuickPay member",
        email: profile?.email || "",
        phone: profile?.phone || null,
        job_title: profile?.job_title || null,
        department: profile?.department || null,
        active: member.active,
        created_at: member.created_at,
        last_active_at: member.last_active_at,
        business_location_id: locationId,
        location_name: locationId ? locationById.get(locationId)?.name || null : null,
        removed_at: member.removed_at || legacy?.removed_at || null,
        suspended_at: member.suspended_at || null,
        qr: canViewQr && qr ? {
          id: qr.id,
          qr_type: qr.qr_type,
          business_location_id: qr.business_location_id,
          public_token: qr.public_token,
          active: qr.active,
          created_at: qr.created_at
        } : null
      };
    })
  });
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.manage_members")) {
    return NextResponse.json({ error: "You do not have permission to manage team membership." }, { status: 403 });
  }

  try {
    const body = await request.json() as {
      membershipId?: unknown; roleId?: unknown; active?: unknown; remove?: unknown; restore?: unknown;
      displayName?: unknown; phone?: unknown; jobTitle?: unknown; department?: unknown; locationId?: unknown;
      staffId?: unknown; resetPin?: unknown;
    };

    if (body.staffId !== undefined || body.resetPin !== undefined) {
      return NextResponse.json({ error: "Legacy Staff ID and PIN management has been retired. Manage the QuickPay membership instead." }, { status: 410 });
    }
    const membershipId = typeof body.membershipId === "string" ? body.membershipId.trim() : "";
    if (!/^[0-9a-f-]{36}$/i.test(membershipId)) {
      return NextResponse.json({ error: "Choose a valid team member." }, { status: 400 });
    }

    const { data: target, error: targetError } = await context.db.from("business_members")
      .select("id,business_id,user_id,role,role_id,active,removed_at")
      .eq("id", membershipId).eq("business_id", context.business.id).maybeSingle();
    if (targetError) throw targetError;
    if (!target) return NextResponse.json({ error: "This team member could not be found in the current business." }, { status: 404 });
    if (target.user_id === context.user.id) {
      return NextResponse.json({ error: "You cannot change your own organisation membership here." }, { status: 409 });
    }

    const { data: targetRole, error: targetRoleError } = target.role_id
      ? await context.db.from("business_roles").select("system_key").eq("id", target.role_id).eq("business_id", context.business.id).maybeSingle()
      : { data: null, error: null };
    if (targetRoleError) throw targetRoleError;
    if (target.role === "owner" || targetRole?.system_key === "owner") {
      return NextResponse.json({ error: "Ownership is protected. Use a dedicated ownership-transfer process." }, { status: 409 });
    }

    let roleId: string | null = null;
    if (body.roleId !== undefined) {
      roleId = typeof body.roleId === "string" ? body.roleId.trim() : "";
      if (!/^[0-9a-f-]{36}$/i.test(roleId)) return NextResponse.json({ error: "Choose a valid role." }, { status: 400 });
      const { data: selected, error: roleError } = await context.db.from("business_roles")
        .select("id,name,system_key,is_assignable,archived_at")
        .eq("id", roleId).eq("business_id", context.business.id).maybeSingle();
      if (roleError) throw roleError;
      if (!selected || !selected.is_assignable || selected.archived_at || selected.system_key === "owner") {
        return NextResponse.json({ error: "This role is not available for assignment." }, { status: 400 });
      }
      const { data: grants, error: grantsError } = await context.db.from("business_role_permissions")
        .select("permission_key").eq("role_id", roleId);
      if (grantsError) throw grantsError;
      const keys = (grants || []).map(item => item.permission_key);
      if (!keys.includes("overview.view") || keys.some(key => ["business.delete","team.owner_transfer","team.manage_roles"].includes(key)) ||
          keys.some(key => !hasBusinessPermission(context, key))) {
        return NextResponse.json({ error: "You cannot assign a role with permissions beyond your own access." }, { status: 403 });
      }
    }

    const actionFields = [body.active !== undefined, body.remove !== undefined, body.restore !== undefined].filter(Boolean).length;
    if (actionFields > 1) return NextResponse.json({ error: "Change membership status using one action at a time." }, { status: 400 });
    let action: string | null = null;
    if (body.remove !== undefined) {
      if (typeof body.remove !== "boolean") return NextResponse.json({ error: "Invalid remove request." }, { status: 400 });
      if (body.remove) action = "remove";
    }
    if (body.restore !== undefined) {
      if (typeof body.restore !== "boolean") return NextResponse.json({ error: "Invalid restore request." }, { status: 400 });
      if (body.restore) action = "restore";
    }
    if (body.active !== undefined) {
      if (typeof body.active !== "boolean") return NextResponse.json({ error: "Invalid membership status." }, { status: 400 });
      action = body.active ? "reactivate" : "suspend";
    }
    if (action === "restore" && !target.removed_at) {
      return NextResponse.json({ error: "This membership has not been removed." }, { status: 409 });
    }
    if (action && target.removed_at && !["restore"].includes(action)) {
      return NextResponse.json({ error: "Restore this membership before changing its status." }, { status: 409 });
    }

    const profilePatch: Record<string, unknown> = {};
    if (body.displayName !== undefined) {
      const value = clean(body.displayName, 100);
      if (value.length < 2) return NextResponse.json({ error: "Display name must contain at least two characters." }, { status: 400 });
      profilePatch.display_name = value;
    }
    if (body.phone !== undefined) profilePatch.phone = clean(body.phone, 40) || null;
    if (body.jobTitle !== undefined) profilePatch.job_title = clean(body.jobTitle, 80) || null;
    if (body.department !== undefined) profilePatch.department = clean(body.department, 80) || null;
    if (body.locationId !== undefined) {
      const locationId = typeof body.locationId === "string" ? body.locationId.trim() : "";
      if (locationId) {
        const { data: location, error } = await context.db.from("business_locations").select("id")
          .eq("id", locationId).eq("business_id", context.business.id).eq("active", true).maybeSingle();
        if (error) throw error;
        if (!location) return NextResponse.json({ error: "Choose an active location in this business." }, { status: 400 });
      }
      profilePatch.business_location_id = locationId || null;
    }

    if (!roleId && !action && Object.keys(profilePatch).length === 0) {
      return NextResponse.json({ error: "There are no team changes to save." }, { status: 400 });
    }

    const { data: result, error: updateError } = await context.db.rpc("quickpay_manage_business_membership", {
      p_business_id: context.business.id,
      p_membership_id: membershipId,
      p_actor_user_id: context.user.id,
      p_role_id: roleId,
      p_action: action,
      p_profile_patch: profilePatch
    });
    if (updateError) {
      const message = updateError.message || "";
      if (/ownership is protected|cannot change your own|not found/i.test(message)) {
        return NextResponse.json({ error: message }, { status: 409 });
      }
      if (/role administration|membership administration permission|active organisation membership|cannot grant permissions/i.test(message)) {
        return NextResponse.json({ error: "You are not authorised to make this team change." }, { status: 403 });
      }
      if (/unavailable|protected permission|reassign|not been removed|restore this membership/i.test(message)) {
        return NextResponse.json({ error: message }, { status: 409 });
      }
      if (/display name|location|invalid membership|invalid/i.test(message)) {
        return NextResponse.json({ error: message }, { status: 400 });
      }
      console.error("business_team_atomic_update_error", message);
      return NextResponse.json({ error: "Could not update this team member." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, membershipId, result });
  } catch (error) {
    console.error("business_team_member_update_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not update this team member." }, { status: 500 });
  }
}
