-- Atomic custom role creation and permission-ceiling enforcement.
CREATE OR REPLACE FUNCTION public.quickpay_create_business_role(p_business_id uuid, p_actor_user_id uuid, p_name text, p_description text, p_permission_keys text[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_role_id uuid;
  v_keys text[] := coalesce(p_permission_keys,array[]::text[]);
  v_actor public.business_members%rowtype;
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

  insert into public.business_roles(business_id,name,description,created_by,is_system,is_assignable)
  values(p_business_id,trim(p_name),trim(coalesce(p_description,'')),p_actor_user_id,false,true)
  returning id into v_role_id;

  insert into public.business_role_permissions(role_id,permission_key)
  select v_role_id,key from (select distinct unnest(v_keys) as key) keys;

  insert into public.business_audit_logs(business_id,actor_user_id,action,target_type,target_id,details)
  values(p_business_id,p_actor_user_id,'team.role_created','business_role',v_role_id::text,
    jsonb_build_object('name',trim(p_name),'permission_count',cardinality(v_keys)));

  return v_role_id;
end;
$function$

REVOKE ALL ON FUNCTION public.quickpay_create_business_role(uuid,uuid,text,text,text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quickpay_create_business_role(uuid,uuid,text,text,text[]) TO service_role;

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

