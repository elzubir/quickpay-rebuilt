-- Connect direct-charge foundation for business-owned payment accounts.
-- This migration is additive. Live payments remain disabled in application configuration.

alter table public.business_provider_accounts
  drop constraint if exists business_provider_accounts_provider_check;

alter table public.business_provider_accounts
  add constraint business_provider_accounts_provider_check
  check (provider ~ '^[a-z][a-z0-9_]{1,39}$');

alter table public.business_provider_accounts
  add column if not exists account_api_version text not null default 'v1'
    check (account_api_version in ('v1', 'v2')),
  add column if not exists dashboard text,
  add column if not exists fees_collector text,
  add column if not exists losses_collector text,
  add column if not exists requirements_due jsonb not null default '[]'::jsonb,
  add column if not exists disabled_reason text,
  add column if not exists last_synced_at timestamptz;

-- Existing provider rows predate the Accounts v2 connection flow. Mark them as v1
-- unless a reviewed migration says otherwise; only newly-created rows default to v2.
alter table public.business_provider_accounts
  alter column account_api_version set default 'v2';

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

create or replace function public.quickpay_apply_connected_refund(
  p_provider text,
  p_provider_account_id text,
  p_provider_payment_id text,
  p_total_refund_pence bigint
)
returns boolean
language plpgsql
security invoker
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

revoke all on function public.quickpay_apply_connected_refund(text, text, text, bigint)
  from public, anon, authenticated;
grant execute on function public.quickpay_apply_connected_refund(text, text, text, bigint)
  to service_role;

comment on table public.business_payment_checkouts is
  'Service-role-only, short-lived checkout attempts for a specific business-owned provider account. Never treated as paid until a verified provider webhook confirms payment.';
comment on column public.business_provider_accounts.account_api_version is
  'Provider account API model used for the connected account; new Stripe Connect accounts use Accounts v2.';

-- A refund reservation prevents two independent API requests from refunding the
-- same remaining balance while Stripe webhooks are still in flight.
create table if not exists public.business_payment_refund_attempts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  payment_transaction_id uuid not null references public.payment_transactions(id) on delete restrict,
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,39}$'),
  provider_account_id text not null,
  provider_payment_id text not null,
  provider_refund_id text unique,
  idempotency_key text not null unique check (length(idempotency_key) between 1 and 255),
  amount_pence bigint not null check (amount_pence > 0),
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists business_payment_refund_attempts_business_created_idx
  on public.business_payment_refund_attempts(business_id, created_at desc);

create index if not exists business_payment_refund_attempts_payment_status_idx
  on public.business_payment_refund_attempts(payment_transaction_id, status);

create unique index if not exists business_payment_refund_attempts_one_pending_idx
  on public.business_payment_refund_attempts(payment_transaction_id)
  where status = 'pending';

alter table public.business_payment_refund_attempts enable row level security;
revoke all on public.business_payment_refund_attempts from public, anon, authenticated;
grant all on public.business_payment_refund_attempts to service_role;

create or replace function public.quickpay_reserve_connected_refund(
  p_business_id uuid,
  p_payment_transaction_id uuid,
  p_provider text,
  p_provider_account_id text,
  p_provider_payment_id text,
  p_amount_pence bigint,
  p_idempotency_key text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_payment public.payment_transactions%rowtype;
  v_existing public.business_payment_refund_attempts%rowtype;
  v_attempt_id uuid;
  v_succeeded_pence bigint := 0;
  v_pending_pence bigint := 0;
  v_reserved_pence bigint := 0;
begin
  if p_business_id is null or p_payment_transaction_id is null
     or nullif(btrim(p_provider), '') is null
     or nullif(btrim(p_provider_account_id), '') is null
     or nullif(btrim(p_provider_payment_id), '') is null
     or nullif(btrim(p_idempotency_key), '') is null
     or length(p_idempotency_key) > 255
     or p_amount_pence is null or p_amount_pence < 1 then
    raise exception 'Invalid refund reservation details';
  end if;

  select * into v_existing
  from public.business_payment_refund_attempts
  where idempotency_key = p_idempotency_key;

  if found then
    if v_existing.business_id <> p_business_id
       or v_existing.payment_transaction_id <> p_payment_transaction_id
       or v_existing.provider <> p_provider
       or v_existing.provider_account_id <> p_provider_account_id
       or v_existing.provider_payment_id <> p_provider_payment_id
       or v_existing.amount_pence <> p_amount_pence then
      raise exception 'The idempotency key was already used for a different refund request';
    end if;
    return v_existing.id;
  end if;

  select * into v_payment
  from public.payment_transactions
  where id = p_payment_transaction_id
    and business_id = p_business_id
    and provider = p_provider
    and provider_account_id = p_provider_account_id
    and provider_payment_id = p_provider_payment_id
    and provider_livemode = false
    and status in ('paid', 'partially_refunded')
  for update;

  if not found then
    raise exception 'The payment was not found or is not refundable';
  end if;

  select
    coalesce(sum(amount_pence) filter (where status = 'succeeded'), 0),
    coalesce(sum(amount_pence) filter (where status = 'pending'), 0)
  into v_succeeded_pence, v_pending_pence
  from public.business_payment_refund_attempts
  where payment_transaction_id = p_payment_transaction_id;

  v_reserved_pence := greatest(coalesce(v_payment.refunded_pence, 0), v_succeeded_pence)
                      + v_pending_pence;

  if p_amount_pence > v_payment.amount_pence - v_reserved_pence then
    raise exception 'The requested refund exceeds the available refundable balance';
  end if;

  insert into public.business_payment_refund_attempts (
    business_id, payment_transaction_id, provider, provider_account_id,
    provider_payment_id, idempotency_key, amount_pence, status
  ) values (
    p_business_id, p_payment_transaction_id, p_provider, p_provider_account_id,
    p_provider_payment_id, p_idempotency_key, p_amount_pence, 'pending'
  )
  returning id into v_attempt_id;

  return v_attempt_id;
end;
$$;

revoke all on function public.quickpay_reserve_connected_refund(uuid, uuid, text, text, text, bigint, text)
  from public, anon, authenticated;
grant execute on function public.quickpay_reserve_connected_refund(uuid, uuid, text, text, text, bigint, text)
  to service_role;

comment on table public.business_payment_refund_attempts is
  'Service-role-only refund reservations. Pending attempts reserve a payment balance until a verified Stripe refund event resolves them.';
