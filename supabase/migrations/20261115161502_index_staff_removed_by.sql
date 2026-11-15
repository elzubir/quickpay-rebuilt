create index if not exists staff_profiles_removed_by_idx
  on public.staff_profiles (removed_by)
  where removed_by is not null;
