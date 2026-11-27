/**
 * Return a PostgREST OR filter containing only the current member's modern
 * membership attribution and (for historical rows) their linked legacy staff
 * profile. Identifiers are sourced from verified server-side database rows
 * and still validated before they are interpolated into the filter grammar.
 */
export function memberPaymentOrFilter(memberMembershipId, memberLegacyStaffProfileId) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (typeof memberMembershipId !== "string" || !uuid.test(memberMembershipId)) {
    throw new TypeError("A verified membership ID is required.");
  }
  const filters = [`membership_id.eq.${memberMembershipId}`];
  if (typeof memberLegacyStaffProfileId === "string" && uuid.test(memberLegacyStaffProfileId)) {
    filters.push(`and(membership_id.is.null,staff_id.eq.${memberLegacyStaffProfileId})`);
  }
  return filters.join(",");
}

/**
 * Decide whether a member may view a payment detail.
 * Membership attribution is authoritative. Legacy staff attribution is
 * accepted only for rows that have no membership attribution at all.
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
  if (paymentMembershipId) return paymentMembershipId === memberMembershipId;
  return Boolean(
    memberLegacyStaffProfileId &&
    paymentStaffId &&
    paymentStaffId === memberLegacyStaffProfileId
  );
}
