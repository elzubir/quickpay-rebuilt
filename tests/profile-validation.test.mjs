import assert from "node:assert/strict";
import test from "node:test";
import { normaliseProfilePatch } from "../lib/profile-validation.mjs";

test("profile validation normalises whitespace and optional phone", () => {
  assert.deepEqual(
    normaliseProfilePatch({ fullName: "  Anas   Zaid ", phone: "+44 7700 900123", timezone: "Europe/London" }),
    { ok: true, value: { fullName: "Anas Zaid", phone: "+44 7700 900123", timezone: "Europe/London" } }
  );
});

test("profile validation accepts an empty optional phone", () => {
  assert.deepEqual(
    normaliseProfilePatch({ fullName: "A. Zaid", phone: "", timezone: "Europe/London" }),
    { ok: true, value: { fullName: "A. Zaid", phone: null, timezone: "Europe/London" } }
  );
});

test("profile validation rejects short names and invalid phone numbers", () => {
  assert.equal(normaliseProfilePatch({ fullName: "A", phone: "", timezone: "Europe/London" }).ok, false);
  assert.equal(normaliseProfilePatch({ fullName: "Anas Zaid", phone: "abc", timezone: "Europe/London" }).ok, false);
});

test("profile validation rejects invalid time zones and unrecognised fields", () => {
  assert.equal(normaliseProfilePatch({ fullName: "Anas Zaid", phone: null, timezone: "Mars/Olympus" }).ok, false);
  assert.equal(normaliseProfilePatch({ fullName: "Anas Zaid", phone: null, timezone: "Europe/London", role: "owner" }).ok, false);
});
