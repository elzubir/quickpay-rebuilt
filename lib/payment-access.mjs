/**
 * Decide whether a member may view a payment detail.
 * Membership attribution is authoritative; the legacy staff-profile link is
 * retained only to read historical payments that predate membership-scoped QR.
 */
export function canMemberViewPayment({
  canViewAll,
  memberMembershipId,
  memberLegacyStaffProfileId,
  paymentMembershipId,
  paymentStaffId
}) {
  if (canViewAll) return true;
  if (typeof memberMembershipId !== "string" || !memberMembershipId) return false;
  if (paymentMembershipId === memberMembershipId) return true;
  return Boolean(
    memberLegacyStaffProfileId &&
    paymentStaffId &&
    paymentStaffId === memberLegacyStaffProfileId
  );
}
