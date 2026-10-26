# Stripe Integration TODO

This file is the single source of truth for remaining Stripe Checkout setup steps.

## Values to Replace

The Checkout Session itself has no placeholder `mode` or `line_items` values: it preserves the existing one-time `payment` mode and dynamically creates the GBP line item from the amount entered by the customer.

**Files containing placeholders:**
- [.env.example](.env.example)

| Field | Current Value | What to Set |
|-------|---------------|-------------|
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | `pk_test_replace_me` | Your Stripe test/live publishable key for the environment. |
| `STRIPE_SECRET_KEY` | `sk_test_replace_me` | Your Stripe test/live secret key. Keep this server-only and never expose it to the browser. |
| `STRIPE_WEBHOOK_SECRET` | `whsec_replace_me` | The signing secret for the Stripe webhook endpoint used by this project. |

## Configured Parameters

The Checkout Studio parameters were applied to:
- [app/api/checkout/route.ts](app/api/checkout/route.ts)

| Parameter | Value |
|-----------|-------|
| `ui_mode` | `form` |
| `mode` | `payment` |
| `billing_address_collection` | `auto` |
| `phone_number_collection.enabled` | `false` |
| `automatic_tax.enabled` | `false` |
| `submit_type` | `auto` |
| `integration_identifier` | `custom_embedded_web_0001` |
| `line_items` | Existing dynamic GBP `price_data` line item preserved |

`payment_method_collection` is intentionally omitted because this is a one-time `payment` session; the supplied rule only includes it when `mode` is `subscription`.

`allow_promotion_codes` and `origin_context` are intentionally absent because they are not present in the current Field Intents.

The checkout and webhook server clients use API version `2026-09-30.endive`, matching the API version supported by the installed Stripe SDK typings and the current Stripe Dashboard version. This replaces the earlier `2026-03-25.dahlia` setting, which caused the TypeScript build to fail.

## Setup and Next Steps

1. Set `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET` in the deployment environment. Do not commit real keys.
2. Keep `NEXT_PUBLIC_APP_URL` configured for the deployed site where it is used elsewhere by the application.
3. Install dependencies so the updated `stripe` SDK (`^23.0.0`) is installed.
4. The browser loads Stripe.js directly from `https://js.stripe.com/dahlia/stripe.js`; it is not bundled or self-hosted.
5. Use Stripe test mode and test keys while validating checkout.
6. Confirm the existing Stripe webhook is configured in the Stripe Dashboard and points to `/api/stripe/webhook` with the matching signing secret.
7. Test the complete embedded flow: enter an amount/reference, create the session, verify the Stripe form renders inside the page, complete a test payment, and verify webhook delivery/ledger updates.
8. When moving to production, switch the publishable key, secret key, and webhook signing secret to the production values and verify the production webhook endpoint.

## Project Structure

No new server route was created. The existing integration was upgraded in place:

- [app/api/checkout/route.ts](app/api/checkout/route.ts) — creates the embedded Checkout Session and returns `client_secret` JSON.
- [app/api/stripe/webhook/route.ts](app/api/stripe/webhook/route.ts) — verifies signed webhook events and updates the Supabase payment ledger.
- [app/layout.tsx](app/layout.tsx) — loads Stripe.js directly from Stripe's Dahlia URL.
- [app/page.tsx](app/page.tsx) — initializes the embedded Checkout Form SDK, mounts the form, and confirms payments.
- [app/success/page.tsx](app/success/page.tsx) — existing page retained; embedded checkout no longer redirects to it as part of Session creation.
- [.env.example](.env.example) — documents the publishable key alongside existing server-only Stripe configuration.

## Flow Overview

1. The customer enters the payment amount, optional reference, and optional staff code.
2. The existing server-side checkout endpoint validates the inputs and staff code.
3. The server creates a `mode: "payment"`, `ui_mode: "form"` Checkout Session using API version `2026-09-30.endive` and returns its `client_secret` as JSON.
4. The browser initializes Stripe with `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, creates the Checkout Form SDK instance with the configured appearance, and mounts the form.
5. Stripe renders the payment form inside its hosted iframe. The confirm event calls the Checkout SDK's confirmation action.
6. The existing signed webhook remains responsible for recording verified payment results in the Supabase payment ledger.

## Testing

Use Stripe test mode and Stripe's official test card numbers. Never enter real card details into test mode. Verify both successful and declined test scenarios and confirm webhook delivery/ledger updates.

## Remaining Product/Operations Checks

- Replace the environment placeholders above with real Stripe credentials.
- Confirm the business's intended amount limits and dynamic line-item description.
- Confirm fulfillment/order tracking is triggered only from verified Stripe webhook events, not from the browser UI alone.
- Confirm payment references and staff attribution are carried through the existing payment ledger as intended.

## Resources

- [Stripe Support](https://support.stripe.com)
- [Stripe MCP documentation](https://docs.stripe.com/mcp)
