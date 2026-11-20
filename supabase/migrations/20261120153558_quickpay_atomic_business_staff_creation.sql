-- Create a business staff profile, public QR and audit entry atomically.
-- The calling route must create the Supabase Auth user first and delete it if this RPC fails.

create or replace function public.quickpay_create_business_staff(
  p_business_id uuid,
  p_staff_user_id uuid,
  p_actor_user_id uuid,
  p_username text,
  p_email text,
  p_display_name text,
  p_phone text,
  p_job_title text,
  p_location_id uuid,
  p_pin_hash text,
  p_pin_digest text,
  p_public_token text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_staff public.staff_profiles%rowtype;
  v_qr public.staff_qr_codes%rowtype;
  v_business_status text;
  v_actor_role text;
  v_actor_permissions jsonb;
begin
  if p_business_id is null or p_staff_user_id is null or p_actor_user_id is null then
    raise exception 'Business, staff and actor identities are required';
  end if;

  select status into v_business_status
  from public.businesses
  where id=p_business_id;
  if not found or v_business_status='suspended' then
    raise exception 'Business workspace is not available';
  end if;

  select role, permissions into v_actor_role, v_actor_permissions
  from public.business_members
  where business_id=p_business_id and user_id=p_actor_user_id and active=true;
  if not found or not (
    v_actor_role in ('owner','admin')
    or (v_actor_role='manager' and coalesce(v_actor_permissions->>'team.manage','false')='true')
  ) then
    raise exception 'Actor is not authorised to manage this business team';
  end if;

  if p_username is null or p_username !~ '^staff-[a-f0-9]{10}$' then
    raise exception 'Invalid staff login identifier';
  end if;
  if p_display_name is null or length(btrim(p_display_name)) not between 2 and 100 then
    raise exception 'Staff display name must contain 2 to 100 characters';
  end if;
  if p_email is not null and (
    length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  ) then
    raise exception 'Invalid staff email address';
  end if;
  if p_phone is not null and length(p_phone)>40 then
    raise exception 'Staff phone is too long';
  end if;
  if p_job_title is not null and length(p_job_title)>80 then
    raise exception 'Staff job title is too long';
  end if;
  if p_pin_hash is null or p_pin_hash !~ '^scrypt:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$'
     or p_pin_digest is null or p_pin_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid staff passcode material';
  end if;
  if p_public_token is null or p_public_token !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid staff QR token';
  end if;
  if p_location_id is not null and not exists (
    select 1 from public.business_locations
    where id=p_location_id and business_id=p_business_id and active=true
  ) then
    raise exception 'Staff location must be active and belong to this business';
  end if;

  insert into public.staff_profiles (
    id, username, email, display_name, phone, job_title,
    role, active, business_id, business_location_id, pin_hash, pin_digest
  ) values (
    p_staff_user_id, p_username, nullif(lower(btrim(coalesce(p_email,''))), ''),
    btrim(p_display_name), nullif(btrim(coalesce(p_phone,'')), ''),
    nullif(btrim(coalesce(p_job_title,'')), ''),
    'staff', true, p_business_id, p_location_id, p_pin_hash, p_pin_digest
  )
  returning * into v_staff;

  insert into public.staff_qr_codes (business_id, staff_id, public_token, active)
  values (p_business_id, p_staff_user_id, p_public_token, true)
  returning * into v_qr;

  insert into public.business_audit_logs (
    business_id, actor_user_id, action, target_type, target_id, details
  ) values (
    p_business_id, p_actor_user_id, 'staff.created', 'staff', p_staff_user_id::text,
    jsonb_build_object('username', p_username, 'source', 'business_team')
  );

  return jsonb_build_object(
    'staff', jsonb_build_object(
      'id', v_staff.id,
      'username', v_staff.username,
      'display_name', v_staff.display_name,
      'email', v_staff.email,
      'phone', v_staff.phone,
      'job_title', v_staff.job_title,
      'business_location_id', v_staff.business_location_id,
      'active', v_staff.active,
      'qr', jsonb_build_object('public_token', v_qr.public_token, 'active', v_qr.active)
    )
  );
end;
$function$;

revoke all on function public.quickpay_create_business_staff(
  uuid,uuid,uuid,text,text,text,text,text,uuid,text,text,text
) from public, anon, authenticated;
grant execute on function public.quickpay_create_business_staff(
  uuid,uuid,uuid,text,text,text,text,text,uuid,text,text,text
) to service_role;

comment on function public.quickpay_create_business_staff(
  uuid,uuid,uuid,text,text,text,text,text,uuid,text,text,text
) is 'Creates the staff profile, active public QR and business audit record atomically; verifies the actor has team.manage authority. Service-role only.';
