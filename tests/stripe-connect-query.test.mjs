import assert from "node:assert/strict";
import test from "node:test";
import { appendIndexedQueryParams } from "../lib/stripe-include-query.mjs";

test("Stripe v2 include parameters use explicit indexes", () => {
  const query = appendIndexedQueryParams(new URLSearchParams(), "include", [
    "configuration.merchant",
    "identity",
    "defaults",
    "requirements"
  ]);

  assert.equal(
    query.toString(),
    "include%5B0%5D=configuration.merchant&include%5B1%5D=identity&include%5B2%5D=defaults&include%5B3%5D=requirements"
  );
  assert.equal(query.has("include[]"), false);
  assert.equal(query.get("include[0]"), "configuration.merchant");
  assert.equal(query.get("include[3]"), "requirements");
});
