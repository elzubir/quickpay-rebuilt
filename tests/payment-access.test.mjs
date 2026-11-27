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

test("member payment query filters use membership and mapped legacy staff IDs", async () => {
  const { memberPaymentOrFilter } = await import("../lib/payment-access.mjs");
  assert.equal(
    memberPaymentOrFilter("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"),
    "membership_id.eq.11111111-1111-4111-8111-111111111111,and(membership_id.is.null,staff_id.eq.22222222-2222-4222-8222-222222222222)"
  );
});

test("member payment query falls back to membership only without legacy mapping", async () => {
  const { memberPaymentOrFilter } = await import("../lib/payment-access.mjs");
  assert.equal(
    memberPaymentOrFilter("11111111-1111-4111-8111-111111111111", null),
    "membership_id.eq.11111111-1111-4111-8111-111111111111"
  );
});

test("member payment filters reject invalid interpolated identifiers", async () => {
  const { memberPaymentOrFilter } = await import("../lib/payment-access.mjs");
  assert.throws(() => memberPaymentOrFilter("x),or(id.not.is.null"), TypeError);
});

test("payment detail denies a conflicting membership even when legacy staff ID matches", () => {
  assert.equal(canMemberViewPayment({
    canViewAll: false,
    memberMembershipId: "member-a",
    memberLegacyStaffProfileId: "staff-a",
    paymentMembershipId: "member-b",
    paymentStaffId: "staff-a"
  }), false);
});
