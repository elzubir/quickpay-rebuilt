-- Use the same QuickPay brand defaults for newly created business workspaces.
-- Existing merchant-selected colours are deliberately left unchanged.
alter table public.businesses
  alter column brand_primary_color set default '#1F7655',
  alter column brand_accent_color set default '#C8F36D';
