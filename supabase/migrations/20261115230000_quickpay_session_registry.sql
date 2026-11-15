-- QuickPay device/session registry.
-- Access is server-only through the service-role client. No browser role receives table privileges.

create table if not exists public.quickpay_business_sessions (
  id uuid primary key default gen_random_uuid(),
  auth_session_id uuid not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_label text not null default 'Unknown browser',
  user_agent_hash text,
  remember_device boolean not null default true,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  idle_expires_at timestamptz not null,
  absolute_expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_reason text
);

create index if not exists quickpay_business_sessions_user_idx
  on public.quickpay_business_sessions(user_id, last_seen_at desc);
create index if not exists quickpay_business_sessions_expiry_idx
  on public.quickpay_business_sessions(absolute_expires_at)
  where revoked_at is null;

create table if not exists public.quickpay_staff_sessions (
  id uuid primary key default gen_random_uuid(),
  staff_profile_id uuid not null references public.staff_profiles(id) on delete cascade,
  business_id uuid references public.businesses(id) on delete cascade,
  token_hash text not null unique,
  device_label text not null default 'Unknown browser',
  user_agent_hash text,
  remember_device boolean not null default false,
  pin_updated_at timestamptz,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  idle_expires_at timestamptz not null,
  absolute_expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_reason text
);

create index if not exists quickpay_staff_sessions_profile_idx
  on public.quickpay_staff_sessions(staff_profile_id, last_seen_at desc);
create index if not exists quickpay_staff_sessions_expiry_idx
  on public.quickpay_staff_sessions(absolute_expires_at)
  where revoked_at is null;

alter table public.quickpay_business_sessions enable row level security;
alter table public.quickpay_staff_sessions enable row level security;
revoke all on public.quickpay_business_sessions, public.quickpay_staff_sessions
  from anon, authenticated;
grant all on public.quickpay_business_sessions, public.quickpay_staff_sessions
  to service_role;

-- Add an identifier hash to the existing IP-based PIN attempt log.
alter table public.staff_pin_login_attempts
  add column if not exists identifier_hash text;

create index if not exists staff_pin_login_attempts_identifier_time_idx
  on public.staff_pin_login_attempts(identifier_hash, attempted_at desc);

-- Serialize attempts per IP and account identifier to prevent easy parallel-request bypass.
create or replace function public.quickpay_record_staff_pin_attempt(
  p_ip_hash text,
  p_identifier_hash text
)
returns table(ip_attempts integer, identifier_attempts integer, allowed boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ip_count integer;
  v_identifier_count integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ip:' || p_ip_hash, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('identifier:' || p_identifier_hash, 0));

  insert into public.staff_pin_login_attempts(ip_hash, identifier_hash)
  values (p_ip_hash, p_identifier_hash);

  select count(*)::integer into v_ip_count
  from public.staff_pin_login_attempts
  where ip_hash = p_ip_hash
    and attempted_at >= now() - interval '15 minutes';

  select count(*)::integer into v_identifier_count
  from public.staff_pin_login_attempts
  where identifier_hash = p_identifier_hash
    and attempted_at >= now() - interval '15 minutes';

  return query select v_ip_count, v_identifier_count,
    (v_ip_count <= 10 and v_identifier_count <= 8);
end;
$$;

revoke all on function public.quickpay_record_staff_pin_attempt(text, text) from public, anon, authenticated;
grant execute on function public.quickpay_record_staff_pin_attempt(text, text) to service_role;
