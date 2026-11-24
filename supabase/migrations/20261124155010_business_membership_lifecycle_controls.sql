alter table public.business_members
  add column if not exists removed_at timestamptz,
  add column if not exists removed_by uuid references auth.users(id) on delete set null,
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_by uuid references auth.users(id) on delete set null;

create index if not exists business_members_active_idx
  on public.business_members(business_id,active,created_at desc);
create index if not exists business_members_removed_idx
  on public.business_members(business_id,removed_at) where removed_at is not null;
