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
5. Validate only in Stripe test mode with a matching `sk_test_` key. Do not use live keys or perform live charges from this project.
6. Confirm Stripe webhook deliveries to `/api/stripe/webhook` succeed and the Supabase ledger records only verified paid sessions.

## Known limits

A successful redirect alone is not proof of payment. The verified Stripe webhook remains the source of truth for paid ledger records. If Stripe Checkout shows a generic payment-processing error, inspect the corresponding Checkout Session, PaymentIntent (if created), Stripe event log, and Vercel function logs before concluding the payment was declined.


## Multi-business Connect implementation (feature branch)

The branch `feature/connect-direct-payments-2026-11-21` adds the first test-only multi-business Connect path:

- Accounts v2 merchant connected account creation with a full Stripe Dashboard.
- Direct charges with Stripe-managed processing fees and Stripe-managed negative-balance liability.
- Stripe-hosted onboarding and a server-side status refresh route.
- A customer-facing staff QR checkout and public payment-link checkout, both creating direct Checkout Sessions on that business's connected account.
- Fixed-price and customer-choice payment links with optional tips, base/tip attribution, customer status polling, and tip-aware ledger/export rows.
- A provider-independent checkout/refund interface, with a Stripe adapter as the first implementation.
- Connected-account webhook handling for paid/failed/expired Checkout Sessions and cumulative refunds.
- Business-scoped ledger rows and owner/admin test refund actions.

The Supabase migration has been applied to the linked project as version `20261121150643` and the GitHub migration filename now matches that recorded version: `supabase/migrations/20261121150643_quickpay_connect_direct_payments.sql`.

The follow-up migration `20261121153248_quickpay_payment_link_checkout_attribution_and_tips` is applied and checked in under the same versioned filename. It adds payment-link attribution, base/tip amounts and supporting indexes. The application requires both Accounts v2 card-payments and payouts capabilities before a connected account is marked active. Payment-link tips are displayed as a separate line item at Stripe Checkout and are recorded separately in the QuickPay ledger.

### Preview-only Connect environment

Configure these only in the Vercel **Preview** environment for the Connect branch. The existing production Stripe key and legacy webhook secret are not substitutes.

| Variable | Preview value / purpose |
|---|---|
| `STRIPE_SECRET_KEY` | A dedicated Stripe **test** secret beginning `sk_test_`; do not copy/decrypt the production key. |
| `STRIPE_CONNECT_ENABLED` | Leave `false` until the test key and both Connect webhook destinations are ready; then use `true` for test-only checkout testing. |
| `STRIPE_CONNECT_TEST_MODE_ONLY` | Must remain `true`. |
| `STRIPE_CONNECT_WEBHOOK_SECRET` | Signing secret for the connected-accounts event destination. |
| `STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET` | Signing secret for the platform Accounts v2 thin-event destination. |
| `NEXT_PUBLIC_APP_URL` | Optional Preview canonical HTTPS URL. When unset, Connect redirects use the current Vercel deployment URL. |

Do not add real API keys or live signing secrets to Preview. The application also rejects a live secret while the test-only guard is active.

Before the branch can be used for end-to-end test payments:

1. Have an eligible adult platform representative configure a dedicated Stripe test-mode secret (`sk_test_`) and webhook signing secrets directly in Vercel Preview. Do not copy or decrypt the production Stripe secret.
2. Keep `STRIPE_CONNECT_TEST_MODE_ONLY=true`; only set `STRIPE_CONNECT_ENABLED=true` after the Preview environment contains a valid test secret and both webhook destinations are configured.
3. Configure `/api/stripe/connect-webhook` as a **Connected accounts** snapshot-event destination for direct-charge Checkout and refund events, using `STRIPE_CONNECT_WEBHOOK_SECRET`.
4. Configure a separate **Your account** event destination at `/api/stripe/connect-platform-webhook` for Accounts v2 thin account notifications using `STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET`. Keep `/api/stripe/webhook` for the legacy platform Checkout webhook.
5. Test connected-account onboarding, payment QR checkout, fixed and customer-choice payment links, signed success/failure/expiry events, full and partial refunds, duplicate webhook delivery, refund reservation concurrency, retry behavior, and cross-business isolation using Stripe test data only.

The code path includes public checkout-status polling for QR and payment-link returns, and Checkout request retries reuse idempotency keys. Payment links with recorded checkout attempts cannot be deleted; they can be paused without losing payment attribution. The customer return URL is never treated as proof of payment; the signed provider webhook updates the ledger.

Not yet implemented: OAuth or migration of an existing standalone Stripe account as an account in its own right (this flow creates a new connected account and can reuse existing legal-entity details during Stripe-hosted onboarding); dispute lifecycle, evidence submission and dispute notifications; full payout reconciliation; automated support tooling for ambiguous refund reservations; native Tap to Pay; additional provider adapters.

**Live payments remain explicitly disabled.** Do not replace the test secret with a live key or disable the test-only guard. Provider verification and legal/platform eligibility require an authorised adult business representative and direct provider approval.
