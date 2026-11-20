-- Supabase/PostgREST does not support overloaded RPC functions reliably.
-- Give the staff summary a distinct RPC name instead of overloading the
-- platform-wide zero-argument quickpay_payment_summary() function.

drop function if exists public.quickpay_payment_summary(uuid);

create function public.quickpay_staff_payment_summary(p_staff_id uuid)
returns table (
  total_pence numeric,
  today_pence numeric,
  paid_count bigint,
  scan_count bigint
)
language sql
security definer
set search_path = ''
as $$
  select
    coalesce(sum(greatest(t.amount_pence - t.refunded_pence, 0))
      filter (where t.status in ('paid','partially_refunded','refunded')), 0)::numeric,
    coalesce(sum(greatest(t.amount_pence - t.refunded_pence, 0))
      filter (where t.status in ('paid','partially_refunded','refunded')
        and t.paid_at >= (date_trunc('day', now() at time zone 'Europe/London') at time zone 'Europe/London')), 0)::numeric,
    count(*) filter (where t.status in ('paid','partially_refunded','refunded')),
    (select count(*) from public.qr_scans s where p_staff_id is null or s.staff_id = p_staff_id)
  from public.payment_transactions t
  where p_staff_id is null or t.staff_id = p_staff_id;
$$;

revoke all on function public.quickpay_staff_payment_summary(uuid) from public, anon, authenticated;
grant execute on function public.quickpay_staff_payment_summary(uuid) to service_role;

comment on function public.quickpay_staff_payment_summary(uuid)
  is 'Service-role-only staff payment aggregate. Separate name avoids unsupported PostgREST RPC overloading.';
