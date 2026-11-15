alter table public.staff_profiles
  add column if not exists removed_at timestamptz,
  add column if not exists removed_by uuid references auth.users(id) on delete set null;

create index if not exists staff_profiles_business_removed_idx
  on public.staff_profiles (business_id, removed_at, created_at desc);
