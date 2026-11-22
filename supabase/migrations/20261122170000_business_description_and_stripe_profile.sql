alter table public.businesses
  add column if not exists business_description text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'businesses_business_description_length_check'
      and conrelid = 'public.businesses'::regclass
  ) then
    alter table public.businesses
      add constraint businesses_business_description_length_check
      check (business_description is null or length(trim(business_description)) between 20 and 500);
  end if;
end $$;

create or replace function public.quickpay_create_business_workspace(
  p_owner_user_id uuid,
  p_name text,
  p_legal_name text,
  p_business_type text,
  p_industry text,
  p_business_description text,
  p_company_number text,
  p_website_url text,
  p_support_email text,
  p_support_phone text,
  p_slug text,
  p_address_line_1 text,
  p_address_line_2 text,
  p_city text,
  p_postcode text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_business public.businesses%rowtype;
begin
  if p_owner_user_id is null then raise exception 'A business owner is required'; end if;
  if p_name is null or length(btrim(p_name)) not between 2 and 120 then raise exception 'Business trading name must contain 2 to 120 characters'; end if;
  if p_legal_name is null or length(btrim(p_legal_name)) not between 2 and 160 then raise exception 'Legal business name must contain 2 to 160 characters'; end if;
  if p_business_type is null or p_business_type not in ('sole_trader','limited_company','partnership','llp','charity','other') then raise exception 'Invalid business type'; end if;
  if p_industry is null or length(btrim(p_industry)) not between 2 and 80 then raise exception 'Business industry must contain 2 to 80 characters'; end if;
  if p_business_description is null or length(btrim(p_business_description)) not between 20 and 500 then raise exception 'Business description must contain 20 to 500 characters'; end if;
  if p_support_email is null or length(p_support_email) > 254 or p_support_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'A valid business support email is required'; end if;
  if p_website_url is not null and (length(p_website_url) > 500 or p_website_url !~ '^https://') then raise exception 'Business website must be a valid HTTPS URL'; end if;
  if p_slug is null or length(p_slug) > 64 or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Invalid business slug'; end if;

  insert into public.businesses (
    owner_user_id, name, legal_name, business_type, industry, business_description,
    company_number, website_url, support_email, support_phone, slug, status, country_code, currency
  ) values (
    p_owner_user_id, btrim(p_name), btrim(p_legal_name), p_business_type, btrim(p_industry), btrim(p_business_description),
    nullif(btrim(coalesce(p_company_number,'')), ''), nullif(btrim(coalesce(p_website_url,'')), ''),
    lower(btrim(p_support_email)), nullif(btrim(coalesce(p_support_phone,'')), ''),
    p_slug, 'setup', 'GB', 'GBP'
  ) returning * into v_business;

  insert into public.business_members (business_id, user_id, role, active)
  values (v_business.id, p_owner_user_id, 'owner', true);
  insert into public.business_tax_settings (business_id, tax_country_code)
  values (v_business.id, 'GB');
  insert into public.business_locations (
    business_id, name, address_line_1, address_line_2, city, postcode, country_code, is_default, active
  ) values (
    v_business.id, 'Main location',
    nullif(btrim(coalesce(p_address_line_1,'')), ''), nullif(btrim(coalesce(p_address_line_2,'')), ''),
    nullif(btrim(coalesce(p_city,'')), ''), nullif(btrim(coalesce(p_postcode,'')), ''),
    'GB', true, true
  );
  insert into public.business_audit_logs (business_id, actor_user_id, action, target_type, target_id, details)
  values (v_business.id, p_owner_user_id, 'business.created', 'business', v_business.id::text,
    jsonb_build_object('source', 'workspace_onboarding'));

  return jsonb_build_object(
    'id', v_business.id, 'name', v_business.name, 'legal_name', v_business.legal_name,
    'business_type', v_business.business_type, 'industry', v_business.industry,
    'business_description', v_business.business_description, 'website_url', v_business.website_url,
    'company_number', v_business.company_number, 'slug', v_business.slug, 'status', v_business.status,
    'logo_url', v_business.logo_url, 'brand_primary_color', v_business.brand_primary_color,
    'brand_accent_color', v_business.brand_accent_color, 'support_email', v_business.support_email,
    'support_phone', v_business.support_phone, 'country_code', v_business.country_code,
    'currency', v_business.currency, 'role', 'owner'
  );
end;
$function$;

revoke all on function public.quickpay_create_business_workspace(
  uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,text
) from public, anon, authenticated;
grant execute on function public.quickpay_create_business_workspace(
  uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,text
) to service_role;

comment on function public.quickpay_create_business_workspace(
  uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,text
) is 'Creates a complete business workspace with a required business description for Stripe profile prefill.';
