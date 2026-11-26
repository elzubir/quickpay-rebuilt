-- Keep PIN digests unique so a staff credential cannot map to two profiles.
CREATE UNIQUE INDEX IF NOT EXISTS staff_profiles_pin_digest_unique
  ON public.staff_profiles (pin_digest)
  WHERE pin_digest IS NOT NULL;
