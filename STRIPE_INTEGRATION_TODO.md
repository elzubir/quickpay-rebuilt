# Stripe Integration Status

## Current checkout architecture

QuickPay now uses **Stripe-hosted Checkout** rather than the old embedded Checkout Form SDK. The customer is redirected to the URL returned by Stripe, then returned to the canonical QuickPay success or cancellation page.

- `app/api/checkout/route.ts` validates the amount and optional staff code, creates the hosted Checkout Session, and returns its URL.
- `app/page.tsx` redirects to the hosted Checkout URL. It does not need the publishable key to start this hosted flow.
- `app/api/stripe/webhook/route.ts` verifies Stripe's signed events and updates the Supabase payment ledger.
- The Checkout Session now carries the payment reference and staff ID in metadata for webhook ledger attribution.

## Wallet payment methods

Checkout Sessions should use Stripe Dashboard-managed dynamic payment methods. Do not pass `allowed_payment_method_types` unless deliberately overriding the Dashboard-managed list; doing so previously restricted the session to `card` and bypassed dynamic selection. Apple Pay and Google Pay remain conditional on Stripe account settings and customer device/browser/wallet eligibility.

## Environment configuration

Set these in Vercel for the correct environment. Never commit real secrets.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Canonical HTTPS QuickPay production URL used for Stripe success/cancel redirects. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Public Stripe key; still used by legacy embedded-form code but not required to create hosted Checkout. |
| `STRIPE_SECRET_KEY` | Server-only Stripe secret key matching the intended live/test environment. |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for `/api/stripe/webhook`. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service role key. |

The Checkout route falls back to `https://quickpay-rebuilt.vercel.app` if `NEXT_PUBLIC_APP_URL` is missing or not HTTPS. Set the variable to the real production domain if a custom domain is used.

## Verification checklist

1. Confirm the latest Vercel production deployment is successful.
2. In Stripe live mode, confirm Apple Pay and Google Pay are enabled in the payment-method configuration.
3. Test from compatible browsers/devices with a wallet containing an active card; wallet buttons are not guaranteed to appear on every device.
4. Verify the Checkout Session has the intended success/cancel URLs and does not contain a hard-coded `allowed_payment_method_types` list.
5. Complete a small, authorised live payment only when ready, or validate in Stripe test mode with matching test keys.
6. Confirm Stripe webhook deliveries to `/api/stripe/webhook` succeed and the Supabase ledger records only verified paid sessions.

## Known limits

A successful redirect alone is not proof of payment. The verified Stripe webhook remains the source of truth for paid ledger records. If Stripe Checkout shows a generic payment-processing error, inspect the corresponding Checkout Session, PaymentIntent (if created), Stripe event log, and Vercel function logs before concluding the payment was declined.
