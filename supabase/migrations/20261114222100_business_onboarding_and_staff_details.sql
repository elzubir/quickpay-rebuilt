alter table public.businesses
  add column if not exists legal_name text,
  add column if not exists business_type text not null default 'sole_trader',
  add column if not exists industry text,
  add column if not exists website_url text,
  add column if not exists company_number text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'businesses_business_type_check' and conrelid = 'public.businesses'::regclass) then
    alter table public.businesses add constraint businesses_business_type_check
      check (business_type in ('sole_trader', 'limited_company', 'partnership', 'llp', 'charity', 'other'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'businesses_legal_name_length_check' and conrelid = 'public.businesses'::regclass) then
    alter table public.businesses add constraint businesses_legal_name_length_check
      check (legal_name is null or length(trim(legal_name)) between 2 and 160);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'businesses_industry_length_check' and conrelid = 'public.businesses'::regclass) then
    alter table public.businesses add constraint businesses_industry_length_check
      check (industry is null or length(trim(industry)) <= 80);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'businesses_website_url_length_check' and conrelid = 'public.businesses'::regclass) then
    alter table public.businesses add constraint businesses_website_url_length_check
      check (website_url is null or length(website_url) <= 500);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'businesses_company_number_length_check' and conrelid = 'public.businesses'::regclass) then
    alter table public.businesses add constraint businesses_company_number_length_check
      check (company_number is null or length(trim(company_number)) <= 32);
  end if;
end $$;

alter table public.staff_profiles
  add column if not exists phone text,
  add column if not exists job_title text;

alter table public.business_tax_settings
  add column if not exists vat_scheme text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'business_tax_settings_vat_scheme_check' and conrelid = 'public.business_tax_settings'::regclass) then
    alter table public.business_tax_settings add constraint business_tax_settings_vat_scheme_check
      check (vat_scheme is null or vat_scheme in ('standard', 'flat_rate', 'cash_accounting', 'annual_accounting'));
  end if;
end $$;
