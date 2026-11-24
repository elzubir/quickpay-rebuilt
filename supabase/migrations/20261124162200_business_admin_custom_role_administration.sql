-- Built-in administrators can maintain custom roles. They can only
-- grant permissions they effectively possess, and cannot grant protected
-- ownership, business deletion, provider or role-administration permissions.
insert into public.business_role_permissions(role_id,permission_key)
select id,'team.manage_roles'
from public.business_roles
where system_key='admin' and archived_at is null
on conflict do nothing;

CREATE OR REPLACE FUNCTION public.ensure_business_default_roles(p_business_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    or (r.system_key = 'admin' and p.permission_key not in ('team.owner_transfer','business.delete','provider.manage'))
    or (r.system_key = 'manager' and p.permission_key = any(array[
      'overview.view','payments.view','payments.view_all','payments.export','operations.view','operations.view_all','operations.manage','team.view',
      'links.view','links.manage','products.view','products.manage','invoices.view','invoices.manage',
      'customers.view','locations.view','reports.view','activity.view','disputes.view','payouts.view','qr.view','tap.view'
    ]))
    or (r.system_key = 'collector' and p.permission_key = any(array[
      'overview.view','payments.view','operations.view','team.view','qr.view'
    ]))
  where r.business_id = p_business_id and r.system_key is not null
  on conflict do nothing;
end;
$function$
;
REVOKE ALL ON FUNCTION public.ensure_business_default_roles(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_business_default_roles(uuid) TO service_role;
