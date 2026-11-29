import assert from "node:assert/strict";
import test from "node:test";
import { hasRecentAuthentication } from "../lib/business-session-auth.mjs";

function makeToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return header + "." + body + ".signature";
}

const nowMs = 1_800_000_000_000;
const nowSeconds = nowMs / 1000;

test("accepts a recent password authentication from the Supabase AMR claim", () => {
  const token = makeToken({ amr: [{ method: "password", timestamp: nowSeconds - 30 }] });
  assert.equal(hasRecentAuthentication(token, nowMs), true);
});

test("accepts a recent OTP or magic-link authentication", () => {
  const otp = makeToken({ amr: [{ method: "otp", timestamp: nowSeconds - 90 }] });
  const magicLink = makeToken({ amr: [{ method: "magiclink", timestamp: nowSeconds - 90 }] });
  assert.equal(hasRecentAuthentication(otp, nowMs), true);
  assert.equal(hasRecentAuthentication(magicLink, nowMs), true);
});

test("does not mistake token refresh for a fresh sign-in", () => {
  const token = makeToken({ amr: [{ method: "token_refresh", timestamp: nowSeconds - 1 }] });
  assert.equal(hasRecentAuthentication(token, nowMs), false);
});

test("rejects an old authentication even when a refreshed token was just issued", () => {
  const token = makeToken({
    iat: nowSeconds,
    amr: [{ method: "password", timestamp: nowSeconds - 11 * 60 }]
  });
  assert.equal(hasRecentAuthentication(token, nowMs), false);
});

test("rejects future, missing, and malformed authentication timestamps", () => {
  assert.equal(hasRecentAuthentication(makeToken({
    amr: [{ method: "password", timestamp: nowSeconds + 5 }]
  }), nowMs), false);
  assert.equal(hasRecentAuthentication(makeToken({ auth_time: nowSeconds }), nowMs), false);
  assert.equal(hasRecentAuthentication("not-a-jwt", nowMs), false);
});
