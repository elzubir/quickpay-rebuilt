-- QuickPay schema for a fresh Supabase project. The PIN-auth migration also upgrades the existing QuickPay schema safely.
create extension if not exists pgcrypto;

create table if not exists public.staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username = lower(username) and username ~ '^[a-z0-9._-]{3,32}$'),
  email text,
  display_name text not null check (length(trim(display_name)) between 1 and 100),
  role text not null default 'staff' check (role in ('owner', 'admin', 'staff')),
  active boolean not null default true,
  pin_hash text,
  pin_digest text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.staff_profiles add column if not exists email text;
alter table public.staff_profiles add column if not exists display_name text;
alter table public.staff_profiles add column if not exists pin_hash text;
alter table public.staff_profiles add column if not exists pin_digest text;
create unique index if not exists staff_profiles_pin_digest_unique on public.staff_profiles(pin_digest) where pin_digest is not null;
create unique index if not exists staff_profiles_email_lower_unique on public.staff_profiles (lower(email)) where email is not null;

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  stripe_session_id text not null unique,
  stripe_payment_intent_id text,
  amount_pence bigint not null check (amount_pence > 0),
  currency text not null default 'gbp' check (currency = 'gbp'),
  status text not null check (status in ('paid', 'refunded', 'payment_failed')),
  reference text,
  staff_id uuid references public.staff_profiles(id) on delete set null,
  customer_email text,
  refunded_pence bigint not null default 0 check (refunded_pence >= 0),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.payment_transactions add column if not exists customer_email text;
alter table public.payment_transactions add column if not exists refunded_pence bigint not null default 0;
alter table public.payment_transactions add column if not exists updated_at timestamptz not null default now();
create index if not exists payment_transactions_paid_at_idx on public.payment_transactions(paid_at desc);
create index if not exists payment_transactions_customer_email_idx on public.payment_transactions (lower(customer_email));
create index if not exists payment_transactions_staff_id_idx on public.payment_transactions(staff_id);

create table if not exists public.qr_scans (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid references public.staff_profiles(id) on delete cascade,
  scanned_at timestamptz not null default now()
);

create table if not exists public.staff_pin_login_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists staff_pin_login_attempts_ip_time_idx on public.staff_pin_login_attempts(ip_hash, attempted_at desc);

alter table public.staff_profiles enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.qr_scans enable row level security;
alter table public.staff_pin_login_attempts enable row level security;
revoke all on public.staff_profiles, public.payment_transactions, public.qr_scans, public.staff_pin_login_attempts from anon, authenticated;

create or replace function public.quickpay_payment_summary()
returns table (paid_count bigint, paid_total_pence bigint, today_total_pence bigint, refunded_total_pence bigint)
language sql security definer set search_path = public as $$
  select count(*) filter (where status = 'paid'),
         coalesce(sum(amount_pence - refunded_pence) filter (where status = 'paid'),0),
         coalesce(sum(amount_pence - refunded_pence) filter (where status = 'paid' and paid_at >= date_trunc('day', now())),0),
         coalesce(sum(refunded_pence),0)
  from public.payment_transactions;
$$;
revoke all on function public.quickpay_payment_summary() from public, anon, authenticated;


-- Independent Barcelona football fundraiser; rows are written only by the signature-verified Stripe webhook.
create table if not exists public.fundraising_contributions (
  id uuid primary key default gen_random_uuid(),
  stripe_session_id text not null unique,
  stripe_payment_intent_id text unique,
  amount_pence bigint not null check (amount_pence > 0),
  currency text not null default 'gbp' check (currency = 'gbp'),
  status text not null default 'paid' check (status in ('paid', 'partially_refunded', 'refunded')),
  supporter_name text,
  supporter_email text not null,
  supporter_message text,
  anonymous boolean not null default false,
  refunded_pence bigint not null default 0 check (refunded_pence >= 0 and refunded_pence <= amount_pence),
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fundraising_contributions_paid_at_idx on public.fundraising_contributions(paid_at desc);
create index if not exists fundraising_contributions_status_idx on public.fundraising_contributions(status);
alter table public.fundraising_contributions enable row level security;
revoke all on public.fundraising_contributions from anon, authenticated;
