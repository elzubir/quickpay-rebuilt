-- Individual, verified staff access through Supabase Auth invitations.
alter table public.business_members
  drop constraint if exists business_members_role_check;
alter table public.business_members
  add constraint business_members_role_check
  check (role in ('owner','admin','manager','collector'));

create table if not exists public.business_invitations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  invited_by uuid not null references auth.users(id) on delete restrict,
  auth_user_id uuid references auth.users(id) on delete cascade,
  invited_email text not null check (length(invited_email) between 5 and 254),
  display_name text not null check (length(trim(display_name)) between 2 and 100),
  job_title text,
  phone text,
  role text not null default 'collector' check (role = 'collector'),
  permissions jsonb not null default '{"overview.view":true,"payments.view":true,"operations.view":true,"team.view":true}'::jsonb,
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  expires_at timestamptz not null default (now() + interval '1 hour'),
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists business_invitations_business_status_idx
  on public.business_invitations(business_id,status,created_at desc);
create index if not exists business_invitations_auth_user_idx
  on public.business_invitations(auth_user_id) where auth_user_id is not null;
create unique index if not exists business_invitations_one_pending_email_idx
  on public.business_invitations(business_id,lower(invited_email)) where status = 'pending';

alter table public.business_invitations enable row level security;
revoke all on public.business_invitations from anon, authenticated;
