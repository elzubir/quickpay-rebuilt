-- Update built-in role defaults and install transactional team controls.
CREATE OR REPLACE FUNCTION public.ensure_business_default_roles(p_business_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  insert into public.business_roles(business_id,name,description,system_key,is_system,is_assignable)
  values
    (p_business_id,'Owner','Full control of the organisation and its access model.','owner',true,false),
    (p_business_id,'Administrator','Manage day-to-day business operations and team members.','admin',true,true),
    (p_business_id,'Manager','Manage assigned business operations without organisation-level security controls.','manager',true,true),
    (p_business_id,'Staff','Access only the tools needed for day-to-day work.','collector',true,true)
  on conflict (business_id,system_key) where system_key is not null do nothing;

  insert into public.business_role_permissions(role_id,permission_key)
  select r.id,p.permission_key
  from public.business_roles r
  join public.business_permissions p on
    r.system_key = 'owner'
    or (r.system_key = 'admin' and p.permission_key not in ('team.manage_roles','team.owner_transfer','business.delete','provider.manage'))
    or (r.system_key = 'manager' and p.permission_key = any(array[
      'overview.view','payments.view','payments.export','operations.view','operations.manage','team.view',
      'links.view','links.manage','products.view','products.manage','invoices.view','invoices.manage',
      'customers.view','locations.view','reports.view','activity.view','disputes.view','payouts.view','qr.view','tap.view'
    ]))
    or (r.system_key = 'collector' and p.permission_key = any(array[
      'overview.view','payments.view','operations.view','team.view','qr.view'
    ]))
  where r.business_id = p_business_id and r.system_key is not null
  on conflict do nothing;
end;
$function$

REVOKE ALL ON FUNCTION public.ensure_business_default_roles(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_business_default_roles(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.quickpay_actor_can_manage_roles(p_business_id uuid, p_actor_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (
    select 1 from public.business_members m
    left join public.business_roles r on r.id=m.role_id and r.business_id=m.business_id
    where m.business_id=p_business_id and m.user_id=p_actor_user_id and m.active=true
      and (m.role='owner' or exists(
        select 1 from public.business_role_permissions rp
        where rp.role_id=m.role_id and rp.permission_key='team.manage_roles'
      ) or coalesce((m.permission_overrides->>'team.manage_roles')::boolean,false)=true
        or coalesce((m.permissions->>'team.manage_roles')::boolean,false)=true)
  );
$function$

REVOKE ALL ON FUNCTION public.quickpay_actor_can_manage_roles(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quickpay_actor_can_manage_roles(uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.quickpay_update_business_role(p_business_id uuid, p_role_id uuid, p_actor_user_id uuid, p_name text, p_description text, p_permission_keys text[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_role public.business_roles%rowtype;
  v_actor public.business_members%rowtype;
  v_keys text[] := coalesce(p_permission_keys, array[]::text[]);
begin
  if not public.quickpay_actor_can_manage_roles(p_business_id,p_actor_user_id) then
    raise exception 'Role administration permission required';
  end if;
  if length(trim(coalesce(p_name,''))) < 2 or length(trim(p_name)) > 60 then
    raise exception 'Role name must contain between 2 and 60 characters';
  end if;
  if length(coalesce(p_description,'')) > 240 then raise exception 'Role description is too long'; end if;
  if not ('overview.view'=any(v_keys)) then raise exception 'Every assignable QuickPay role must include overview.view'; end if;
  if exists(select 1 from unnest(v_keys) k where k in ('business.delete','team.owner_transfer','team.manage_roles')) then
    raise exception 'This role contains a protected permission';
  end if;
  if exists(select 1 from unnest(v_keys) k where not exists(select 1 from public.business_permissions p where p.permission_key=k)) then
    raise exception 'Unknown permission key';
  end if;

  select * into v_actor from public.business_members
  where business_id=p_business_id and user_id=p_actor_user_id and active=true;
  if not found then raise exception 'Active organisation membership required'; end if;
  if v_actor.role <> 'owner' and exists(
    select 1 from unnest(v_keys) requested(permission_key)
    where not coalesce(
      case
        when jsonb_typeof(v_actor.permission_overrides -> requested.permission_key)='boolean'
          then (v_actor.permission_overrides ->> requested.permission_key)::boolean
        when jsonb_typeof(v_actor.permissions -> requested.permission_key)='boolean'
          then (v_actor.permissions ->> requested.permission_key)::boolean
        else exists(select 1 from public.business_role_permissions rp
          where rp.role_id=v_actor.role_id and rp.permission_key=requested.permission_key)
      end,false
    )
  ) then raise exception 'You cannot grant permissions you do not have'; end if;

  select * into v_role from public.business_roles
  where id=p_role_id and business_id=p_business_id and archived_at is null
  for update;
  if not found then raise exception 'Role not found'; end if;
  if v_role.is_system then raise exception 'Built-in roles cannot be edited'; end if;

  update public.business_roles
  set name=trim(p_name), description=trim(coalesce(p_description,'')), updated_at=now()
  where id=p_role_id and business_id=p_business_id;
  delete from public.business_role_permissions where role_id=p_role_id;
  insert into public.business_role_permissions(role_id,permission_key)
  select p_role_id,key from (select distinct unnest(v_keys) as key) keys;

  insert into public.business_audit_logs(business_id,actor_user_id,action,target_type,target_id,details)
  values(p_business_id,p_actor_user_id,'team.role_updated','business_role',p_role_id::text,
    jsonb_build_object('permission_count',cardinality(v_keys)));
  return p_role_id;
end;
$function$

REVOKE ALL ON FUNCTION public.quickpay_update_business_role(uuid,uuid,uuid,text,text,text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quickpay_update_business_role(uuid,uuid,uuid,text,text,text[]) TO service_role;

CREATE OR REPLACE FUNCTION public.quickpay_archive_business_role(p_business_id uuid, p_role_id uuid, p_actor_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_role public.business_roles%rowtype;
begin
  if not public.quickpay_actor_can_manage_roles(p_business_id,p_actor_user_id) then
    raise exception 'Role administration permission required';
  end if;
  select * into v_role from public.business_roles
  where id=p_role_id and business_id=p_business_id and archived_at is null
  for update;
  if not found then raise exception 'Role not found'; end if;
  if v_role.is_system then raise exception 'Built-in roles cannot be archived'; end if;
  if exists(select 1 from public.business_members where business_id=p_business_id and role_id=p_role_id)
     or exists(select 1 from public.business_invitations where business_id=p_business_id and role_id=p_role_id and status='pending') then
    raise exception 'Reassign members and pending invitations before archiving this role';
  end if;
  update public.business_roles set archived_at=now(),is_assignable=false,updated_at=now()
  where id=p_role_id and business_id=p_business_id;
  insert into public.business_audit_logs(business_id,actor_user_id,action,target_type,target_id,details)
  values(p_business_id,p_actor_user_id,'team.role_archived','business_role',p_role_id::text,'{}'::jsonb);
  return true;
end;
$function$

REVOKE ALL ON FUNCTION public.quickpay_archive_business_role(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quickpay_archive_business_role(uuid,uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.quickpay_manage_business_membership(p_business_id uuid, p_membership_id uuid, p_actor_user_id uuid, p_role_id uuid DEFAULT NULL::uuid, p_action text DEFAULT NULL::text, p_profile_patch jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_actor public.business_members%rowtype;
  v_member public.business_members%rowtype;
  v_target_role public.business_roles%rowtype;
  v_legacy_staff_id uuid;
  v_now timestamptz := now();
  v_role_changed boolean := p_role_id is not null;
  v_action text := nullif(trim(coalesce(p_action,'')),'');
begin
  select * into v_actor from public.business_members
  where business_id=p_business_id and user_id=p_actor_user_id and active=true;
  if not found then raise exception 'Active organisation membership required'; end if;

  select * into v_member from public.business_members
  where id=p_membership_id and business_id=p_business_id
  for update;
  if not found then raise exception 'Membership not found'; end if;
  if v_member.user_id=p_actor_user_id then raise exception 'You cannot change your own organisation membership'; end if;

  if v_member.role='owner' or exists(
    select 1 from public.business_roles where id=v_member.role_id and business_id=p_business_id and system_key='owner'
  ) then raise exception 'Ownership is protected'; end if;

  if v_action is not null and v_action not in ('suspend','reactivate','remove','restore') then
    raise exception 'Invalid membership lifecycle action';
  end if;

  if v_role_changed then
    select * into v_target_role from public.business_roles
    where id=p_role_id and business_id=p_business_id and is_assignable=true and archived_at is null
    for share;
    if not found or v_target_role.system_key='owner' then raise exception 'Role is unavailable'; end if;
    if exists(select 1 from public.business_role_permissions
      where role_id=p_role_id and permission_key in ('business.delete','team.owner_transfer','team.manage_roles')) then
      raise exception 'Role contains a protected permission';
    end if;
    if v_actor.role <> 'owner' and exists(
      select 1 from public.business_role_permissions requested
      where requested.role_id=p_role_id
        and not exists(
          select 1 from public.business_role_permissions allowed
          where allowed.role_id=v_actor.role_id and allowed.permission_key=requested.permission_key
        )
        and coalesce((v_actor.permission_overrides->>requested.permission_key)::boolean,false) is not true
        and coalesce((v_actor.permissions->>requested.permission_key)::boolean,false) is not true
    ) then raise exception 'You cannot grant permissions you do not have'; end if;

    update public.business_members
    set role_id=p_role_id,permission_overrides='{}'::jsonb,permissions='{}'::jsonb,updated_at=v_now
    where id=p_membership_id and business_id=p_business_id;
    insert into public.business_audit_logs(business_id,actor_user_id,action,target_type,target_id,details)
    values(p_business_id,p_actor_user_id,'team.member_role_changed','business_member',p_membership_id::text,
      jsonb_build_object('member_user_id',v_member.user_id,'previous_role_id',v_member.role_id,'new_role_id',p_role_id,'new_role_name',v_target_role.name));
  end if;

  if v_action is not null then
    if v_action in ('suspend','remove') and v_member.removed_at is not null then
      raise exception 'Restore this membership before changing its access state';
    end if;
    if v_action='restore' and v_member.removed_at is null then
      raise exception 'Membership has not been removed';
    end if;
    if v_action='suspend' then
      update public.business_members set active=false,suspended_at=v_now,suspended_by=p_actor_user_id,updated_at=v_now
      where id=p_membership_id and business_id=p_business_id;
    elsif v_action='reactivate' then
      if v_member.removed_at is not null then raise exception 'Restore this membership before reactivating it'; end if;
      update public.business_members set active=true,suspended_at=null,suspended_by=null,updated_at=v_now
      where id=p_membership_id and business_id=p_business_id;
    elsif v_action='remove' then
      update public.business_members set active=false,removed_at=v_now,removed_by=p_actor_user_id,
        suspended_at=null,suspended_by=null,updated_at=v_now
      where id=p_membership_id and business_id=p_business_id;
    elsif v_action='restore' then
      update public.business_members set active=true,removed_at=null,removed_by=null,
        suspended_at=null,suspended_by=null,updated_at=v_now
      where id=p_membership_id and business_id=p_business_id;
    end if;

    select legacy_staff_profile_id into v_legacy_staff_id from public.business_member_profiles
    where membership_id=p_membership_id and business_id=p_business_id;
    if v_legacy_staff_id is not null then
      update public.staff_profiles
      set active=(v_action in ('reactivate','restore')),
          removed_at=case when v_action='remove' then v_now when v_action='restore' then null else removed_at end,
          removed_by=case when v_action='remove' then p_actor_user_id when v_action='restore' then null else removed_by end,
          updated_at=v_now
      where id=v_legacy_staff_id and business_id=p_business_id;
      if v_action in ('suspend','remove') then
        update public.staff_qr_codes set active=false,updated_at=v_now
        where business_id=p_business_id and staff_id=v_legacy_staff_id;
      end if;
    end if;

    insert into public.business_audit_logs(business_id,actor_user_id,action,target_type,target_id,details)
    values(p_business_id,p_actor_user_id,'team.member_'||case v_action when 'suspend' then 'suspended' when 'reactivate' then 'reactivated' when 'remove' then 'removed' else 'restored' end,
      'business_member',p_membership_id::text,jsonb_build_object('member_user_id',v_member.user_id));
  end if;

  if p_profile_patch is not null and p_profile_patch <> '{}'::jsonb then
    if p_profile_patch ? 'display_name' and length(trim(coalesce(p_profile_patch->>'display_name',''))) < 2 then
      raise exception 'Display name must contain at least two characters';
    end if;
    if p_profile_patch ? 'business_location_id' and nullif(p_profile_patch->>'business_location_id','') is not null
       and not exists(select 1 from public.business_locations where id=(p_profile_patch->>'business_location_id')::uuid
         and business_id=p_business_id and active=true) then
      raise exception 'Location must belong to this organisation and be active';
    end if;
    update public.business_member_profiles
    set display_name=case when p_profile_patch ? 'display_name' then trim(p_profile_patch->>'display_name') else display_name end,
        phone=case when p_profile_patch ? 'phone' then nullif(trim(p_profile_patch->>'phone'),'') else phone end,
        job_title=case when p_profile_patch ? 'job_title' then nullif(trim(p_profile_patch->>'job_title'),'') else job_title end,
        department=case when p_profile_patch ? 'department' then nullif(trim(p_profile_patch->>'department'),'') else department end,
        business_location_id=case when p_profile_patch ? 'business_location_id' then nullif(p_profile_patch->>'business_location_id','')::uuid else business_location_id end,
        updated_at=v_now
    where membership_id=p_membership_id and business_id=p_business_id;
    if not found then raise exception 'Member profile not found'; end if;

    select legacy_staff_profile_id into v_legacy_staff_id from public.business_member_profiles
    where membership_id=p_membership_id and business_id=p_business_id;
    if v_legacy_staff_id is not null then
      update public.staff_profiles set
        display_name=case when p_profile_patch ? 'display_name' then trim(p_profile_patch->>'display_name') else display_name end,
        phone=case when p_profile_patch ? 'phone' then nullif(trim(p_profile_patch->>'phone'),'') else phone end,
        job_title=case when p_profile_patch ? 'job_title' then nullif(trim(p_profile_patch->>'job_title'),'') else job_title end,
        business_location_id=case when p_profile_patch ? 'business_location_id' then nullif(p_profile_patch->>'business_location_id','')::uuid else business_location_id end,
        updated_at=v_now
      where id=v_legacy_staff_id and business_id=p_business_id;
    end if;
    insert into public.business_audit_logs(business_id,actor_user_id,action,target_type,target_id,details)
    values(p_business_id,p_actor_user_id,'team.member_profile_updated','business_member',p_membership_id::text,
      jsonb_build_object('fields',jsonb_build_array(
        case when p_profile_patch ? 'display_name' then 'display_name' else null end,
        case when p_profile_patch ? 'phone' then 'phone' else null end,
        case when p_profile_patch ? 'job_title' then 'job_title' else null end,
        case when p_profile_patch ? 'department' then 'department' else null end,
        case when p_profile_patch ? 'business_location_id' then 'business_location_id' else null end
      )));
  end if;

  return jsonb_build_object('ok',true,'membershipId',p_membership_id);
end;
$function$

REVOKE ALL ON FUNCTION public.quickpay_manage_business_membership(uuid,uuid,uuid,uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quickpay_manage_business_membership(uuid,uuid,uuid,uuid,text,jsonb) TO service_role;

