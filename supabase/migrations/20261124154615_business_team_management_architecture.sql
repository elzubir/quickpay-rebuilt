-- Organisation-centred access model for QuickPay.
-- Existing business and payment records are retained; legacy staff_profiles
-- remain linked for transaction attribution while membership profiles become
-- the source of truth for business-specific identity.

create table if not exists public.business_permissions (
  permission_key text primary key,
  label text not null,
  description text not null,
  category text not null,
  sensitive boolean not null default false,
  created_at timestamptz not null default now()
);

insert into public.business_permissions(permission_key,label,description,category,sensitive) values
('overview.view','View overview','View business overview and high-level metrics.','workspace',false),
('payments.view','View payments','View the payment ledger and payment details.','payments',false),
('payments.export','Export payments','Export payment information.','payments',false),
('payments.create','Create payment requests','Create payment links and payment requests.','payments',false),
('payments.refund','Issue refunds','Initiate payment refunds.','payments',true),
('disputes.view','View disputes','View disputes and related records.','payments',false),
('payouts.view','View payouts','View provider payout information.','payments',false),
('operations.view','View operations','View business operations and payment activity.','workspace',false),
('links.view','View payment links','View existing payment links.','collect',false),
('links.manage','Manage payment links','Create, pause and manage payment links.','collect',false),
('products.view','View products','View the product catalogue.','business',false),
('products.manage','Manage products','Create and edit catalogue items.','business',false),
('invoices.view','View invoices','View business invoices.','business',false),
('invoices.manage','Manage invoices','Create and manage draft invoices.','business',false),
('customers.view','View customers','View customer activity derived from business records.','business',false),
('locations.view','View locations','View business locations.','business',false),
('locations.manage','Manage locations','Create and manage business locations.','business',false),
('qr.view','View QR codes','View business and team QR codes.','collect',false),
('qr.manage','Manage QR codes','Create, disable and manage QR destinations.','collect',false),
('reports.view','View reports','View business performance reports.','insights',false),
('activity.view','View activity','View business activity history.','insights',false),
('team.view','View team','View the team directory and roles.','team',false),
('team.invite','Invite members','Invite people to join the organisation.','team',false),
('team.manage_members','Manage members','Change membership roles and suspend or restore access.','team',true),
('team.manage_roles','Manage roles','Create, edit and archive custom roles.','team',true),
('team.view_activity','View team activity','View security and access events for the team.','team',false),
('settings.view','View settings','View business settings.','settings',false),
('settings.manage','Manage settings','Edit business profile and preferences.','settings',true),
('provider.manage','Manage payment provider','Manage the connected payment-provider configuration.','settings',true),
('business.delete','Delete business','Permanently delete the business workspace.','settings',true),
('team.owner_transfer','Transfer ownership','Transfer organisation ownership.','team',true),
('tap.view','View Tap to Pay','View Tap to Pay setup information.','collect',false)
on conflict (permission_key) do update set
  label=excluded.label,description=excluded.description,category=excluded.category,sensitive=excluded.sensitive;

create table if not exists public.business_roles (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 60),
  description text not null default '' check (length(description) <= 240),
  system_key text,
  is_system boolean not null default false,
  is_assignable boolean not null default true,
  archived_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (is_system and system_key in ('owner','admin','manager','collector') and is_assignable = (system_key <> 'owner'))
    or (not is_system and system_key is null)
  )
);
create unique index if not exists business_roles_system_key_idx
  on public.business_roles(business_id,system_key) where system_key is not null;
create unique index if not exists business_roles_name_idx
  on public.business_roles(business_id,lower(name)) where archived_at is null;
create index if not exists business_roles_business_idx on public.business_roles(business_id,archived_at);

create table if not exists public.business_role_permissions (
  role_id uuid not null references public.business_roles(id) on delete cascade,
  permission_key text not null references public.business_permissions(permission_key) on delete restrict,
  created_at timestamptz not null default now(),
  primary key(role_id,permission_key)
);
create index if not exists business_role_permissions_permission_idx on public.business_role_permissions(permission_key);

alter table public.business_members
  add column if not exists role_id uuid references public.business_roles(id) on delete restrict,
  add column if not exists permission_overrides jsonb not null default '{}'::jsonb;
alter table public.business_invitations
  add column if not exists role_id uuid references public.business_roles(id) on delete restrict;

create table if not exists public.business_member_profiles (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null unique references public.business_members(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 2 and 100),
  email text not null check (length(email) between 5 and 254),
  phone text,
  job_title text,
  business_location_id uuid references public.business_locations(id) on delete set null,
  legacy_staff_profile_id uuid references public.staff_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(business_id,user_id)
);
create index if not exists business_member_profiles_business_idx
  on public.business_member_profiles(business_id,created_at desc);
create index if not exists business_member_profiles_user_idx
  on public.business_member_profiles(user_id);

create or replace function public.ensure_business_default_roles(p_business_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.business_roles(business_id,name,description,system_key,is_system,is_assignable)
  values
    (p_business_id,'Owner','Full control of the organisation and its access model.','owner',true,false),
    (p_business_id,'Administrator','Manage day-to-day business operations and team members.','admin',true,true),
    (p_business_id,'Manager','Manage assigned business operations without organisation-level security controls.','manager',true,true),
    (p_business_id,'Staff','Access only the tools needed for day-to-day work.','collector',true,true)
  on conflict (business_id,system_key) where system_key is not null do nothing;

  insert into public.business_role_permissions(role_id,permission_key)
  select r.id,p.permission_key
  from public.business_roles r
  join public.business_permissions p on
    r.system_key = 'owner'
    or (r.system_key = 'admin' and p.permission_key not in ('team.manage_roles','team.owner_transfer','business.delete','provider.manage'))
    or (r.system_key = 'manager' and p.permission_key = any(array[
      'overview.view','payments.view','payments.export','operations.view','links.view','links.manage',
      'products.view','products.manage','invoices.view','invoices.manage','customers.view',
      'locations.view','reports.view','activity.view','disputes.view','payouts.view','qr.view','tap.view'
    ]))
    or (r.system_key = 'collector' and p.permission_key = any(array[
      'overview.view','payments.view','operations.view','team.view','qr.view'
    ]))
  where r.business_id = p_business_id and r.system_key is not null
  on conflict do nothing;
end;
$$;
revoke all on function public.ensure_business_default_roles(uuid) from public, anon, authenticated;
grant execute on function public.ensure_business_default_roles(uuid) to service_role;

create or replace function public.trg_seed_business_roles()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.ensure_business_default_roles(new.id);
  return new;
end;
$$;
revoke all on function public.trg_seed_business_roles() from public, anon, authenticated;
drop trigger if exists businesses_seed_default_roles on public.businesses;
create trigger businesses_seed_default_roles
after insert on public.businesses
for each row execute function public.trg_seed_business_roles();

create or replace function public.trg_resolve_business_member_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_system_key text;
begin
  if new.role_id is null then
    select id into new.role_id from public.business_roles
    where business_id = new.business_id and system_key = new.role and archived_at is null
    limit 1;
  end if;
  if new.role_id is not null then
    select system_key into v_system_key from public.business_roles
    where id = new.role_id and business_id = new.business_id and archived_at is null;
    if not found then raise exception 'Role does not belong to this business or is archived'; end if;
    if v_system_key in ('owner','admin','manager','collector') then new.role := v_system_key;
    else new.role := 'manager';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.trg_resolve_business_member_role() from public, anon, authenticated;
drop trigger if exists business_members_resolve_role on public.business_members;
create trigger business_members_resolve_role
before insert or update of business_id,role,role_id on public.business_members
for each row execute function public.trg_resolve_business_member_role();

do $$
declare v_business_id uuid;
begin
  for v_business_id in select id from public.businesses loop
    perform public.ensure_business_default_roles(v_business_id);
  end loop;
end;
$$;

insert into public.business_members(business_id,user_id,role,active,permissions,permission_overrides)
select sp.business_id,sp.id,'collector',sp.active and sp.removed_at is null,'{}'::jsonb,'{}'::jsonb
from public.staff_profiles sp
where sp.business_id is not null and sp.role = 'staff'
on conflict (business_id,user_id) do nothing;

update public.business_members bm
set role_id = r.id
from public.business_roles r
where bm.business_id = r.business_id and r.system_key = bm.role and bm.role_id is null;

update public.business_members
set permission_overrides = permissions
where permissions is not null and permissions <> '{}'::jsonb and permission_overrides = '{}'::jsonb;

update public.business_invitations bi
set role_id = r.id
from public.business_roles r
where r.business_id = bi.business_id and r.system_key = 'collector' and bi.role_id is null;

insert into public.business_member_profiles(
  membership_id,business_id,user_id,display_name,email,phone,job_title,business_location_id,legacy_staff_profile_id
)
select bm.id,bm.business_id,bm.user_id,
  coalesce(nullif(trim(sp.display_name),''),nullif(trim(u.raw_user_meta_data->>'full_name'),''),split_part(u.email,'@',1),'QuickPay member'),
  lower(u.email),sp.phone,sp.job_title,sp.business_location_id,
  case when sp.id is not null and sp.business_id = bm.business_id then sp.id else null end
from public.business_members bm
join auth.users u on u.id = bm.user_id
left join public.staff_profiles sp on sp.id = bm.user_id
where u.email is not null
on conflict (business_id,user_id) do update
set membership_id=excluded.membership_id,
    legacy_staff_profile_id=coalesce(public.business_member_profiles.legacy_staff_profile_id,excluded.legacy_staff_profile_id),
    updated_at=now();

create or replace function public.accept_business_invitation(p_invitation_id uuid,p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_invite public.business_invitations%rowtype;
  v_email text;
  v_confirmed_at timestamptz;
  v_member public.business_members%rowtype;
  v_staff_id uuid;
begin
  select lower(email),email_confirmed_at into v_email,v_confirmed_at
  from auth.users where id=p_user_id;
  if v_email is null or v_confirmed_at is null then raise exception 'A verified QuickPay email account is required'; end if;

  select * into v_invite from public.business_invitations where id=p_invitation_id for update;
  if not found then raise exception 'Invitation not found'; end if;
  if lower(v_invite.invited_email) <> v_email then raise exception 'This invitation belongs to a different email address'; end if;
  if v_invite.auth_user_id is not null and v_invite.auth_user_id <> p_user_id then
    raise exception 'This invitation has already been claimed by another account';
  end if;
  if v_invite.status = 'accepted' then
    select * into v_member from public.business_members
    where business_id=v_invite.business_id and user_id=p_user_id and active=true;
    if found then return jsonb_build_object('ok',true,'businessId',v_invite.business_id,'membershipId',v_member.id,'alreadyAccepted',true); end if;
    raise exception 'This invitation is no longer active';
  end if;
  if v_invite.status <> 'pending' then raise exception 'This invitation is no longer pending'; end if;
  if v_invite.expires_at <= now() then
    update public.business_invitations set status='expired',updated_at=now() where id=v_invite.id;
    raise exception 'This invitation has expired';
  end if;
  if exists(select 1 from public.businesses where id=v_invite.business_id and status='suspended') then
    raise exception 'This business workspace is suspended';
  end if;
  if v_invite.role_id is null or not exists(
    select 1 from public.business_roles where id=v_invite.role_id and business_id=v_invite.business_id
      and is_assignable=true and archived_at is null and system_key is distinct from 'owner'
  ) then raise exception 'The invitation role is no longer available'; end if;
  if exists(select 1 from public.business_members where business_id=v_invite.business_id and user_id=p_user_id and active=true) then
    raise exception 'This account is already an active member of this business';
  end if;

  insert into public.business_members(business_id,user_id,role,role_id,active,permissions,permission_overrides)
  values(v_invite.business_id,p_user_id,'collector',v_invite.role_id,true,'{}'::jsonb,'{}'::jsonb)
  on conflict(business_id,user_id) do update
    set role_id=excluded.role_id,active=true,permission_overrides='{}'::jsonb,updated_at=now()
  returning * into v_member;

  select id into v_staff_id from public.staff_profiles where id=p_user_id and business_id=v_invite.business_id;
  if v_staff_id is null and not exists(select 1 from public.staff_profiles where id=p_user_id) then
    insert into public.staff_profiles(id,username,role,active,email,display_name,business_id,phone,job_title,pin_hash,pin_digest)
    values(p_user_id,'staff-'||substr(replace(gen_random_uuid()::text,'-',''),1,12),'staff',true,
      v_email,v_invite.display_name,v_invite.business_id,v_invite.phone,v_invite.job_title,null,null)
    on conflict(id) do nothing;
    select id into v_staff_id from public.staff_profiles where id=p_user_id and business_id=v_invite.business_id;
  end if;

  insert into public.business_member_profiles(membership_id,business_id,user_id,display_name,email,phone,job_title,legacy_staff_profile_id)
  values(v_member.id,v_invite.business_id,p_user_id,v_invite.display_name,v_email,v_invite.phone,v_invite.job_title,v_staff_id)
  on conflict(business_id,user_id) do update
    set membership_id=excluded.membership_id,display_name=excluded.display_name,email=excluded.email,
      phone=excluded.phone,job_title=excluded.job_title,
      legacy_staff_profile_id=coalesce(excluded.legacy_staff_profile_id,public.business_member_profiles.legacy_staff_profile_id),
      updated_at=now();

  update public.business_invitations
  set auth_user_id=p_user_id,status='accepted',accepted_at=now(),updated_at=now()
  where id=v_invite.id and status='pending';

  insert into public.business_audit_logs(business_id,actor_user_id,action,target_type,target_id,details)
  values(v_invite.business_id,p_user_id,'team.invitation_accepted','business_invitation',v_invite.id::text,
    jsonb_build_object('role_id',v_invite.role_id,'invited_email',v_email));

  return jsonb_build_object('ok',true,'businessId',v_invite.business_id,'membershipId',v_member.id);
end;
$$;
revoke all on function public.accept_business_invitation(uuid,uuid) from public, anon, authenticated;
grant execute on function public.accept_business_invitation(uuid,uuid) to service_role;

alter table public.business_permissions enable row level security;
alter table public.business_roles enable row level security;
alter table public.business_role_permissions enable row level security;
alter table public.business_member_profiles enable row level security;
revoke all on public.business_permissions,public.business_roles,public.business_role_permissions,public.business_member_profiles from public,anon,authenticated;
grant all on public.business_permissions,public.business_roles,public.business_role_permissions,public.business_member_profiles to service_role;
grant all on public.business_members,public.business_invitations to service_role;
