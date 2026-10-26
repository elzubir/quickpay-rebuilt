# Stripe Integration TODO

This file is the single source of truth for remaining Stripe Checkout setup steps.

## Values to Replace

No placeholder values were introduced by this integration. The existing Checkout Session already uses a real dynamic `line_items` price definition and real success/cancel URLs.

**Files containing placeholders:**
- None.

## Configured Parameters

The Checkout Studio parameters were applied to:
- [app/api/checkout/route.ts](app/api/checkout/route.ts)

| Parameter | Value |
|-----------|-------|
| ui_mode | hosted |
| mode | payment |
| billing_address_collection | auto |
| phone_number_collection.enabled | false |
| automatic_tax.enabled | false |
| allow_promotion_codes | false |
| submit_type | auto |
| integration_identifier | hosted_web_0001 |
| origin_context | web |

`payment_method_collection` is intentionally omitted because this Checkout Session uses `mode: "payment"`; the configured rule only includes it for subscriptions.

The project uses Stripe SDK `17.7.0`, so the configured `ui_mode` is `hosted` rather than `hosted_page`.

## Setup and Next Steps

- Set `STRIPE_SECRET_KEY` in the deployment environment. Never commit secret keys.
- Keep the existing `NEXT_PUBLIC_APP_URL` configured for the deployed site so the success and cancel URLs resolve to the correct domain. If it is absent, the checkout route falls back to the request origin.
- Use Stripe test mode and test keys while validating checkout.
- Confirm the existing Stripe webhook is configured in the Stripe Dashboard and points to the project's `/api/stripe/webhook` endpoint before relying on verified payment fulfillment.
- Test the complete flow: enter an amount/reference, start checkout, complete a Stripe test payment, return to `/success`, and verify the existing webhook/payment ledger handling.
- When moving to production, replace the test Stripe secret with the production secret and verify the production webhook endpoint/signing secret.

## Project Structure

No new application route or infrastructure was created. The existing Checkout endpoint was updated in place:

- [app/api/checkout/route.ts](app/api/checkout/route.ts) — creates the hosted Stripe Checkout Session.
- [app/api/stripe/webhook/route.ts](app/api/stripe/webhook/route.ts) — existing Stripe webhook/payment handling.
- [app/success/page.tsx](app/success/page.tsx) — existing post-checkout success page.

## Flow Overview

1. The customer submits the QuickPay payment amount and optional reference.
2. The existing server-side checkout endpoint validates the amount and staff code.
3. The server creates a Stripe Checkout Session in `payment` mode using the configured Checkout Studio parameters.
4. Stripe hosts the payment page and redirects the customer to the existing success URL after checkout or back to the existing cancel URL if checkout is cancelled.
5. The existing webhook handles Stripe payment events and the project's verified-payment flow.

## Testing

Use Stripe test mode and Stripe's official test payment details. Do not use real card details in test mode.

## Remaining Product/Operations Checks

- Confirm the actual Stripe products/prices and payment amounts match the business's intended pricing model.
- Confirm fulfillment/order tracking is triggered only from verified Stripe webhook events, not from the browser success redirect alone.
- Confirm payment references are carried through the existing payment ledger and receipt/email flow as intended.

## Resources

- [Stripe Support](https://support.stripe.com)
- [Stripe MCP documentation](https://docs.stripe.com/mcp)
