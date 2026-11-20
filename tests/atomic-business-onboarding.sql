-- Rollback-only integration test for atomic business workspace onboarding.
-- Uses an existing Auth user but removes all synthetic business rows on rollback.

begin;

do $test$
declare
  v_owner uuid;
  v_payload jsonb;
  v_business_id uuid;
  v_owner_membership bigint;
  v_tax bigint;
  v_location bigint;
  v_audit bigint;
begin
  select id into v_owner from auth.users order by created_at asc limit 1;
  if v_owner is null then
    raise exception 'No existing Auth user is available for the rollback-only onboarding test';
  end if;

  v_payload := public.quickpay_create_business_workspace(
    v_owner,
    'QuickPay Foundation Test',
    'QuickPay Foundation Test Ltd',
    'limited_company',
    'Software testing',
    null,
    'https://example.invalid',
    'foundation-test@example.invalid',
    null,
    'foundation-test-' || replace(gen_random_uuid()::text, '-', ''),
    '1 Test Street',
    null,
    'Birmingham',
    'B1 1AA'
  );

  v_business_id := (v_payload->>'id')::uuid;
  if v_business_id is null or v_payload->>'role' <> 'owner' or v_payload->>'status' <> 'setup' then
    raise exception 'Onboarding RPC returned an invalid business payload';
  end if;

  select count(*) into v_owner_membership from public.business_members
    where business_id=v_business_id and user_id=v_owner and role='owner' and active=true;
  select count(*) into v_tax from public.business_tax_settings
    where business_id=v_business_id and tax_country_code='GB';
  select count(*) into v_location from public.business_locations
    where business_id=v_business_id and name='Main location' and is_default=true and active=true;
  select count(*) into v_audit from public.business_audit_logs
    where business_id=v_business_id and actor_user_id=v_owner and action='business.created';

  if v_owner_membership <> 1 or v_tax <> 1 or v_location <> 1 or v_audit <> 1 then
    raise exception 'Business, membership, tax, default location and audit rows were not created together';
  end if;
end
$test$;

rollback;
