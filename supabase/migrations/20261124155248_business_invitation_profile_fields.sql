alter table public.business_invitations
  add column if not exists department text,
  add column if not exists business_location_id uuid references public.business_locations(id) on delete set null;

-- The latest function body is included here from the applied database migration.
CREATE OR REPLACE FUNCTION public.accept_business_invitation(p_invitation_id uuid,p_user_id uuid)
returns jsonb language plpgsql security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_invite public.business_invitations%rowtype;
  v_email text;
  v_confirmed_at timestamptz;
  v_member public.business_members%rowtype;
  v_staff_id uuid;
begin
  select lower(email),email_confirmed_at into v_email,v_confirmed_at from auth.users where id=p_user_id;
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

  insert into public.business_members(business_id,user_id,role,role_id,active,permissions,permission_overrides,removed_at,removed_by,suspended_at,suspended_by)
  values(v_invite.business_id,p_user_id,'collector',v_invite.role_id,true,'{}'::jsonb,'{}'::jsonb,null,null,null,null)
  on conflict(business_id,user_id) do update
    set role_id=excluded.role_id,active=true,permissions='{}'::jsonb,permission_overrides='{}'::jsonb,
        removed_at=null,removed_by=null,suspended_at=null,suspended_by=null,updated_at=now()
  returning * into v_member;

  select id into v_staff_id from public.staff_profiles where id=p_user_id and business_id=v_invite.business_id;
  if v_staff_id is null and not exists(select 1 from public.staff_profiles where id=p_user_id) then
    insert into public.staff_profiles(id,username,role,active,email,display_name,business_id,phone,job_title,pin_hash,pin_digest)
    values(p_user_id,'staff-'||substr(replace(gen_random_uuid()::text,'-',''),1,12),'staff',true,
      v_email,v_invite.display_name,v_invite.business_id,v_invite.phone,v_invite.job_title,null,null)
    on conflict(id) do nothing;
    select id into v_staff_id from public.staff_profiles where id=p_user_id and business_id=v_invite.business_id;
  end if;

  insert into public.business_member_profiles(
    membership_id,business_id,user_id,display_name,email,phone,job_title,department,business_location_id,legacy_staff_profile_id
  ) values (
    v_member.id,v_invite.business_id,p_user_id,v_invite.display_name,v_email,v_invite.phone,
    v_invite.job_title,v_invite.department,v_invite.business_location_id,v_staff_id
  )
  on conflict(business_id,user_id) do update
  set membership_id=excluded.membership_id,display_name=excluded.display_name,email=excluded.email,
      phone=excluded.phone,job_title=excluded.job_title,department=excluded.department,
      business_location_id=excluded.business_location_id,
      legacy_staff_profile_id=coalesce(excluded.legacy_staff_profile_id,public.business_member_profiles.legacy_staff_profile_id),
      updated_at=now();

  update public.business_invitations set auth_user_id=p_user_id,status='accepted',accepted_at=now(),updated_at=now()
  where id=v_invite.id and status='pending';

  insert into public.business_audit_logs(business_id,actor_user_id,action,target_type,target_id,details)
  values(v_invite.business_id,p_user_id,'team.invitation_accepted','business_invitation',v_invite.id::text,
    jsonb_build_object('role_id',v_invite.role_id,'invited_email',v_email));
  return jsonb_build_object('ok',true,'businessId',v_invite.business_id,'membershipId',v_member.id);
end;
$$;
revoke all on function public.accept_business_invitation(uuid,uuid) from public, anon, authenticated;
grant execute on function public.accept_business_invitation(uuid,uuid) to service_role;
