-- Accurate staff portal aggregates independent of the latest-500 transaction window.
-- This function is callable only by the server-side service role.
create or replace function public.quickpay_staff_dashboard_summary(
  p_business_id uuid,
  p_staff_id uuid default null,
  p_include_staff boolean default false
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with scoped_transactions as materialized (
    select id, amount_pence, refunded_pence, status, reference, paid_at, staff_id, customer_email
    from public.payment_transactions
    where business_id is not distinct from p_business_id
      and (p_staff_id is null or staff_id = p_staff_id)
  )
  select jsonb_build_object(
    'metrics', (
      select jsonb_build_object(
        'paidCount', count(*) filter (where status = 'paid'),
        'paidTotalPence', coalesce(sum(greatest(amount_pence - coalesce(refunded_pence, 0), 0))
          filter (where status = 'paid'), 0),
        'todayTotalPence', coalesce(sum(greatest(amount_pence - coalesce(refunded_pence, 0), 0))
          filter (where status = 'paid' and paid_at >= date_trunc('day', now())), 0),
        'refundedPence', coalesce(sum(coalesce(refunded_pence, 0)), 0),
        'customerCount', count(distinct lower(customer_email))
          filter (where status = 'paid' and customer_email is not null and length(trim(customer_email)) > 0)
      )
      from scoped_transactions
    ),
    'scanCount', (
      select count(*)::bigint
      from public.qr_scans q
      where q.business_id is not distinct from p_business_id
        and (p_staff_id is null or q.staff_id = p_staff_id)
    ),
    'staffPerformance', case when p_include_staff then (
      select coalesce(jsonb_agg(to_jsonb(perf) order by perf.created_at desc), '[]'::jsonb)
      from (
        select s.id, s.email, s.display_name, s.role, s.active, s.created_at,
          coalesce(pay.paid_count, 0) as "paidCount",
          coalesce(pay.net_pence, 0) as "netPence",
          coalesce(scans.scan_count, 0) as "scanCount"
        from public.staff_profiles s
        left join lateral (
          select count(*) filter (where t.status = 'paid')::bigint as paid_count,
            coalesce(sum(greatest(t.amount_pence - coalesce(t.refunded_pence, 0), 0))
              filter (where t.status = 'paid'), 0)::bigint as net_pence
          from public.payment_transactions t
          where t.staff_id = s.id and t.business_id is not distinct from p_business_id
        ) pay on true
        left join lateral (
          select count(*)::bigint as scan_count
          from public.qr_scans q
          where q.staff_id = s.id and q.business_id is not distinct from p_business_id
        ) scans on true
        where s.role = 'staff' and s.business_id is not distinct from p_business_id
      ) perf
    ) else '[]'::jsonb end,
    'transactions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', recent.id,
        'amountPence', recent.amount_pence,
        'refundedPence', coalesce(recent.refunded_pence, 0),
        'status', recent.status,
        'reference', recent.reference,
        'customerEmail', recent.customer_email,
        'paidAt', recent.paid_at
      ) order by recent.paid_at desc nulls last), '[]'::jsonb)
      from (
        select * from scoped_transactions
        order by paid_at desc nulls last
        limit 30
      ) recent
    )
  );
$$;

revoke all on function public.quickpay_staff_dashboard_summary(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.quickpay_staff_dashboard_summary(uuid, uuid, boolean) to service_role;

create index if not exists payment_transactions_business_staff_paid_at_idx
  on public.payment_transactions(business_id, staff_id, paid_at desc);
create index if not exists qr_scans_business_staff_scanned_at_idx
  on public.qr_scans(business_id, staff_id, scanned_at desc);
