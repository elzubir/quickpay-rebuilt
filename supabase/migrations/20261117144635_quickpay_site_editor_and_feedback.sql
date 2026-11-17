-- QuickPay website editor, global brand settings, and developer feedback.
-- All access is server-side through the service-role client; browser roles get no table grants.
create table if not exists public.quickpay_site_content (
  content_key text primary key check (content_key = 'public_site'),
  content jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.quickpay_site_content enable row level security;
revoke all on public.quickpay_site_content from anon, authenticated;
grant all on public.quickpay_site_content to service_role;

create table if not exists public.quickpay_developer_feedback (
  id uuid primary key default gen_random_uuid(),
  page_path text not null default '/',
  category text not null default 'general' check (category in ('general','design','bug','content','feature')),
  message text not null check (length(trim(message)) between 3 and 5000),
  status text not null default 'open' check (status in ('open','reviewing','resolved')),
  admin_note text,
  created_by uuid references auth.users(id) on delete set null,
  created_by_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists quickpay_developer_feedback_status_created_idx
  on public.quickpay_developer_feedback(status, created_at desc);
alter table public.quickpay_developer_feedback enable row level security;
revoke all on public.quickpay_developer_feedback from anon, authenticated;
grant all on public.quickpay_developer_feedback to service_role;

create table if not exists public.quickpay_developer_audit (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  target text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists quickpay_developer_audit_created_idx
  on public.quickpay_developer_audit(created_at desc);
alter table public.quickpay_developer_audit enable row level security;
revoke all on public.quickpay_developer_audit from anon, authenticated;
grant all on public.quickpay_developer_audit to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('quickpay-brand-assets','quickpay-brand-assets',true,4194304,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=true,file_size_limit=4194304,allowed_mime_types=array['image/png','image/jpeg','image/webp'];
