-- QUICKPAY DATABASE SNAPSHOT — NOT A VERIFIED BLANK-PROJECT BOOTSTRAP.
-- This file is a partial historical snapshot and does not include all tables, columns,
-- functions, indexes, storage settings, or session/webhook migrations in the live project.
-- Do not use it alone to provision a new environment. See README.md and the migration
-- history; a clean-database bootstrap test is still required.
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
  status text not null check (status in ('paid', 'partially_refunded', 'refunded', 'payment_failed')),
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


-- Multi-business platform foundation. Kept in sync with the additive migration.
create extension if not exists pgcrypto;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 120),
  slug text not null unique check (slug = lower(slug) and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status text not null default 'setup' check (status in ('setup', 'active', 'suspended')),
  logo_url text,
  brand_primary_color text not null default '#6B55E8' check (brand_primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  brand_accent_color text not null default '#20B486' check (brand_accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  support_email text,
  support_phone text,
  country_code text not null default 'GB' check (country_code ~ '^[A-Z]{2}$'),
  currency text not null default 'GBP' check (currency = 'GBP'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists businesses_owner_user_id_idx on public.businesses(owner_user_id);
create index if not exists businesses_status_idx on public.businesses(status);

create table if not exists public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'admin', 'manager')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, user_id)
);
create index if not exists business_members_user_id_idx on public.business_members(user_id);
create index if not exists business_members_business_id_idx on public.business_members(business_id);

create table if not exists public.business_locations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  address_line_1 text,
  address_line_2 text,
  city text,
  postcode text,
  country_code text not null default 'GB' check (country_code ~ '^[A-Z]{2}$'),
  is_default boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, name)
);
create index if not exists business_locations_business_id_idx on public.business_locations(business_id);
create unique index if not exists business_locations_one_default_idx on public.business_locations(business_id) where is_default = true;

create table if not exists public.business_provider_accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  provider text not null check (provider in ('stripe')),
  provider_account_id text unique,
  connection_status text not null default 'not_connected' check (connection_status in ('not_connected', 'pending', 'restricted', 'active')),
  details_submitted boolean not null default false,
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  tax_enabled boolean not null default false,
  livemode boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, provider)
);
create index if not exists business_provider_accounts_business_id_idx on public.business_provider_accounts(business_id);

create table if not exists public.business_tax_settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  tax_country_code text not null default 'GB' check (tax_country_code ~ '^[A-Z]{2}$'),
  registration_status text not null default 'not_registered' check (registration_status in ('not_registered', 'pending', 'registered')),
  registration_id_last4 text check (registration_id_last4 is null or registration_id_last4 ~ '^[A-Za-z0-9]{4}$'),
  tax_behavior text not null default 'exclusive' check (tax_behavior in ('exclusive', 'inclusive')),
  tax_provider text not null default 'stripe_tax' check (tax_provider in ('stripe_tax')),
  automatic_tax_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.staff_qr_codes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  staff_id uuid not null references public.staff_profiles(id) on delete cascade,
  public_token text not null unique check (length(public_token) >= 40),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists staff_qr_codes_business_id_idx on public.staff_qr_codes(business_id);
create unique index if not exists staff_qr_codes_one_active_per_staff_idx on public.staff_qr_codes(staff_id) where active = true;

alter table public.staff_profiles
  add column if not exists business_id uuid references public.businesses(id) on delete set null;
create index if not exists staff_profiles_business_id_idx on public.staff_profiles(business_id);

alter table public.payment_transactions
  add column if not exists business_id uuid references public.businesses(id) on delete set null,
  add column if not exists subtotal_pence bigint not null default 0,
  add column if not exists tax_amount_pence bigint not null default 0,
  add column if not exists total_amount_pence bigint not null default 0,
  add column if not exists tax_calculation_id text,
  add column if not exists tax_rate_percent numeric(7,4),
  add column if not exists provider_account_id text;
update public.payment_transactions
set subtotal_pence = amount_pence,
    total_amount_pence = amount_pence
where subtotal_pence = 0 or total_amount_pence = 0;
do $
begin
  if not exists (select 1 from pg_constraint where conname = 'payment_transactions_tax_amount_nonnegative' and conrelid = 'public.payment_transactions'::regclass) then
    alter table public.payment_transactions add constraint payment_transactions_tax_amount_nonnegative check (tax_amount_pence >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'payment_transactions_subtotal_nonnegative' and conrelid = 'public.payment_transactions'::regclass) then
    alter table public.payment_transactions add constraint payment_transactions_subtotal_nonnegative check (subtotal_pence >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'payment_transactions_total_covers_subtotal' and conrelid = 'public.payment_transactions'::regclass) then
    alter table public.payment_transactions add constraint payment_transactions_total_covers_subtotal check (total_amount_pence >= subtotal_pence);
  end if;
end $;
create index if not exists payment_transactions_business_id_idx on public.payment_transactions(business_id, paid_at desc);

alter table public.qr_scans
  add column if not exists business_id uuid references public.businesses(id) on delete set null;
create index if not exists qr_scans_business_id_idx on public.qr_scans(business_id, scanned_at desc);

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.business_locations enable row level security;
alter table public.business_provider_accounts enable row level security;
alter table public.business_tax_settings enable row level security;
alter table public.staff_qr_codes enable row level security;
revoke all on public.businesses, public.business_members, public.business_locations,
  public.business_provider_accounts, public.business_tax_settings, public.staff_qr_codes
  from anon, authenticated;


-- Business operations suite (kept aligned with migration 20261115131054).
alter table public.business_members
  add column if not exists permissions jsonb not null default '{}'::jsonb;
alter table public.business_locations
  add column if not exists phone text,
  add column if not exists email text,
  add column if not exists timezone text not null default 'Europe/London',
  add column if not exists opening_hours jsonb not null default '{}'::jsonb;
alter table public.staff_profiles
  add column if not exists business_location_id uuid references public.business_locations(id) on delete set null,
  add column if not exists pin_updated_at timestamptz;

create table if not exists public.business_products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  description text,
  category text,
  sku text,
  price_pence bigint not null check (price_pence >= 0),
  currency text not null default 'GBP' check (currency = 'GBP'),
  tax_behavior text not null default 'business_default' check (tax_behavior in ('business_default','inclusive','exclusive','no_tax')),
  track_inventory boolean not null default false,
  stock_quantity integer check (stock_quantity is null or stock_quantity >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists business_products_business_sku_unique
  on public.business_products(business_id, lower(sku)) where sku is not null and length(trim(sku)) > 0;
create index if not exists business_products_business_active_idx
  on public.business_products(business_id, active, created_at desc);

create table if not exists public.business_payment_links (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  product_id uuid references public.business_products(id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 160),
  description text,
  amount_mode text not null check (amount_mode in ('fixed','customer_choice')),
  amount_pence bigint check (amount_pence is null or amount_pence > 0),
  minimum_amount_pence bigint check (minimum_amount_pence is null or minimum_amount_pence > 0),
  maximum_amount_pence bigint check (maximum_amount_pence is null or maximum_amount_pence > 0),
  currency text not null default 'GBP' check (currency = 'GBP'),
  public_token text not null unique check (length(public_token) >= 48),
  allow_tips boolean not null default false,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_payment_link_amount_mode_check check (
    (amount_mode = 'fixed' and amount_pence is not null and minimum_amount_pence is null and maximum_amount_pence is null)
    or (amount_mode = 'customer_choice' and amount_pence is null
      and (minimum_amount_pence is null or maximum_amount_pence is null or minimum_amount_pence <= maximum_amount_pence))
  )
);
create index if not exists business_payment_links_business_active_idx
  on public.business_payment_links(business_id, active, created_at desc);

create table if not exists public.business_invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  invoice_number text not null,
  customer_name text not null,
  customer_email text,
  description text,
  line_items jsonb not null default '[]'::jsonb check (jsonb_typeof(line_items) = 'array'),
  subtotal_pence bigint not null default 0 check (subtotal_pence >= 0),
  tax_amount_pence bigint not null default 0 check (tax_amount_pence >= 0),
  total_amount_pence bigint not null default 0 check (total_amount_pence >= subtotal_pence),
  currency text not null default 'GBP' check (currency = 'GBP'),
  status text not null default 'draft' check (status in ('draft','issued','paid','overdue','cancelled')),
  due_date date,
  issued_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, invoice_number)
);
create index if not exists business_invoices_business_status_idx
  on public.business_invoices(business_id, status, created_at desc);

create table if not exists public.business_audit_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists business_audit_logs_business_created_idx
  on public.business_audit_logs(business_id, created_at desc);

alter table public.business_products enable row level security;
alter table public.business_payment_links enable row level security;
alter table public.business_invoices enable row level security;
alter table public.business_audit_logs enable row level security;
revoke all on public.business_products, public.business_payment_links, public.business_invoices, public.business_audit_logs
  from anon, authenticated;

create or replace function public.quickpay_business_financial_summary(p_business_id uuid)
returns table (
  total_transactions bigint,
  paid_transactions bigint,
  gross_pence bigint,
  refunded_pence bigint,
  tax_recorded_pence bigint,
  net_pence bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    count(*)::bigint,
    count(*) filter (where status in ('paid','partially_refunded','refunded'))::bigint,
    coalesce(sum(case when total_amount_pence > 0 then total_amount_pence else amount_pence end)
      filter (where status in ('paid','partially_refunded','refunded')), 0)::bigint,
    coalesce(sum(refunded_pence) filter (where status in ('paid','partially_refunded','refunded')), 0)::bigint,
    coalesce(sum(tax_amount_pence) filter (where status in ('paid','partially_refunded','refunded')), 0)::bigint,
    (coalesce(sum(case when total_amount_pence > 0 then total_amount_pence else amount_pence end)
      filter (where status in ('paid','partially_refunded','refunded')), 0)
     - coalesce(sum(refunded_pence) filter (where status in ('paid','partially_refunded','refunded')), 0))::bigint
  from public.payment_transactions
  where business_id = p_business_id;
$$;
revoke all on function public.quickpay_business_financial_summary(uuid) from public, anon, authenticated;
grant execute on function public.quickpay_business_financial_summary(uuid) to service_role;

create or replace function public.quickpay_business_customer_summary(p_business_id uuid)
returns table (
  customer_email text,
  transaction_count bigint,
  gross_pence bigint,
  refunded_pence bigint,
  last_paid_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    lower(customer_email) as customer_email,
    count(*)::bigint,
    coalesce(sum(case when total_amount_pence > 0 then total_amount_pence else amount_pence end)
      filter (where status in ('paid','partially_refunded','refunded')), 0)::bigint,
    coalesce(sum(refunded_pence), 0)::bigint,
    max(paid_at)
  from public.payment_transactions
  where business_id = p_business_id
    and customer_email is not null
    and length(trim(customer_email)) > 0
  group by lower(customer_email)
  order by max(paid_at) desc nulls last;
$$;
revoke all on function public.quickpay_business_customer_summary(uuid) from public, anon, authenticated;
grant execute on function public.quickpay_business_customer_summary(uuid) to service_role;


-- Covering indexes for operations foreign keys (migration 20261115132756).
create index if not exists business_audit_logs_actor_user_id_idx
  on public.business_audit_logs(actor_user_id);
create index if not exists business_payment_links_created_by_idx
  on public.business_payment_links(created_by);
create index if not exists business_payment_links_product_id_idx
  on public.business_payment_links(product_id);
create index if not exists staff_profiles_business_location_id_idx
  on public.staff_profiles(business_location_id);
