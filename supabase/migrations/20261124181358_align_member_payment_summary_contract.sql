drop function public.quickpay_member_financial_summary(uuid,uuid);
create function public.quickpay_member_financial_summary(
  p_business_id uuid,
  p_membership_id uuid
)
returns table(
  total_transactions bigint,
  paid_transactions bigint,
  gross_pence bigint,
  refunded_pence bigint,
  tax_recorded_pence bigint,
  net_pence bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with member_identity as (
    select legacy_staff_profile_id
    from public.business_member_profiles
    where business_id=p_business_id and membership_id=p_membership_id
    limit 1
  ),
  scoped_payments as (
    select t.*
    from public.payment_transactions t
    where t.business_id=p_business_id
      and (
        t.membership_id=p_membership_id
        or (
          (select legacy_staff_profile_id from member_identity) is not null
          and t.staff_id=(select legacy_staff_profile_id from member_identity)
        )
      )
  )
  select
    count(*)::bigint,
    count(*) filter (where status in ('paid','partially_refunded','refunded'))::bigint,
    coalesce(sum(case when total_amount_pence > 0 then total_amount_pence else amount_pence end)
      filter (where status in ('paid','partially_refunded','refunded')),0)::bigint,
    coalesce(sum(refunded_pence)
      filter (where status in ('paid','partially_refunded','refunded')),0)::bigint,
    coalesce(sum(tax_amount_pence)
      filter (where status in ('paid','partially_refunded','refunded')),0)::bigint,
    (coalesce(sum(case when total_amount_pence > 0 then total_amount_pence else amount_pence end)
      filter (where status in ('paid','partially_refunded','refunded')),0)
     - coalesce(sum(refunded_pence)
      filter (where status in ('paid','partially_refunded','refunded')),0))::bigint
  from scoped_payments;
$$;
revoke all on function public.quickpay_member_financial_summary(uuid,uuid) from public,anon,authenticated;
grant execute on function public.quickpay_member_financial_summary(uuid,uuid) to service_role;
