import test from "node:test";
import assert from "node:assert/strict";
import { hasAccessibleContrastOnWhite } from "../lib/color-contrast.mjs";

test("brand primary colours meet WCAG AA contrast against white", () => {
  assert.equal(hasAccessibleContrastOnWhite("#176B58"), true);
  assert.equal(hasAccessibleContrastOnWhite("#172A27"), true);
  assert.equal(hasAccessibleContrastOnWhite("#D9E8DF"), false);
  assert.equal(hasAccessibleContrastOnWhite("#FFFFFF"), false);
});

test("contrast validation rejects malformed colours and invalid thresholds", () => {
  assert.equal(hasAccessibleContrastOnWhite("green"), false);
  assert.equal(hasAccessibleContrastOnWhite("#12345"), false);
  assert.equal(hasAccessibleContrastOnWhite(null), false);
  assert.equal(hasAccessibleContrastOnWhite("#176B58", 0), false);
});
