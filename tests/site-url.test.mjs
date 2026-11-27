import assert from "node:assert/strict";
import test from "node:test";
import { getCanonicalAppOrigin } from "../lib/site-url.mjs";

test("canonical app origin uses configured HTTPS domain and discards paths", () => {
  assert.equal(
    getCanonicalAppOrigin({ NEXT_PUBLIC_APP_URL: "https://quickpay.example.test/app", VERCEL_URL: "preview.example.test" }),
    "https://quickpay.example.test"
  );
});

test("canonical app origin uses Vercel URL when no public URL is configured", () => {
  assert.equal(
    getCanonicalAppOrigin({ VERCEL_URL: "quickpay-preview.vercel.app" }),
    "https://quickpay-preview.vercel.app"
  );
});

test("canonical app origin rejects insecure external URLs", () => {
  assert.throws(
    () => getCanonicalAppOrigin({ NEXT_PUBLIC_APP_URL: "http://quickpay.example.test" }),
    /must use HTTPS/
  );
});

test("canonical app origin rejects missing configuration", () => {
  assert.throws(() => getCanonicalAppOrigin({}), /Set NEXT_PUBLIC_APP_URL/);
});
