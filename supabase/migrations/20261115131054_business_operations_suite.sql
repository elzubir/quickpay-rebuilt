alter table public.business_members
  add column if not exists permissions jsonb not null default '{}'::jsonb;
alter table public.business_locations
  add column if not exists phone text,
  add column if not exists email text,
  add column if not exists timezone text not null default 'Europe/London',
  add column if not exists opening_hours jsonb not null default '{}'::jsonb;
alter table public.staff_profiles
  add column if not exists business_location_id uuid references public.business_locations(id) on delete set null,
  add column if not exists pin_updated_at timestamptz;

create table if not exists public.business_products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  description text,
  category text,
  sku text,
  price_pence bigint not null check (price_pence >= 0),
  currency text not null default 'GBP' check (currency = 'GBP'),
  tax_behavior text not null default 'business_default' check (tax_behavior in ('business_default','inclusive','exclusive','no_tax')),
  track_inventory boolean not null default false,
  stock_quantity integer check (stock_quantity is null or stock_quantity >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists business_products_business_sku_unique
  on public.business_products(business_id, lower(sku)) where sku is not null and length(trim(sku)) > 0;
create index if not exists business_products_business_active_idx
  on public.business_products(business_id, active, created_at desc);

create table if not exists public.business_payment_links (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  product_id uuid references public.business_products(id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 160),
  description text,
  amount_mode text not null check (amount_mode in ('fixed','customer_choice')),
  amount_pence bigint check (amount_pence is null or amount_pence > 0),
  minimum_amount_pence bigint check (minimum_amount_pence is null or minimum_amount_pence > 0),
  maximum_amount_pence bigint check (maximum_amount_pence is null or maximum_amount_pence > 0),
  currency text not null default 'GBP' check (currency = 'GBP'),
  public_token text not null unique check (length(public_token) >= 48),
  allow_tips boolean not null default false,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_payment_link_amount_mode_check check (
    (amount_mode = 'fixed' and amount_pence is not null and minimum_amount_pence is null and maximum_amount_pence is null)
    or (amount_mode = 'customer_choice' and amount_pence is null
      and (minimum_amount_pence is null or maximum_amount_pence is null or minimum_amount_pence <= maximum_amount_pence))
  )
);
create index if not exists business_payment_links_business_active_idx
  on public.business_payment_links(business_id, active, created_at desc);

create table if not exists public.business_invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  invoice_number text not null,
  customer_name text not null,
  customer_email text,
  description text,
  line_items jsonb not null default '[]'::jsonb check (jsonb_typeof(line_items) = 'array'),
  subtotal_pence bigint not null default 0 check (subtotal_pence >= 0),
  tax_amount_pence bigint not null default 0 check (tax_amount_pence >= 0),
  total_amount_pence bigint not null default 0 check (total_amount_pence >= subtotal_pence),
  currency text not null default 'GBP' check (currency = 'GBP'),
  status text not null default 'draft' check (status in ('draft','issued','paid','overdue','cancelled')),
  due_date date,
  issued_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, invoice_number)
);
create index if not exists business_invoices_business_status_idx
  on public.business_invoices(business_id, status, created_at desc);

create table if not exists public.business_audit_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists business_audit_logs_business_created_idx
  on public.business_audit_logs(business_id, created_at desc);

alter table public.business_products enable row level security;
alter table public.business_payment_links enable row level security;
alter table public.business_invoices enable row level security;
alter table public.business_audit_logs enable row level security;
revoke all on public.business_products, public.business_payment_links, public.business_invoices, public.business_audit_logs
  from anon, authenticated;

create or replace function public.quickpay_business_financial_summary(p_business_id uuid)
returns table (
  total_transactions bigint,
  paid_transactions bigint,
  gross_pence bigint,
  refunded_pence bigint,
  tax_recorded_pence bigint,
  net_pence bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    count(*)::bigint,
    count(*) filter (where status in ('paid','refunded'))::bigint,
    coalesce(sum(case when total_amount_pence > 0 then total_amount_pence else amount_pence end)
      filter (where status in ('paid','refunded')), 0)::bigint,
    coalesce(sum(refunded_pence) filter (where status in ('paid','refunded')), 0)::bigint,
    coalesce(sum(tax_amount_pence) filter (where status in ('paid','refunded')), 0)::bigint,
    (coalesce(sum(case when total_amount_pence > 0 then total_amount_pence else amount_pence end)
      filter (where status in ('paid','refunded')), 0)
     - coalesce(sum(refunded_pence) filter (where status in ('paid','refunded')), 0))::bigint
  from public.payment_transactions
  where business_id = p_business_id;
$$;
revoke all on function public.quickpay_business_financial_summary(uuid) from public, anon, authenticated;
grant execute on function public.quickpay_business_financial_summary(uuid) to service_role;

create or replace function public.quickpay_business_customer_summary(p_business_id uuid)
returns table (
  customer_email text,
  transaction_count bigint,
  gross_pence bigint,
  refunded_pence bigint,
  last_paid_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    lower(customer_email) as customer_email,
    count(*)::bigint,
    coalesce(sum(case when total_amount_pence > 0 then total_amount_pence else amount_pence end)
      filter (where status in ('paid','refunded')), 0)::bigint,
    coalesce(sum(refunded_pence), 0)::bigint,
    max(paid_at)
  from public.payment_transactions
  where business_id = p_business_id
    and customer_email is not null
    and length(trim(customer_email)) > 0
  group by lower(customer_email)
  order by max(paid_at) desc nulls last;
$$;
revoke all on function public.quickpay_business_customer_summary(uuid) from public, anon, authenticated;
grant execute on function public.quickpay_business_customer_summary(uuid) to service_role;
