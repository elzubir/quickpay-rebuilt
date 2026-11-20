-- Apply business-team profile changes, session revocation, QR activation and audit
-- as one transaction. The route still validates and hashes credentials, while
-- this RPC re-checks tenant membership and team-management permission.

create or replace function public.quickpay_update_business_staff(
  p_business_id uuid,
  p_staff_id uuid,
  p_actor_user_id uuid,
  p_patch jsonb,
  p_action text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_business_status text;
  v_actor_role text;
  v_actor_permissions jsonb;
  v_staff public.staff_profiles%rowtype;
  v_updated public.staff_profiles%rowtype;
  v_fields jsonb;
begin
  if p_business_id is null or p_staff_id is null or p_actor_user_id is null
     or p_patch is null or pg_catalog.jsonb_typeof(p_patch) <> 'object'
     or p_patch = '{}'::jsonb then
    raise exception 'Invalid staff update request';
  end if;

  if p_action not in ('staff.updated','staff.removed','staff.restored','staff.passcode_reset') then
    raise exception 'Invalid staff audit action';
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_object_keys(p_patch) as supplied(key)
    where supplied.key not in (
      'display_name','email','phone','job_title','business_location_id',
      'active','removed_at','removed_by','pin_hash','pin_digest',
      'pin_updated_at','updated_at'
    )
  ) then
    raise exception 'Staff update contains unsupported fields';
  end if;

  select b.status into v_business_status
  from public.businesses b
  where b.id = p_business_id
  for update;

  if not found or v_business_status = 'suspended' then
    raise exception 'Business workspace is not available';
  end if;

  select m.role, m.permissions
  into v_actor_role, v_actor_permissions
  from public.business_members m
  where m.business_id = p_business_id
    and m.user_id = p_actor_user_id
    and m.active = true
  for share;

  if not found or not (
    v_actor_role in ('owner','admin')
    or (v_actor_role = 'manager' and coalesce(v_actor_permissions->>'team.manage','false') = 'true')
  ) then
    raise exception 'Actor is not authorised to manage this business team';
  end if;

  select sp.* into v_staff
  from public.staff_profiles sp
  where sp.id = p_staff_id
    and sp.business_id = p_business_id
    and sp.role = 'staff'
  for update;

  if not found then
    raise exception 'Staff member not found in this business';
  end if;

  if p_patch ? 'display_name' and (
    pg_catalog.jsonb_typeof(p_patch->'display_name') <> 'string'
    or pg_catalog.length(pg_catalog.btrim(p_patch->>'display_name')) not between 2 and 100
  ) then
    raise exception 'Invalid staff display name';
  end if;

  if p_patch ? 'email' and p_patch->'email' <> 'null'::jsonb and (
    pg_catalog.jsonb_typeof(p_patch->'email') <> 'string'
    or pg_catalog.length(p_patch->>'email') > 254
    or (p_patch->>'email') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  ) then
    raise exception 'Invalid staff email address';
  end if;

  if p_patch ? 'phone' and p_patch->'phone' <> 'null'::jsonb and (
    pg_catalog.jsonb_typeof(p_patch->'phone') <> 'string'
    or pg_catalog.length(p_patch->>'phone') > 40
  ) then
    raise exception 'Invalid staff phone number';
  end if;

  if p_patch ? 'job_title' and p_patch->'job_title' <> 'null'::jsonb and (
    pg_catalog.jsonb_typeof(p_patch->'job_title') <> 'string'
    or pg_catalog.length(p_patch->>'job_title') > 80
  ) then
    raise exception 'Invalid staff job title';
  end if;

  if p_patch ? 'active' and pg_catalog.jsonb_typeof(p_patch->'active') <> 'boolean' then
    raise exception 'Invalid staff access status';
  end if;

  if p_patch ? 'business_location_id' and p_patch->'business_location_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_patch->'business_location_id') <> 'string'
       or (p_patch->>'business_location_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
       or not exists (
         select 1 from public.business_locations l
         where l.id = (p_patch->>'business_location_id')::uuid
           and l.business_id = p_business_id and l.active = true
       ) then
      raise exception 'Staff location must be active and belong to this business';
    end if;
  end if;

  if (p_patch ? 'pin_hash') <> (p_patch ? 'pin_digest') then
    raise exception 'Passcode hash and digest must be updated together';
  end if;

  if p_patch ? 'pin_hash' then
    if p_patch->'pin_hash' = 'null'::jsonb or p_patch->'pin_digest' = 'null'::jsonb then
      if p_patch->'pin_hash' <> 'null'::jsonb or p_patch->'pin_digest' <> 'null'::jsonb then
        raise exception 'Passcode hash and digest must both be present or both be cleared';
      end if;
    elsif pg_catalog.jsonb_typeof(p_patch->'pin_hash') <> 'string'
       or (p_patch->>'pin_hash') !~ '^scrypt:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$'
       or pg_catalog.jsonb_typeof(p_patch->'pin_digest') <> 'string'
       or (p_patch->>'pin_digest') !~ '^[a-f0-9]{64}$' then
      raise exception 'Invalid passcode hash material';
    end if;
    if not (p_patch ? 'pin_updated_at') then
      raise exception 'Passcode changes must update the credential version';
    end if;
  end if;

  update public.staff_profiles sp
  set
    display_name = case when p_patch ? 'display_name' then pg_catalog.btrim(p_patch->>'display_name') else sp.display_name end,
    email = case when p_patch ? 'email' then nullif(pg_catalog.lower(pg_catalog.btrim(coalesce(p_patch->>'email',''))),'') else sp.email end,
    phone = case when p_patch ? 'phone' then nullif(pg_catalog.btrim(coalesce(p_patch->>'phone','')),'') else sp.phone end,
    job_title = case when p_patch ? 'job_title' then nullif(pg_catalog.btrim(coalesce(p_patch->>'job_title','')),'') else sp.job_title end,
    business_location_id = case when p_patch ? 'business_location_id' then nullif(p_patch->>'business_location_id','')::uuid else sp.business_location_id end,
    active = case when p_patch ? 'active' then (p_patch->>'active')::boolean else sp.active end,
    removed_at = case when p_patch ? 'removed_at' then nullif(p_patch->>'removed_at','')::timestamptz else sp.removed_at end,
    removed_by = case when p_patch ? 'removed_by' then nullif(p_patch->>'removed_by','')::uuid else sp.removed_by end,
    pin_hash = case when p_patch ? 'pin_hash' then p_patch->>'pin_hash' else sp.pin_hash end,
    pin_digest = case when p_patch ? 'pin_digest' then p_patch->>'pin_digest' else sp.pin_digest end,
    pin_updated_at = case when p_patch ? 'pin_updated_at' then (p_patch->>'pin_updated_at')::timestamptz else sp.pin_updated_at end,
    updated_at = case when p_patch ? 'updated_at' then (p_patch->>'updated_at')::timestamptz else pg_catalog.now() end
  where sp.id = p_staff_id and sp.business_id = p_business_id and sp.role = 'staff'
  returning sp.* into v_updated;

  if not found then
    raise exception 'Staff member could not be updated';
  end if;

  if p_patch ? 'active' or p_patch ? 'pin_updated_at' then
    update public.quickpay_staff_sessions
    set revoked_at = pg_catalog.now(),
        revoked_reason = case
          when p_action = 'staff.removed' then 'staff_removed'
          when p_action = 'staff.restored' then 'staff_restored'
          when p_action = 'staff.passcode_reset' then 'passcode_reset'
          else 'staff_access_changed'
        end
    where staff_profile_id = p_staff_id
      and business_id = p_business_id
      and revoked_at is null;
  end if;

  if p_patch ? 'active' then
    update public.staff_qr_codes
    set active = v_updated.active, updated_at = pg_catalog.now()
    where staff_id = p_staff_id and business_id = p_business_id;
  end if;

  select coalesce(pg_catalog.jsonb_agg(supplied.key order by supplied.key), '[]'::jsonb)
  into v_fields
  from pg_catalog.jsonb_object_keys(p_patch) as supplied(key)
  where supplied.key not in ('pin_hash','pin_digest','pin_updated_at','removed_at','removed_by','updated_at');

  insert into public.business_audit_logs (
    business_id, actor_user_id, action, target_type, target_id, details
  ) values (
    p_business_id, p_actor_user_id, p_action, 'staff', p_staff_id::text,
    pg_catalog.jsonb_build_object(
      'fields', v_fields,
      'passcodeChanged', p_patch ? 'pin_hash',
      'source', 'business_team'
    )
  );

  return pg_catalog.jsonb_build_object(
    'id', v_updated.id,
    'username', v_updated.username,
    'display_name', v_updated.display_name,
    'active', v_updated.active,
    'removed_at', v_updated.removed_at
  );
end;
$function$;

revoke all on function public.quickpay_update_business_staff(uuid,uuid,uuid,jsonb,text)
  from public, anon, authenticated;
grant execute on function public.quickpay_update_business_staff(uuid,uuid,uuid,jsonb,text)
  to service_role;

comment on function public.quickpay_update_business_staff(uuid,uuid,uuid,jsonb,text)
  is 'Updates a business staff member with tenant authorization, session revocation, QR status and audit record in one transaction. Service-role only.';
