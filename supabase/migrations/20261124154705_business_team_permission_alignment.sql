insert into public.business_permissions(permission_key,label,description,category,sensitive) values
('business.settings','Manage business settings','Legacy compatibility permission for business profile settings.','settings',true),
('operations.manage','Manage business operations','Create, update and remove business operations resources.','workspace',false),
('team.manage','Manage team access','Legacy compatibility permission for team management.','team',true),
('tax.view','View tax configuration','View tax settings supplied by the payment provider.','settings',true),
('customers.view_sensitive','View sensitive customer details','View customer contact details in payment records.','business',true)
on conflict(permission_key) do nothing;

insert into public.business_role_permissions(role_id,permission_key)
select r.id,p.permission_key
from public.business_roles r cross join public.business_permissions p
where (r.system_key='owner')
   or (r.system_key='admin' and p.permission_key in ('business.settings','operations.manage','team.manage','tax.view','customers.view_sensitive'))
   or (r.system_key='manager' and p.permission_key='operations.manage')
on conflict do nothing;
