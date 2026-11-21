-- Track connected-account disputes and payouts for the Stripe direct-charge model.
-- These tables are service-role-only; the business API applies tenant and role checks.

create table if not exists public.business_payment_disputes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  payment_transaction_id uuid not null references public.payment_transactions(id) on delete restrict,
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,39}$'),
  provider_account_id text not null,
  provider_dispute_id text not null,
  provider_charge_id text,
  provider_payment_id text not null,
  amount_pence bigint not null check (amount_pence >= 0),
  currency text not null default 'gbp' check (currency ~ '^[a-z]{3}$'),
  reason text,
  status text not null,
  evidence_due_at timestamptz,
  is_charge_refundable boolean,
  provider_created_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_account_id, provider_dispute_id)
);

create index if not exists business_payment_disputes_business_created_idx
  on public.business_payment_disputes (business_id, created_at desc);

create index if not exists business_payment_disputes_payment_created_idx
  on public.business_payment_disputes (payment_transaction_id, created_at desc);

alter table public.business_payment_disputes enable row level security;
revoke all on public.business_payment_disputes from public, anon, authenticated;
grant all on public.business_payment_disputes to service_role;

create table if not exists public.business_provider_payouts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,39}$'),
  provider_account_id text not null,
  provider_payout_id text not null,
  amount_pence bigint not null check (amount_pence >= 0),
  currency text not null default 'gbp' check (currency ~ '^[a-z]{3}$'),
  status text not null,
  arrival_at timestamptz,
  method text,
  payout_type text,
  description text,
  failure_code text,
  provider_created_at timestamptz,
  paid_at timestamptz,
  failed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_account_id, provider_payout_id)
);

create index if not exists business_provider_payouts_business_created_idx
  on public.business_provider_payouts (business_id, created_at desc);

create index if not exists business_provider_payouts_account_status_idx
  on public.business_provider_payouts (provider, provider_account_id, status);

alter table public.business_provider_payouts enable row level security;
revoke all on public.business_provider_payouts from public, anon, authenticated;
grant all on public.business_provider_payouts to service_role;

comment on table public.business_payment_disputes is
  'Verified connected-account disputes for direct-charge payments. Access through tenant-authorized business APIs.';
comment on table public.business_provider_payouts is
  'Webhook-projected connected-account payouts used for payout history and reconciliation. Stripe remains the source of truth.';
