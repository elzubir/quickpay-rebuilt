create table if not exists public.quickpay_user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  timezone text not null default 'Europe/London',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quickpay_user_profiles_full_name_length
    check (char_length(full_name) <= 100),
  constraint quickpay_user_profiles_phone_length
    check (phone is null or char_length(phone) <= 40),
  constraint quickpay_user_profiles_timezone_length
    check (char_length(timezone) between 1 and 64)
);

comment on table public.quickpay_user_profiles is
  'Personal QuickPay account profile. Separate from per-business membership profile records. Accessed only through authenticated, server-side QuickPay APIs.';

alter table public.quickpay_user_profiles enable row level security;

revoke all on table public.quickpay_user_profiles from anon, authenticated, public;
grant all on table public.quickpay_user_profiles to service_role;
