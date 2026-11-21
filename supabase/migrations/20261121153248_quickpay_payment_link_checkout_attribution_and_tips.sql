-- Persist reusable payment-link attribution and optional tips.
-- This migration is additive; new fields are service-role-only through the existing table grants/RLS.

alter table public.business_payment_checkouts
  add column if not exists payment_link_id uuid references public.business_payment_links(id) on delete set null,
  add column if not exists base_amount_pence bigint,
  add column if not exists tip_amount_pence bigint not null default 0
    check (tip_amount_pence >= 0);

alter table public.payment_transactions
  add column if not exists payment_link_id uuid references public.business_payment_links(id) on delete set null,
  add column if not exists tip_amount_pence bigint not null default 0
    check (tip_amount_pence >= 0);

create index if not exists business_payment_checkouts_staff_id_idx
  on public.business_payment_checkouts(staff_id)
  where staff_id is not null;

create index if not exists business_payment_checkouts_link_created_idx
  on public.business_payment_checkouts(payment_link_id, created_at desc)
  where payment_link_id is not null;

create index if not exists payment_transactions_payment_link_idx
  on public.payment_transactions(payment_link_id, created_at desc)
  where payment_link_id is not null;
