import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";

export const runtime = "nodejs";

const protectedKeys = new Set(["business.delete", "team.owner_transfer", "team.manage_roles"]);
const validKey = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/;

function normalisePermissionKeys(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.some(item => typeof item !== "string" || !validKey.test(item))) return null;
  return [...new Set(value as string[])];
}

async function allowedKeys(context: Extract<Awaited<ReturnType<typeof getBusinessContext>>, { ok: true }>, keys: string[]) {
  if (keys.some(key => protectedKeys.has(key))) return false;
  const { data, error } = await context.db.from("business_permissions")
    .select("permission_key").in("permission_key", keys);
  if (error || (data || []).length !== keys.length) return false;
  return keys.includes("overview.view") && keys.every(key => hasBusinessPermission(context, key));
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.view")) {
    return NextResponse.json({ error: "You do not have permission to view team roles." }, { status: 403 });
  }

  const { data: roles, error: rolesError } = await context.db.from("business_roles")
    .select("id,name,description,system_key,is_system,is_assignable,archived_at,created_at,updated_at")
    .eq("business_id", context.business.id).order("is_system", { ascending: false }).order("name");
  if (rolesError) return NextResponse.json({ error: "Could not load the organisation's roles." }, { status: 500 });
  const roleIds = (roles || []).map(role => role.id);
  const [{ data: permissions, error: permissionsError }, { data: grants, error: grantsError }, { data: members, error: membersError }] = await Promise.all([
    context.db.from("business_permissions").select("permission_key,label,description,category,sensitive").order("category").order("label"),
    roleIds.length ? context.db.from("business_role_permissions").select("role_id,permission_key").in("role_id", roleIds) : Promise.resolve({ data: [], error: null }),
    context.db.from("business_members").select("role_id,active").eq("business_id", context.business.id)
  ]);
  if (rolesError || permissionsError || grantsError || membersError) {
    return NextResponse.json({ error: "Could not load the organisation's role catalogue." }, { status: 500 });
  }

  const keysByRole = new Map<string, string[]>();
  for (const grant of grants || []) {
    const list = keysByRole.get(grant.role_id) || [];
    list.push(grant.permission_key);
    keysByRole.set(grant.role_id, list);
  }
  const countByRole = new Map<string, number>();
  for (const member of members || []) if (member.role_id) countByRole.set(member.role_id, (countByRole.get(member.role_id) || 0) + 1);

  return NextResponse.json({
    roles: (roles || []).map(role => ({
      ...role, permission_keys: keysByRole.get(role.id) || [], member_count: countByRole.get(role.id) || 0
    })),
    permissions: permissions || [],
    capabilities: {
      canInvite: hasBusinessPermission(context, "team.invite"),
      canManageMembers: hasBusinessPermission(context, "team.manage_members"),
      canManageRoles: hasBusinessPermission(context, "team.manage_roles"),
      canViewActivity: hasBusinessPermission(context, "team.view_activity")
    }
  });
}

export async function POST(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.manage_roles")) {
    return NextResponse.json({ error: "Only an authorised organisation role can create custom roles." }, { status: 403 });
  }
  try {
    const body = await request.json() as { name?: unknown; description?: unknown; permissionKeys?: unknown };
    const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 60) : "";
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 240) : "";
    const keys = normalisePermissionKeys(body.permissionKeys);
    if (name.length < 2) return NextResponse.json({ error: "Role names must contain at least two characters." }, { status: 400 });
    if (!keys || !keys.length) return NextResponse.json({ error: "Choose at least one permission." }, { status: 400 });
    if (!(await allowedKeys(context, keys))) return NextResponse.json({ error: "This role contains unknown, protected or unauthorised permissions." }, { status: 400 });

    const { data: roleId, error: createError } = await context.db.rpc("quickpay_create_business_role", {
      p_business_id: context.business.id,
      p_actor_user_id: context.user.id,
      p_name: name,
      p_description: description,
      p_permission_keys: keys
    });
    if (createError || !roleId) {
      if (/duplicate|unique/i.test(createError?.message || "")) return NextResponse.json({ error: "A role with that name already exists." }, { status: 409 });
      console.error("business_role_atomic_create_error", createError?.message || "No role ID returned");
      return NextResponse.json({ error: "Could not create this role." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, role: { id: roleId, name, description, permission_keys: keys, member_count: 0 } }, { status: 201 });
  } catch (error) {
    console.error("business_role_create_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not create this role." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.manage_roles")) {
    return NextResponse.json({ error: "You do not have permission to edit roles." }, { status: 403 });
  }
  try {
    const body = await request.json() as { roleId?: unknown; name?: unknown; description?: unknown; permissionKeys?: unknown };
    const roleId = typeof body.roleId === "string" ? body.roleId.trim() : "";
    if (!/^[0-9a-f-]{36}$/i.test(roleId)) return NextResponse.json({ error: "Choose a valid role." }, { status: 400 });
    const { data: existing, error: lookupError } = await context.db.from("business_roles")
      .select("id,name,description,is_system,archived_at").eq("id", roleId).eq("business_id", context.business.id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!existing || existing.archived_at) return NextResponse.json({ error: "Role not found." }, { status: 404 });
    if (existing.is_system) return NextResponse.json({ error: "Built-in roles cannot be edited. Create a custom role instead." }, { status: 409 });

    const name = body.name === undefined ? existing.name : (typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 60) : "");
    const description = body.description === undefined ? existing.description : (typeof body.description === "string" ? body.description.trim().slice(0, 240) : "");
    if (name.length < 2) return NextResponse.json({ error: "Role names must contain at least two characters." }, { status: 400 });
    if (typeof description !== "string" || description.length > 240) return NextResponse.json({ error: "Enter a description under 240 characters." }, { status: 400 });

    let keys: string[] | null = null;
    if (body.permissionKeys !== undefined) {
      keys = normalisePermissionKeys(body.permissionKeys);
    } else {
      const { data: currentGrants, error: grantReadError } = await context.db.from("business_role_permissions")
        .select("permission_key").eq("role_id", roleId);
      if (grantReadError) throw grantReadError;
      keys = (currentGrants || []).map(item => item.permission_key);
    }
    if (!keys || !keys.length) return NextResponse.json({ error: "Choose at least one permission." }, { status: 400 });
    if (!(await allowedKeys(context, keys))) return NextResponse.json({ error: "This role must include dashboard access and may only contain permissions you are authorised to grant." }, { status: 400 });

    const { error: updateError } = await context.db.rpc("quickpay_update_business_role", {
      p_business_id: context.business.id, p_role_id: roleId, p_actor_user_id: context.user.id,
      p_name: name, p_description: description, p_permission_keys: keys
    });
    if (updateError) {
      if (/unique|duplicate/i.test(updateError.message)) return NextResponse.json({ error: "A role with that name already exists." }, { status: 409 });
      console.error("business_role_atomic_update_error", updateError.message);
      return NextResponse.json({ error: "Could not update this role." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, roleId });
  } catch (error) {
    console.error("business_role_update_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not update this role." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.manage_roles")) {
    return NextResponse.json({ error: "You do not have permission to archive roles." }, { status: 403 });
  }
  try {
    const body = await request.json() as { roleId?: unknown };
    const roleId = typeof body.roleId === "string" ? body.roleId.trim() : "";
    if (!/^[0-9a-f-]{36}$/i.test(roleId)) return NextResponse.json({ error: "Choose a valid role." }, { status: 400 });
    const { data: role, error: roleError } = await context.db.from("business_roles")
      .select("id,is_system,archived_at").eq("id", roleId).eq("business_id", context.business.id).maybeSingle();
    if (roleError) throw roleError;
    if (!role || role.archived_at) return NextResponse.json({ error: "Role not found." }, { status: 404 });
    if (role.is_system) return NextResponse.json({ error: "Built-in roles cannot be archived." }, { status: 409 });
    const { error: archiveError } = await context.db.rpc("quickpay_archive_business_role", {
      p_business_id: context.business.id, p_role_id: roleId, p_actor_user_id: context.user.id
    });
    if (archiveError) {
      if (/reassign|members and pending|role not found|built-in/i.test(archiveError.message)) {
        return NextResponse.json({ error: "Reassign all members and pending invitations before archiving this role." }, { status: 409 });
      }
      console.error("business_role_atomic_archive_error", archiveError.message);
      return NextResponse.json({ error: "Could not archive this role." }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("business_role_archive_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not archive this role." }, { status: 500 });
  }
}
