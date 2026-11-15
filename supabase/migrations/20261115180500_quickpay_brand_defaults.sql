-- Align new workspace defaults with the current QuickPay visual system.
-- Update only the two exact legacy default pairs, preserving any merchant-selected colours.
update public.businesses
set brand_primary_color = '#0B704B'
where upper(brand_primary_color) in ('#6B55E8', '#1F7655');

update public.businesses
set brand_accent_color = '#D8F36A'
where upper(brand_accent_color) in ('#20B486', '#C8F36D');

alter table public.businesses
  alter column brand_primary_color set default '#0B704B',
  alter column brand_accent_color set default '#D8F36A';
