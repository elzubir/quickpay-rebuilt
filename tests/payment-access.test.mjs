import assert from "node:assert/strict";
import test from "node:test";
import { canMemberViewPayment } from "../lib/payment-access.mjs";

test("payment detail access allows the member's own membership attribution", () => {
  assert.equal(canMemberViewPayment({
    canViewAll: false,
    memberMembershipId: "member-a",
    memberLegacyStaffProfileId: null,
    paymentMembershipId: "member-a",
    paymentStaffId: "legacy-b"
  }), true);
});

test("payment detail access supports linked legacy staff attribution", () => {
  assert.equal(canMemberViewPayment({
    canViewAll: false,
    memberMembershipId: "member-a",
    memberLegacyStaffProfileId: "staff-a",
    paymentMembershipId: null,
    paymentStaffId: "staff-a"
  }), true);
});

test("payment detail access denies another member's payment", () => {
  assert.equal(canMemberViewPayment({
    canViewAll: false,
    memberMembershipId: "member-a",
    memberLegacyStaffProfileId: "staff-a",
    paymentMembershipId: "member-b",
    paymentStaffId: "staff-b"
  }), false);
});

test("payment detail access denies missing membership identity", () => {
  assert.equal(canMemberViewPayment({
    canViewAll: false,
    memberMembershipId: null,
    memberLegacyStaffProfileId: "staff-a",
    paymentMembershipId: null,
    paymentStaffId: "staff-a"
  }), false);
});

test("payment detail access preserves the explicit view-all permission", () => {
  assert.equal(canMemberViewPayment({
    canViewAll: true,
    memberMembershipId: "member-a",
    memberLegacyStaffProfileId: null,
    paymentMembershipId: "member-b",
    paymentStaffId: "staff-b"
  }), true);
});
