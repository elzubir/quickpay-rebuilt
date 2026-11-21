-- Connect direct-charge foundation for business-owned payment accounts.
-- This migration is additive. Live payments remain disabled in application configuration.

alter table public.business_provider_accounts
  drop constraint if exists business_provider_accounts_provider_check;

alter table public.business_provider_accounts
  add constraint business_provider_accounts_provider_check
  check (provider ~ '^[a-z][a-z0-9_]{1,39}$');

alter table public.business_provider_accounts
  add column if not exists account_api_version text not null default 'v2'
    check (account_api_version in ('v1', 'v2')),
  add column if not exists dashboard text,
  add column if not exists fees_collector text,
  add column if not exists losses_collector text,
  add column if not exists requirements_due jsonb not null default '[]'::jsonb,
  add column if not exists disabled_reason text,
  add column if not exists last_synced_at timestamptz;

alter table public.payment_transactions
  alter column stripe_session_id drop not null,
  add column if not exists provider text not null default 'stripe',
  add column if not exists provider_checkout_id text,
  add column if not exists provider_payment_id text,
  add column if not exists provider_livemode boolean not null default false;

create unique index if not exists payment_transactions_provider_checkout_uidx
  on public.payment_transactions(provider, provider_checkout_id)
  where provider_checkout_id is not null;

create unique index if not exists payment_transactions_provider_payment_uidx
  on public.payment_transactions(provider, provider_account_id, provider_payment_id)
  where provider_payment_id is not null;

create index if not exists business_provider_accounts_provider_account_idx
  on public.business_provider_accounts(provider_account_id)
  where provider_account_id is not null;

create table if not exists public.business_payment_checkouts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  staff_id uuid references public.staff_profiles(id) on delete set null,
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,39}$'),
  provider_account_id text not null,
  provider_checkout_id text not null,
  provider_payment_id text,
  amount_pence bigint not null check (amount_pence >= 50),
  currency text not null default 'gbp' check (currency = 'gbp'),
  reference text,
  status text not null default 'created'
    check (status in ('created', 'completed', 'expired', 'failed')),
  expires_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_checkout_id)
);

create index if not exists business_payment_checkouts_business_created_idx
  on public.business_payment_checkouts(business_id, created_at desc);

create index if not exists business_payment_checkouts_account_idx
  on public.business_payment_checkouts(provider, provider_account_id, status);

alter table public.business_payment_checkouts enable row level security;
revoke all on public.business_payment_checkouts from public, anon, authenticated;
grant all on public.business_payment_checkouts to service_role;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create or replace function private.quickpay_apply_connected_refund(
  p_provider text,
  p_provider_account_id text,
  p_provider_payment_id text,
  p_total_refund_pence bigint
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_payment public.payment_transactions%rowtype;
begin
  if p_total_refund_pence < 0 then
    raise exception 'Refund total cannot be negative.';
  end if;

  select * into v_payment
  from public.payment_transactions
  where provider = p_provider
    and provider_account_id = p_provider_account_id
    and provider_payment_id = p_provider_payment_id
  for update;

  if not found then
    return false;
  end if;

  if p_total_refund_pence > v_payment.amount_pence then
    raise exception 'Refund total exceeds the original payment.';
  end if;

  update public.payment_transactions
  set refunded_pence = greatest(refunded_pence, p_total_refund_pence),
      status = case
        when greatest(refunded_pence, p_total_refund_pence) = amount_pence then 'refunded'
        when greatest(refunded_pence, p_total_refund_pence) > 0 then 'partially_refunded'
        else status
      end,
      updated_at = now()
  where id = v_payment.id;

  return true;
end;
$$;

revoke all on function private.quickpay_apply_connected_refund(text, text, text, bigint)
  from public, anon, authenticated;
grant execute on function private.quickpay_apply_connected_refund(text, text, text, bigint)
  to service_role;

comment on table public.business_payment_checkouts is
  'Private, short-lived checkout attempts created by QuickPay for a specific business-owned provider account. Never treated as paid until a verified provider webhook confirms payment.';
comment on column public.business_provider_accounts.account_api_version is
  'Provider account API model used for the connected account; new Stripe Connect accounts use Accounts v2.';
