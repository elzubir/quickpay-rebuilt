-- Membership-scoped QR identities and end-to-end payment attribution.
-- Legacy staff IDs remain for historical compatibility; new identity is the business membership.

create unique index if not exists business_members_id_business_id_uidx
  on public.business_members(id,business_id);
create unique index if not exists business_locations_id_business_id_uidx
  on public.business_locations(id,business_id);

create table if not exists public.business_qr_codes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  qr_type text not null check (qr_type in ('business','member','location')),
  membership_id uuid,
  business_location_id uuid,
  public_token text not null unique check (public_token ~ '^[a-f0-9]{64}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_qr_codes_membership_scope_fkey
    foreign key (membership_id,business_id)
    references public.business_members(id,business_id) on delete cascade,
  constraint business_qr_codes_location_scope_fkey
    foreign key (business_location_id,business_id)
    references public.business_locations(id,business_id) on delete cascade,
  constraint business_qr_codes_shape_check check (
    (qr_type='business' and membership_id is null and business_location_id is null)
    or (qr_type='member' and membership_id is not null)
    or (qr_type='location' and membership_id is null and business_location_id is not null)
  )
);

create unique index if not exists business_qr_codes_one_active_business_idx
  on public.business_qr_codes(business_id) where qr_type='business' and active=true;
create unique index if not exists business_qr_codes_one_active_member_idx
  on public.business_qr_codes(membership_id) where qr_type='member' and active=true;
create unique index if not exists business_qr_codes_one_active_location_idx
  on public.business_qr_codes(business_location_id) where qr_type='location' and active=true;
create index if not exists business_qr_codes_business_idx
  on public.business_qr_codes(business_id,qr_type,active,created_at desc);
create index if not exists business_qr_codes_membership_idx
  on public.business_qr_codes(membership_id) where membership_id is not null;
create index if not exists business_qr_codes_location_idx
  on public.business_qr_codes(business_location_id) where business_location_id is not null;

-- Preserve working member QR URLs when their membership mapping is unambiguous.
with eligible as (
  select distinct on (bm.id)
    sq.id,sq.business_id,bm.id as membership_id,bmp.business_location_id,
    sq.public_token,sq.created_at,sq.updated_at
  from public.staff_qr_codes sq
  join public.business_member_profiles bmp
    on bmp.legacy_staff_profile_id=sq.staff_id and bmp.business_id=sq.business_id
  join public.business_members bm
    on bm.id=bmp.membership_id and bm.business_id=sq.business_id
  where sq.active=true and bm.removed_at is null and bm.active=true and bm.suspended_at is null
  order by bm.id,sq.created_at desc
)
insert into public.business_qr_codes(
  id,business_id,qr_type,membership_id,business_location_id,public_token,active,created_at,updated_at
)
select id,business_id,'member',membership_id,business_location_id,public_token,true,created_at,updated_at
from eligible
on conflict (id) do nothing;

alter table public.qr_scans alter column staff_id drop not null;
alter table public.qr_scans add column if not exists qr_code_id uuid;
alter table public.qr_scans add column if not exists membership_id uuid;
alter table public.qr_scans add column if not exists business_location_id uuid;

alter table public.business_payment_checkouts add column if not exists qr_code_id uuid;
alter table public.business_payment_checkouts add column if not exists membership_id uuid;
alter table public.business_payment_checkouts add column if not exists business_location_id uuid;

alter table public.payment_transactions add column if not exists qr_code_id uuid;
alter table public.payment_transactions add column if not exists membership_id uuid;
alter table public.payment_transactions add column if not exists business_location_id uuid;

do $$
begin
  if not exists(select 1 from pg_constraint where conname='qr_scans_qr_code_id_fkey') then
    alter table public.qr_scans add constraint qr_scans_qr_code_id_fkey
      foreign key (qr_code_id) references public.business_qr_codes(id) on delete set null;
  end if;
  if not exists(select 1 from pg_constraint where conname='qr_scans_membership_id_fkey') then
    alter table public.qr_scans add constraint qr_scans_membership_id_fkey
      foreign key (membership_id) references public.business_members(id) on delete set null;
  end if;
  if not exists(select 1 from pg_constraint where conname='qr_scans_business_location_id_fkey') then
    alter table public.qr_scans add constraint qr_scans_business_location_id_fkey
      foreign key (business_location_id) references public.business_locations(id) on delete set null;
  end if;
  if not exists(select 1 from pg_constraint where conname='business_payment_checkouts_qr_code_id_fkey') then
    alter table public.business_payment_checkouts add constraint business_payment_checkouts_qr_code_id_fkey
      foreign key (qr_code_id) references public.business_qr_codes(id) on delete set null;
  end if;
  if not exists(select 1 from pg_constraint where conname='business_payment_checkouts_membership_id_fkey') then
    alter table public.business_payment_checkouts add constraint business_payment_checkouts_membership_id_fkey
      foreign key (membership_id) references public.business_members(id) on delete set null;
  end if;
  if not exists(select 1 from pg_constraint where conname='business_payment_checkouts_business_location_id_fkey') then
    alter table public.business_payment_checkouts add constraint business_payment_checkouts_business_location_id_fkey
      foreign key (business_location_id) references public.business_locations(id) on delete set null;
  end if;
  if not exists(select 1 from pg_constraint where conname='payment_transactions_qr_code_id_fkey') then
    alter table public.payment_transactions add constraint payment_transactions_qr_code_id_fkey
      foreign key (qr_code_id) references public.business_qr_codes(id) on delete set null;
  end if;
  if not exists(select 1 from pg_constraint where conname='payment_transactions_membership_id_fkey') then
    alter table public.payment_transactions add constraint payment_transactions_membership_id_fkey
      foreign key (membership_id) references public.business_members(id) on delete set null;
  end if;
  if not exists(select 1 from pg_constraint where conname='payment_transactions_business_location_id_fkey') then
    alter table public.payment_transactions add constraint payment_transactions_business_location_id_fkey
      foreign key (business_location_id) references public.business_locations(id) on delete set null;
  end if;
end;
$$;

-- Backfill historical scan data while preserving staff_id for audit/history.
update public.qr_scans s
set business_id=coalesce(s.business_id,sq.business_id),
    qr_code_id=bqr.id,
    membership_id=bqr.membership_id,
    business_location_id=bqr.business_location_id
from public.staff_qr_codes sq
join public.business_qr_codes bqr on bqr.id=sq.id and bqr.business_id=sq.business_id
where s.staff_id=sq.staff_id
  and (s.business_id is null or s.business_id=sq.business_id)
  and s.qr_code_id is null;

update public.business_payment_checkouts c
set membership_id=bmp.membership_id,
    business_location_id=coalesce(c.business_location_id,bmp.business_location_id)
from public.business_member_profiles bmp
where c.business_id=bmp.business_id and c.staff_id=bmp.legacy_staff_profile_id
  and c.membership_id is null;

update public.business_payment_checkouts c
set qr_code_id=q.id
from public.business_qr_codes q
where q.business_id=c.business_id and q.membership_id=c.membership_id
  and q.qr_type='member' and q.active=true and c.qr_code_id is null;

update public.payment_transactions t
set membership_id=bmp.membership_id,
    business_location_id=coalesce(t.business_location_id,bmp.business_location_id)
from public.business_member_profiles bmp
where t.business_id=bmp.business_id and t.staff_id=bmp.legacy_staff_profile_id
  and t.membership_id is null;

update public.payment_transactions t
set qr_code_id=c.qr_code_id
from public.business_payment_checkouts c
where c.provider='stripe' and c.provider_checkout_id=t.provider_checkout_id
  and c.business_id=t.business_id and c.membership_id=t.membership_id
  and t.qr_code_id is null and c.qr_code_id is not null;

create index if not exists qr_scans_business_membership_date_idx
  on public.qr_scans(business_id,membership_id,scanned_at desc);
create index if not exists qr_scans_qr_code_date_idx
  on public.qr_scans(qr_code_id,scanned_at desc) where qr_code_id is not null;
create index if not exists payment_transactions_membership_date_idx
  on public.payment_transactions(business_id,membership_id,created_at desc)
  where membership_id is not null;
create index if not exists payment_transactions_location_date_idx
  on public.payment_transactions(business_id,business_location_id,created_at desc)
  where business_location_id is not null;
create index if not exists business_payment_checkouts_membership_idx
  on public.business_payment_checkouts(business_id,membership_id,created_at desc)
  where membership_id is not null;

create or replace function public.quickpay_member_financial_summary(
  p_business_id uuid,
  p_membership_id uuid
)
returns table(total_pence numeric,today_pence numeric,paid_count bigint,scan_count bigint)
language sql
security definer
set search_path = ''
as $$
  select
    coalesce(sum(greatest(t.amount_pence-t.refunded_pence,0))
      filter (where t.status in ('paid','partially_refunded','refunded')),0)::numeric,
    coalesce(sum(greatest(t.amount_pence-t.refunded_pence,0))
      filter (where t.status in ('paid','partially_refunded','refunded')
        and t.paid_at >= (date_trunc('day',now() at time zone 'Europe/London') at time zone 'Europe/London')),0)::numeric,
    count(*) filter (where t.status in ('paid','partially_refunded','refunded')),
    (select count(*) from public.qr_scans s
      where s.business_id=p_business_id and s.membership_id=p_membership_id)
  from public.payment_transactions t
  where t.business_id=p_business_id and t.membership_id=p_membership_id;
$$;
revoke all on function public.quickpay_member_financial_summary(uuid,uuid) from public,anon,authenticated;
grant execute on function public.quickpay_member_financial_summary(uuid,uuid) to service_role;

alter table public.business_qr_codes enable row level security;
revoke all on public.business_qr_codes from public,anon,authenticated;
grant all on public.business_qr_codes to service_role;
