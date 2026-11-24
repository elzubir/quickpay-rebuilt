alter table public.business_members add column if not exists last_active_at timestamptz;
create index if not exists business_members_last_active_idx
  on public.business_members(business_id,last_active_at desc);
