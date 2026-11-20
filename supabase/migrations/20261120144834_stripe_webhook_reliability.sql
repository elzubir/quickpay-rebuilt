-- Stripe webhook delivery ledger and correct partial-refund accounting.
-- This migration is additive and keeps all existing payment records.

alter table public.payment_transactions
  drop constraint if exists payment_transactions_status_check;

alter table public.payment_transactions
  add constraint payment_transactions_status_check
  check (status = any (array['paid'::text, 'partially_refunded'::text, 'refunded'::text, 'payment_failed'::text]));

alter table public.payment_transactions
  add constraint payment_transactions_refunded_pence_valid
  check (refunded_pence >= 0 and refunded_pence <= amount_pence) not valid;

alter table public.payment_transactions
  validate constraint payment_transactions_refunded_pence_valid;

create unique index if not exists payment_transactions_payment_intent_uidx
  on public.payment_transactions(stripe_payment_intent_id)
  where stripe_payment_intent_id is not null;

create table if not exists public.quickpay_stripe_webhook_events (
  stripe_event_id text primary key check (length(stripe_event_id) between 1 and 255),
  event_type text not null check (length(event_type) between 1 and 160),
  connected_account_id text,
  livemode boolean not null default false,
  processing_status text not null default 'processing'
    check (processing_status in ('processing', 'processed', 'failed', 'ignored')),
  attempt_count integer not null default 1 check (attempt_count >= 1),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  last_error text
);

create index if not exists quickpay_stripe_webhook_events_status_received_idx
  on public.quickpay_stripe_webhook_events(processing_status, received_at desc);

alter table public.quickpay_stripe_webhook_events enable row level security;
revoke all on public.quickpay_stripe_webhook_events from public, anon, authenticated;
grant all on public.quickpay_stripe_webhook_events to service_role;

comment on table public.quickpay_stripe_webhook_events is
  'Private idempotency and operational ledger for verified Stripe webhook deliveries. Accessible only to service_role.';
