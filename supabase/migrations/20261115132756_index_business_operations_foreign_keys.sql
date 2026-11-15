create index if not exists business_audit_logs_actor_user_id_idx
  on public.business_audit_logs(actor_user_id);
create index if not exists business_payment_links_created_by_idx
  on public.business_payment_links(created_by);
create index if not exists business_payment_links_product_id_idx
  on public.business_payment_links(product_id);
create index if not exists staff_profiles_business_location_id_idx
  on public.staff_profiles(business_location_id);
