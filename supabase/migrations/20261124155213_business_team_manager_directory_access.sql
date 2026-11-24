insert into public.business_role_permissions(role_id,permission_key)
select id,'team.view' from public.business_roles
where system_key='manager' and archived_at is null
on conflict do nothing;
