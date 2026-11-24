-- Pin all service-only SECURITY DEFINER routines to an empty search path.
-- Their table and helper references are schema-qualified, so caller-controlled
-- objects cannot shadow names resolved by privileged functions.
ALTER FUNCTION public.accept_business_invitation(uuid,uuid) SET search_path = '';
ALTER FUNCTION public.ensure_business_default_roles(uuid) SET search_path = '';
ALTER FUNCTION public.quickpay_actor_can_manage_roles(uuid,uuid) SET search_path = '';
ALTER FUNCTION public.quickpay_actor_has_permission(uuid,uuid,text) SET search_path = '';
ALTER FUNCTION public.quickpay_archive_business_role(uuid,uuid,uuid) SET search_path = '';
ALTER FUNCTION public.quickpay_create_business_role(uuid,uuid,text,text,text[]) SET search_path = '';
ALTER FUNCTION public.quickpay_manage_business_membership(uuid,uuid,uuid,uuid,text,jsonb) SET search_path = '';
ALTER FUNCTION public.quickpay_update_business_role(uuid,uuid,uuid,text,text,text[]) SET search_path = '';
ALTER FUNCTION public.trg_resolve_business_member_role() SET search_path = '';
ALTER FUNCTION public.trg_seed_business_roles() SET search_path = '';
