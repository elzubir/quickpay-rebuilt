export type PaymentAccessInput = {
  canViewAll: boolean;
  memberMembershipId: string | null;
  memberLegacyStaffProfileId: string | null;
  paymentMembershipId: string | null;
  paymentStaffId: string | null;
};

export function canMemberViewPayment(input: PaymentAccessInput): boolean;
export function memberPaymentOrFilter(memberMembershipId: string, memberLegacyStaffProfileId?: string | null): string;
