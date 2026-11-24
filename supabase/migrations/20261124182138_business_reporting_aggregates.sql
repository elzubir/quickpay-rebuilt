create or replace function public.quickpay_business_reporting(
  p_business_id uuid,
  p_start timestamptz,
  p_end timestamptz,
  p_membership_id uuid default null
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with scoped as (
    select
      t.id,
      coalesce(nullif(t.total_amount_pence,0),t.amount_pence,0)::bigint as gross_pence,
      coalesce(t.refunded_pence,0)::bigint as refunded_pence,
      coalesce(t.tax_amount_pence,0)::bigint as tax_pence,
      t.status,
      t.paid_at,
      coalesce(t.membership_id,bmp.membership_id) as resolved_membership_id,
      coalesce(t.business_location_id,bmp.business_location_id) as resolved_location_id,
      coalesce(bmp.display_name,sp.display_name,'Unassigned') as member_name
    from public.payment_transactions t
    left join public.business_member_profiles bmp
      on bmp.business_id=t.business_id
      and bmp.legacy_staff_profile_id=t.staff_id
    left join public.staff_profiles sp
      on sp.business_id=t.business_id and sp.id=t.staff_id
    where t.business_id=p_business_id
      and t.paid_at >= p_start
      and t.paid_at < p_end
      and t.status in ('paid','partially_refunded','refunded')
      and (
        p_membership_id is null
        or coalesce(t.membership_id,bmp.membership_id)=p_membership_id
      )
  ),
  totals as (
    select
      count(*)::bigint as paid_count,
      coalesce(sum(gross_pence),0)::bigint as gross_pence,
      coalesce(sum(refunded_pence),0)::bigint as refunded_pence,
      coalesce(sum(tax_pence),0)::bigint as tax_pence,
      (coalesce(sum(gross_pence),0)-coalesce(sum(refunded_pence),0))::bigint as net_pence
    from scoped
  ),
  days as (
    select
      to_char(date_trunc('day',paid_at at time zone 'Europe/London'),'YYYY-MM-DD') as day,
      count(*)::bigint as paid_count,
      coalesce(sum(gross_pence),0)::bigint as gross_pence,
      (coalesce(sum(gross_pence),0)-coalesce(sum(refunded_pence),0))::bigint as net_pence
    from scoped
    group by date_trunc('day',paid_at at time zone 'Europe/London')
    order by date_trunc('day',paid_at at time zone 'Europe/London')
  ),
  members as (
    select
      resolved_membership_id as membership_id,
      member_name as display_name,
      count(*)::bigint as paid_count,
      coalesce(sum(gross_pence),0)::bigint as gross_pence,
      coalesce(sum(refunded_pence),0)::bigint as refunded_pence,
      (coalesce(sum(gross_pence),0)-coalesce(sum(refunded_pence),0))::bigint as net_pence
    from scoped
    group by resolved_membership_id,member_name
    order by net_pence desc
  ),
  locations as (
    select
      s.resolved_location_id as location_id,
      coalesce(l.name,'Unassigned location') as display_name,
      count(*)::bigint as paid_count,
      coalesce(sum(s.gross_pence),0)::bigint as gross_pence,
      (coalesce(sum(s.gross_pence),0)-coalesce(sum(s.refunded_pence),0))::bigint as net_pence
    from scoped s
    left join public.business_locations l
      on l.id=s.resolved_location_id and l.business_id=p_business_id
    group by s.resolved_location_id,l.name
    order by net_pence desc
  )
  select jsonb_build_object(
    'start',p_start,
    'end',p_end,
    'paidCount',totals.paid_count,
    'grossPence',totals.gross_pence,
    'refundedPence',totals.refunded_pence,
    'taxPence',totals.tax_pence,
    'netPence',totals.net_pence,
    'averagePence',case when totals.paid_count>0 then round(totals.net_pence::numeric/totals.paid_count)::bigint else 0 end,
    'byDay',coalesce((select jsonb_agg(jsonb_build_object(
      'day',day,'paidCount',paid_count,'grossPence',gross_pence,'netPence',net_pence
    ) order by day) from days),'[]'::jsonb),
    'byMember',coalesce((select jsonb_agg(jsonb_build_object(
      'membershipId',membership_id,'displayName',display_name,'paidCount',paid_count,
      'grossPence',gross_pence,'refundedPence',refunded_pence,'netPence',net_pence
    ) order by net_pence desc) from members),'[]'::jsonb),
    'byLocation',coalesce((select jsonb_agg(jsonb_build_object(
      'locationId',location_id,'displayName',display_name,'paidCount',paid_count,
      'grossPence',gross_pence,'netPence',net_pence
    ) order by net_pence desc) from locations),'[]'::jsonb)
  )
  from totals;
$$;
revoke all on function public.quickpay_business_reporting(uuid,timestamptz,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.quickpay_business_reporting(uuid,timestamptz,timestamptz,uuid) to service_role;
