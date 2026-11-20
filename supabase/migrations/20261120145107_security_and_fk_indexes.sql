-- Harden privileged helper function resolution and cover all outstanding foreign keys.

alter function public.quickpay_payment_summary() set search_path = '';
alter function public.quickpay_payment_summary(uuid) set search_path = '';
alter function public.quickpay_staff_metrics() set search_path = '';

create index if not exists quickpay_developer_audit_actor_user_id_idx
  on public.quickpay_developer_audit(actor_user_id);
create index if not exists quickpay_developer_feedback_created_by_idx
  on public.quickpay_developer_feedback(created_by);
create index if not exists quickpay_site_content_updated_by_idx
  on public.quickpay_site_content(updated_by);
create index if not exists quickpay_staff_sessions_business_id_idx
  on public.quickpay_staff_sessions(business_id);
