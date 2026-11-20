-- Treat partially refunded payments as settled transactions in all dashboard summaries.
-- Monetary totals are net of refunds; gross and refund columns remain separately visible.

create or replace function public.quickpay_business_financial_summary(p_business_id uuid)
returns table (total_transactions bigint, paid_transactions bigint, gross_pence bigint, refunded_pence bigint, tax_recorded_pence bigint, net_pence bigint)
language sql stable security invoker set search_path = ''
as $$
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
  where business_id = p_business_id;
$$;

create or replace function public.quickpay_business_customer_summary(p_business_id uuid)
returns table (customer_email text, transaction_count bigint, gross_pence bigint, refunded_pence bigint, last_paid_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select
    lower(customer_email) as customer_email,
    count(*)::bigint,
    coalesce(sum(case when total_amount_pence > 0 then total_amount_pence else amount_pence end)
      filter (where status in ('paid','partially_refunded','refunded')), 0)::bigint,
    coalesce(sum(refunded_pence) filter (where status in ('paid','partially_refunded','refunded')), 0)::bigint,
    max(paid_at)
  from public.payment_transactions
  where business_id = p_business_id
    and customer_email is not null
    and length(trim(customer_email)) > 0
  group by lower(customer_email)
  order by max(paid_at) desc nulls last;
$$;

create or replace function public.quickpay_payment_summary()
returns table (paid_count bigint, paid_total_pence bigint, today_total_pence bigint, refunded_total_pence bigint)
language sql security definer set search_path = ''
as $$
  select
    count(*) filter (where status in ('paid','partially_refunded','refunded')),
    coalesce(sum(greatest(amount_pence - refunded_pence, 0))
      filter (where status in ('paid','partially_refunded','refunded')), 0),
    coalesce(sum(greatest(amount_pence - refunded_pence, 0))
      filter (where status in ('paid','partially_refunded','refunded')
        and paid_at >= date_trunc('day', now())), 0),
    coalesce(sum(refunded_pence), 0)
  from public.payment_transactions;
$$;

create or replace function public.quickpay_payment_summary(p_staff_id uuid default null)
returns table (total_pence numeric, today_pence numeric, paid_count bigint, scan_count bigint)
language sql security definer set search_path = ''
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

create or replace function public.quickpay_staff_dashboard_summary(
  p_business_id uuid, p_staff_id uuid default null, p_include_staff boolean default false
)
returns jsonb language sql stable set search_path = ''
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
        'paidCount', count(*) filter (where status in ('paid','partially_refunded','refunded')),
        'paidTotalPence', coalesce(sum(greatest(amount_pence - coalesce(refunded_pence, 0), 0))
          filter (where status in ('paid','partially_refunded','refunded')), 0),
        'todayTotalPence', coalesce(sum(greatest(amount_pence - coalesce(refunded_pence, 0), 0))
          filter (where status in ('paid','partially_refunded','refunded')
            and paid_at >= date_trunc('day', now())), 0),
        'refundedPence', coalesce(sum(coalesce(refunded_pence, 0)), 0),
        'customerCount', count(distinct lower(customer_email))
          filter (where status in ('paid','partially_refunded','refunded')
            and customer_email is not null and length(trim(customer_email)) > 0)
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
          select count(*) filter (where t.status in ('paid','partially_refunded','refunded'))::bigint as paid_count,
            coalesce(sum(greatest(t.amount_pence - coalesce(t.refunded_pence, 0), 0))
              filter (where t.status in ('paid','partially_refunded','refunded')), 0)::bigint as net_pence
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

create or replace function public.quickpay_staff_metrics()
returns table (id uuid, username text, role text, active boolean, created_at timestamptz, scans bigint, earnings_pence numeric)
language sql security definer set search_path = ''
as $$
  select p.id, p.username, p.role, p.active, p.created_at,
    (select count(*) from public.qr_scans s where s.staff_id = p.id),
    coalesce((select sum(greatest(t.amount_pence - t.refunded_pence, 0))
      from public.payment_transactions t
      where t.staff_id = p.id and t.status in ('paid','partially_refunded','refunded')), 0)::numeric
  from public.staff_profiles p
  order by p.created_at desc;
$$;
