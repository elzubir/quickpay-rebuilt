-- QuickPay reliability remediation: request throttling, aggregate reporting,
-- atomic default-location changes, and consistent invoice totals.

create table if not exists public.quickpay_public_request_attempts (
  id bigint generated always as identity primary key,
  scope text not null check (length(scope) between 1 and 50),
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists quickpay_public_request_attempts_scope_ip_time_idx
  on public.quickpay_public_request_attempts(scope, ip_hash, attempted_at desc);
alter table public.quickpay_public_request_attempts enable row level security;
revoke all on public.quickpay_public_request_attempts from public, anon, authenticated;
grant all on public.quickpay_public_request_attempts to service_role;

create sequence if not exists public.quickpay_public_request_cleanup_seq;
grant usage, select on sequence public.quickpay_public_request_cleanup_seq to service_role;

create or replace function public.quickpay_allow_public_request(
  p_scope text,
  p_ip_hash text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
  v_tick bigint;
begin
  if p_scope is null or length(p_scope) < 1 or length(p_scope) > 50
     or p_ip_hash is null or length(p_ip_hash) <> 64
     or p_limit is null or p_limit < 1 or p_limit > 1000
     or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Invalid rate-limit parameters';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_scope || ':' || p_ip_hash, 0)
  );

  insert into public.quickpay_public_request_attempts(scope, ip_hash)
  values (p_scope, p_ip_hash);

  select count(*)::integer into v_count
  from public.quickpay_public_request_attempts
  where scope = p_scope
    and ip_hash = p_ip_hash
    and attempted_at >= pg_catalog.now() - pg_catalog.make_interval(secs => p_window_seconds);

  v_tick := pg_catalog.nextval('public.quickpay_public_request_cleanup_seq');
  if pg_catalog.mod(v_tick, 100) = 0 then
    delete from public.quickpay_public_request_attempts
    where attempted_at < pg_catalog.now() - interval '1 day';
  end if;

  return v_count <= p_limit;
end;
$$;
revoke all on function public.quickpay_allow_public_request(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.quickpay_allow_public_request(text, text, integer, integer)
  to service_role;

create or replace function public.quickpay_fundraise_summary()
returns table (raised_pence bigint, supporters bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    coalesce(sum(greatest(amount_pence - refunded_pence, 0)), 0)::bigint,
    count(*) filter (where status in ('paid', 'partially_refunded'))::bigint
  from public.fundraising_contributions;
$$;
revoke all on function public.quickpay_fundraise_summary() from public, anon, authenticated;
grant execute on function public.quickpay_fundraise_summary() to service_role;

create or replace function public.quickpay_set_default_business_location(
  p_business_id uuid,
  p_location_id uuid,
  p_actor_user_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('business_default_location:' || p_business_id::text, 0)
  );

  if not exists (
    select 1 from public.business_locations
    where id = p_location_id and business_id = p_business_id and active = true
  ) then
    raise exception 'Choose an active location in this business';
  end if;

  update public.business_locations
  set is_default = false, updated_at = pg_catalog.now()
  where business_id = p_business_id and is_default = true and id <> p_location_id;

  update public.business_locations
  set is_default = true, updated_at = pg_catalog.now()
  where id = p_location_id and business_id = p_business_id and active = true;

  insert into public.business_audit_logs(
    business_id, actor_user_id, action, target_type, target_id, details
  ) values (
    p_business_id, p_actor_user_id, 'location.default_changed',
    'location', p_location_id::text, '{}'::jsonb
  );
end;
$$;
revoke all on function public.quickpay_set_default_business_location(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.quickpay_set_default_business_location(uuid, uuid, uuid)
  to service_role;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'business_invoices_total_equals_subtotal_plus_tax'
      and conrelid = 'public.business_invoices'::regclass
  ) then
    alter table public.business_invoices
      add constraint business_invoices_total_equals_subtotal_plus_tax
      check (total_amount_pence = subtotal_pence + tax_amount_pence) not valid;
  end if;
end;
$$;
