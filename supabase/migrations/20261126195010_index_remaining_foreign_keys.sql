-- Cover the remaining foreign keys reported by the Supabase performance advisor.
-- Composite QR indexes follow the exact column order of their foreign-key constraints.

CREATE INDEX IF NOT EXISTS business_invitations_location_fk_idx
  ON public.business_invitations (business_location_id);
CREATE INDEX IF NOT EXISTS business_invitations_role_fk_idx
  ON public.business_invitations (role_id);

CREATE INDEX IF NOT EXISTS business_member_profiles_location_fk_idx
  ON public.business_member_profiles (business_location_id);
CREATE INDEX IF NOT EXISTS business_member_profiles_legacy_staff_fk_idx
  ON public.business_member_profiles (legacy_staff_profile_id);

CREATE INDEX IF NOT EXISTS business_members_removed_by_fk_idx
  ON public.business_members (removed_by);
CREATE INDEX IF NOT EXISTS business_members_role_fk_idx
  ON public.business_members (role_id);
CREATE INDEX IF NOT EXISTS business_members_suspended_by_fk_idx
  ON public.business_members (suspended_by);

CREATE INDEX IF NOT EXISTS business_payment_checkouts_location_fk_idx
  ON public.business_payment_checkouts (business_location_id);
CREATE INDEX IF NOT EXISTS business_payment_checkouts_membership_fk_idx
  ON public.business_payment_checkouts (membership_id);
CREATE INDEX IF NOT EXISTS business_payment_checkouts_qr_fk_idx
  ON public.business_payment_checkouts (qr_code_id);

CREATE INDEX IF NOT EXISTS business_qr_codes_location_scope_fk_idx
  ON public.business_qr_codes (business_location_id, business_id);
CREATE INDEX IF NOT EXISTS business_qr_codes_membership_scope_fk_idx
  ON public.business_qr_codes (membership_id, business_id);

CREATE INDEX IF NOT EXISTS business_roles_created_by_fk_idx
  ON public.business_roles (created_by);

CREATE INDEX IF NOT EXISTS payment_transactions_location_fk_idx
  ON public.payment_transactions (business_location_id);
CREATE INDEX IF NOT EXISTS payment_transactions_membership_fk_idx
  ON public.payment_transactions (membership_id);
CREATE INDEX IF NOT EXISTS payment_transactions_qr_fk_idx
  ON public.payment_transactions (qr_code_id);

CREATE INDEX IF NOT EXISTS qr_scans_location_fk_idx
  ON public.qr_scans (business_location_id);
CREATE INDEX IF NOT EXISTS qr_scans_membership_fk_idx
  ON public.qr_scans (membership_id);

CREATE INDEX IF NOT EXISTS staff_qr_codes_staff_fk_idx
  ON public.staff_qr_codes (staff_id);
