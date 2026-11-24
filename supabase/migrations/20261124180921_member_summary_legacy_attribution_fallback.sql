create or replace function public.quickpay_member_financial_summary(
  p_business_id uuid,
  p_membership_id uuid
)
returns table(total_pence numeric,today_pence numeric,paid_count bigint,scan_count bigint)
language sql
security definer
set search_path = ''
as $$
  with member_identity as (
    select legacy_staff_profile_id
    from public.business_member_profiles
    where business_id=p_business_id and membership_id=p_membership_id
    limit 1
  )
  select
    coalesce(sum(greatest(t.amount_pence-t.refunded_pence,0))
      filter (where t.status in ('paid','partially_refunded','refunded')),0)::numeric,
    coalesce(sum(greatest(t.amount_pence-t.refunded_pence,0))
      filter (where t.status in ('paid','partially_refunded','refunded')
        and t.paid_at >= (date_trunc('day',now() at time zone 'Europe/London') at time zone 'Europe/London')),0)::numeric,
    count(*) filter (where t.status in ('paid','partially_refunded','refunded')),
    (select count(*) from public.qr_scans s
      where s.business_id=p_business_id
        and (s.membership_id=p_membership_id or
             s.staff_id=(select legacy_staff_profile_id from member_identity)))
  from public.payment_transactions t
  where t.business_id=p_business_id
    and (t.membership_id=p_membership_id or
         t.staff_id=(select legacy_staff_profile_id from member_identity));
$$;
revoke all on function public.quickpay_member_financial_summary(uuid,uuid) from public,anon,authenticated;
grant execute on function public.quickpay_member_financial_summary(uuid,uuid) to service_role;
