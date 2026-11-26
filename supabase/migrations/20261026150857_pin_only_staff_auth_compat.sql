-- Compatibility layer for the original QuickPay staff authentication schema.
-- These statements are idempotent because the original baseline also contains
-- the columns for projects that were provisioned from the consolidated schema.

ALTER TABLE public.staff_profiles
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS display_name text,
  ADD COLUMN IF NOT EXISTS pin_hash text,
  ADD COLUMN IF NOT EXISTS pin_digest text;

UPDATE public.staff_profiles
SET display_name = COALESCE(NULLIF(BTRIM(display_name), ''), username)
WHERE display_name IS NULL OR BTRIM(display_name) = '';

ALTER TABLE public.staff_profiles
  ALTER COLUMN display_name SET NOT NULL;

ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS customer_email text,
  ADD COLUMN IF NOT EXISTS refunded_pence bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
