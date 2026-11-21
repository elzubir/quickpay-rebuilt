-- In-app payment alerts from verified provider lifecycle webhooks.
-- Table access is service-role-only; business routes enforce membership and permissions.

create table if not exists public.business_payment_notifications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  payment_transaction_id uuid references public.payment_transactions(id) on delete set null,
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,39}$'),
  provider_account_id text not null,
  provider_event_id text not null unique,
  event_category text not null check (event_category in ('dispute', 'payout', 'refund')),
  severity text not null default 'info' check (severity in ('info', 'warning', 'urgent')),
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists business_payment_notifications_business_created_idx
  on public.business_payment_notifications (business_id, created_at desc);
create index if not exists business_payment_notifications_business_unread_idx
  on public.business_payment_notifications (business_id, created_at desc)
  where read_at is null;
create index if not exists business_payment_notifications_payment_created_idx
  on public.business_payment_notifications (payment_transaction_id, created_at desc)
  where payment_transaction_id is not null;

alter table public.business_payment_notifications enable row level security;
revoke all on public.business_payment_notifications from public, anon, authenticated;
grant all on public.business_payment_notifications to service_role;
