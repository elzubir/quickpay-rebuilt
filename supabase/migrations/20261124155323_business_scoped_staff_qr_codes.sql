drop index if exists public.staff_qr_codes_one_active_per_staff_idx;
create unique index if not exists staff_qr_codes_one_active_per_business_member_idx
  on public.staff_qr_codes(business_id,staff_id) where active = true;
