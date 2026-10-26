-- Run in Supabase Dashboard -> SQL Editor before using the updated staff portal.
alter table public.staff_profiles add column if not exists email text;
create unique index if not exists staff_profiles_email_lower_unique on public.staff_profiles (lower(email)) where email is not null;
alter table public.payment_transactions add column if not exists customer_email text;
create index if not exists payment_transactions_customer_email_idx on public.payment_transactions (lower(customer_email));
alter table public.staff_profiles enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.qr_scans enable row level security;
revoke all on public.staff_profiles, public.payment_transactions, public.qr_scans from anon, authenticated;
