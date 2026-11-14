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
