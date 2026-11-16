-- Align new merchant brand defaults with the current QuickPay identity.
-- Existing merchant-selected colours are intentionally left unchanged.
alter table public.businesses
  alter column brand_primary_color set default '#405CF5',
  alter column brand_accent_color set default '#FF805C';
