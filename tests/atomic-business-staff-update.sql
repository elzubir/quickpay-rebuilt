-- Rollback-only integration test for atomic staff profile changes.
-- Uses a real current business/staff pair and a synthetic device row, then rolls
-- every test mutation back so no lasting account or session changes are made.

begin;

do $test$
declare
  v_business_id uuid;
  v_actor_id uuid;
  v_staff_id uuid;
  v_original_name text;
  v_session_hash text;
  v_result jsonb;
  v_count integer;
  v_message text;
  v_now timestamptz := pg_catalog.now();
begin
  select b.id, m.user_id, sp.id, sp.display_name
    into v_business_id, v_actor_id, v_staff_id, v_original_name
  from public.businesses b
  join public.business_members m on m.business_id=b.id and m.active=true and m.role='owner'
  join public.staff_profiles sp on sp.business_id=b.id and sp.role='staff' and sp.active=true
  limit 1;

  if v_business_id is null or v_actor_id is null or v_staff_id is null then
    raise exception 'A test owner, business and active staff record are required';
  end if;

  v_session_hash := pg_catalog.md5(gen_random_uuid()::text) || pg_catalog.md5(gen_random_uuid()::text);
  insert into public.quickpay_staff_sessions (
    staff_profile_id, business_id, token_hash, device_label, remember_device,
    pin_updated_at, idle_expires_at, absolute_expires_at
  ) values (
    v_staff_id, v_business_id, v_session_hash, 'Rollback-only RPC test', false,
    v_now, v_now + interval '30 minutes', v_now + interval '2 hours'
  );

  v_result := public.quickpay_update_business_staff(
    v_business_id, v_staff_id, v_actor_id,
    pg_catalog.jsonb_build_object(
      'active', false,
      'removed_at', v_now::text,
      'removed_by', v_actor_id::text,
      'pin_hash', null,
      'pin_digest', null,
      'pin_updated_at', v_now::text,
      'updated_at', v_now::text
    ),
    'staff.removed'
  );

  if v_result->>'active' <> 'false' or v_result->>'removed_at' is null then
    raise exception 'Staff removal did not update the profile';
  end if;

  select count(*) into v_count from public.quickpay_staff_sessions
  where token_hash=v_session_hash and revoked_reason='staff_removed' and revoked_at is not null;
  if v_count <> 1 then raise exception 'Staff removal did not revoke the remembered session'; end if;

  select count(*) into v_count from public.staff_qr_codes
  where staff_id=v_staff_id and business_id=v_business_id and active=false;
  if v_count < 1 then raise exception 'Staff removal did not deactivate the QR code'; end if;

  v_result := public.quickpay_update_business_staff(
    v_business_id, v_staff_id, v_actor_id,
    pg_catalog.jsonb_build_object(
      'active', true,
      'removed_at', null,
      'removed_by', null,
      'pin_hash', 'scrypt:dGVzdA:dGVzdA',
      'pin_digest', pg_catalog.repeat('a',64),
      'pin_updated_at', (v_now + interval '1 second')::text,
      'updated_at', (v_now + interval '1 second')::text
    ),
    'staff.restored'
  );

  if v_result->>'active' <> 'true' or v_result->>'removed_at' is not null then
    raise exception 'Staff restoration did not update the profile';
  end if;

  select count(*) into v_count from public.staff_qr_codes
  where staff_id=v_staff_id and business_id=v_business_id and active=true;
  if v_count < 1 then raise exception 'Staff restoration did not reactivate the QR code'; end if;

  select count(*) into v_count from public.business_audit_logs
  where business_id=v_business_id and target_id=v_staff_id::text
    and action in ('staff.removed','staff.restored')
    and details->>'source'='business_team';
  if v_count < 2 then raise exception 'Staff changes did not create audit records'; end if;

  begin
    perform public.quickpay_update_business_staff(
      v_business_id, v_staff_id, gen_random_uuid(),
      pg_catalog.jsonb_build_object('display_name', v_original_name),
      'staff.updated'
    );
    raise exception 'Expected an unauthorised actor to be rejected';
  exception when others then
    get stacked diagnostics v_message = message_text;
    if v_message = 'Expected an unauthorised actor to be rejected' then raise; end if;
    if v_message not like 'Actor is not authorised%' then
      raise exception 'Unexpected rejection result: %', v_message;
    end if;
  end;
end
$test$;

rollback;
