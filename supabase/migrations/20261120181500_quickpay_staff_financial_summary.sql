create or replace function public.quickpay_staff_financial_summary(p_business_id uuid, p_staff_id uuid)
returns table(total_transactions bigint, paid_transactions bigint, gross_pence bigint, refunded_pence bigint, tax_recorded_pence bigint, net_pence bigint)
language sql
stable
set search_path = ''
as $function$
  select
    count(*)::bigint,
    count(*) filter (where status in ('paid','partially_refunded','refunded'))::bigint,
    coalesce(sum(case when total_amount_pence > 0 then total_amount_pence else amount_pence end)
      filter (where status in ('paid','partially_refunded','refunded')), 0)::bigint,
    coalesce(sum(refunded_pence) filter (where status in ('paid','partially_refunded','refunded')), 0)::bigint,
    coalesce(sum(tax_amount_pence) filter (where status in ('paid','partially_refunded','refunded')), 0)::bigint,
    (coalesce(sum(case when total_amount_pence > 0 then total_amount_pence else amount_pence end)
      filter (where status in ('paid','partially_refunded','refunded')), 0)
     - coalesce(sum(refunded_pence) filter (where status in ('paid','partially_refunded','refunded')), 0))::bigint
  from public.payment_transactions
  where business_id = p_business_id and staff_id = p_staff_id;
$function$;
revoke all on function public.quickpay_staff_financial_summary(uuid,uuid) from public, anon, authenticated;
grant execute on function public.quickpay_staff_financial_summary(uuid,uuid) to service_role;
