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
2. In Stripe test mode, confirm the configured payment methods include the options you intend to test. Do not use live mode for these checks.
3. Test from compatible browsers/devices with a wallet containing an active card; wallet buttons are not guaranteed to appear on every device.
4. Verify the Checkout Session has the intended success/cancel URLs and does not contain a hard-coded `allowed_payment_method_types` list.
5. Validate only in Stripe test mode with a matching `sk_test_` key. Do not use live keys or perform live charges from this project.
6. Confirm Stripe webhook deliveries to `/api/stripe/webhook` succeed and the Supabase ledger records only verified paid sessions.

## Known limits

A successful redirect alone is not proof of payment. The verified Stripe webhook remains the source of truth for paid ledger records. If Stripe Checkout shows a generic payment-processing error, inspect the corresponding Checkout Session, PaymentIntent (if created), Stripe event log, and Vercel function logs before concluding the payment was declined.


## Multi-business Connect implementation on main

The test-only multi-business direct-payment implementation is now committed to main. It is not a feature-branch-only prototype.

### Implemented

- Stripe Accounts v2 merchant connected-account creation with a Full Stripe Dashboard.
- Direct charges on each business connected account. Stripe collects payment processing fees from the connected merchant and is responsible for connected-account negative balances.
- Stripe-hosted onboarding links and server-side capability/status refresh.
- Business QR Checkout and fixed/customer-choice payment-link Checkout.
- Optional payment-link tips, expiry validation, checkout attempts and status polling.
- Signed connected-account Checkout, refund, dispute and payout webhook projection.
- Accounts v2 thin-event handling for connected-account state updates.
- Business-scoped transaction ledger, server-side transaction search/filter/pagination, CSV export and payment detail endpoint.
- Full and partial test refunds using idempotency keys and database refund reservations.
- Dispute status/deadline tracking and in-app alert records for dispute opening/closure and payout failures.
- A first-pass connected payout balance/history page with itemised transaction breakdowns and a net-to-payout reconciliation check.
- Receipt email address propagation to Checkout and connected Stripe receipt lookup from payment details.
- Provider adapter contract with Stripe as the first adapter.
- Database migration 20261121161537_quickpay_payment_disputes_and_payout_tracking adding service-role-only dispute and payout projection tables.
- Database migration 20261121163920_quickpay_payment_notifications adding a service-role-only, deduplicated in-app alert table.
- Business dashboard alerts for dispute opened/closed and failed payouts, with read state and a 45-second refresh while the dashboard is open.

### Stripe environment gate

Connect is deliberately disabled unless all the following conditions are met in a private test environment:

| Setting | Requirement |
|---|---|
| STRIPE_SECRET_KEY | Dedicated test key beginning sk_test_ |
| STRIPE_CONNECT_ENABLED | true only after test credentials and webhooks are configured |
| STRIPE_CONNECT_TEST_MODE_ONLY | Must remain true |
| STRIPE_CONNECT_WEBHOOK_SECRET | Secret for the connected-account snapshot destination |
| STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET | Secret for the Accounts v2 thin-event destination |
| NEXT_PUBLIC_APP_URL | Canonical HTTPS app URL |

The production Vercel project now has `STRIPE_CONNECT_ENABLED=true` and `STRIPE_CONNECT_TEST_MODE_ONLY=true`; the connected-account and platform webhook secret variables and `STRIPE_SECRET_KEY` are present as masked sensitive environment variables. Their secret values were not decrypted or exposed during this audit. The code rejects any Stripe secret that is not a test key, rejects live-mode webhook events, and requires stored provider accounts to have `livemode=false`. This enables only the test-mode code path; it does not prove that any business has a working connected account. The Supabase provider table currently contains two test-mode records, zero active connections, and zero charges/payouts enabled. The production alias currently points to the READY deployment for commit `0bf713b5340f469fb70ba6149465049d08fd65e6`, which includes the latest test-mode guards and the indexed Stripe v2 include-query fix. PR #19 adds further backend reliability/security changes; those are not live until merged and deployed. Never copy production credentials into Preview, retrieve/decrypt secret values, or disable the test-only guard.

### Stripe webhook destinations

Create two independent destinations and use their own signing secrets:

1. **Connected accounts — snapshot events** at /api/stripe/connect-webhook:
   - checkout.session.completed
   - checkout.session.async_payment_succeeded
   - checkout.session.async_payment_failed
   - checkout.session.expired
   - charge.refunded
   - refund.created, refund.updated, refund.failed
   - charge.dispute.created, charge.dispute.updated, charge.dispute.closed
   - charge.dispute.funds_reinstated, charge.dispute.funds_withdrawn
   - payout.created, payout.updated, payout.paid, payout.failed, payout.reconciliation_completed

2. **Your account — thin events** at /api/stripe/connect-platform-webhook for the Accounts v2 account and requirements notifications supported by that destination. This endpoint fetches the related account snapshot before updating the QuickPay provider record.

The existing /api/stripe/webhook remains the legacy platform Checkout webhook. Direct-charge payment, refund, dispute and payout events belong to the Connected accounts scope; Accounts v2 account thin events use Your account scope.

### End-to-end test checklist — not yet completed

Use Stripe test data only after the test environment and both webhook destinations are configured:

1. Onboard a test connected business; confirm card payments and payouts both become active.
2. Create a staff QR test payment and a payment-link test payment; verify the correct business and staff attribution.
3. Exercise fixed amounts, customer-chosen amounts, tips, invalid ranges, expiry, cancellation, failed/expired and successful sessions.
4. Replay the same webhook event; verify idempotency and lease behavior.
5. Perform partial and full refunds; check pending/succeeded/failed states, reservation release and cumulative totals.
6. Verify dispute created/updated/closed and funds events appear against the correct transaction.
7. Verify payout created/updated/paid/failed, balance display and saved payout history.
8. Use two businesses to test tenant isolation, staff permission limits and cross-business token/identifier tampering.
9. Simulate webhook delay, retry, timeout, out-of-order delivery and temporary Stripe/Supabase failures.

CI now installs from the generated npm lockfile with `npm ci`, runs `npm audit`, all unit tests, TypeScript and the Next.js build. The additional indexed Stripe v2 query regression test is included. CI does **not** replace provider-backed browser/webhook tests. No end-to-end Stripe payment or refund has been completed yet.

### Known remaining scope

- The payout page now fetches itemised balance transactions for an individual GBP payout, totals amount/fees/net and compares the contributing net to the Stripe payout amount. The request is bounded to 1,000 balance transactions and reports incomplete lists as partial; test-mode provider verification is still outstanding. Manual/instant payout behaviour and Stripe's delayed reconciliation availability require explicit test coverage, and this is not yet a bank-statement or accounting certification.
- Disputes are recorded and displayed with evidence deadlines. In-app alerts are created for dispute opened/closed events and failed payouts, but email/push delivery, evidence upload/submission and dispute-resolution actions are not built; businesses currently handle evidence in their Full Stripe Dashboard.
- Stripe automatic tax is off. Saved VAT registration preferences are not verified provider registrations; do not enable Stripe Tax until the merchant's tax responsibility, tax registrations, price tax behavior, refund reversals and reporting flow are confirmed and built.
- Stripe test-mode receipt email delivery is not automatic. The Checkout adapter passes the supplied address as receipt_email; receipt URLs are exposed when Stripe provides them.
- OAuth/migration of a standalone Stripe account as an account in its own right is not included in the current Accounts v2 hosted-onboarding path.
- Native Tap to Pay, native mobile app and additional provider adapters remain separate projects.
- The live database has 50 applied migrations and the repository has 50 matching migration files. A clean database bootstrap test is still outstanding; `supabase/schema.sql` is a partial snapshot, not a replacement for migrations.
- A `package-lock.json` and `npm ci` are implemented on PR #19. They are not on `main` until that PR merges.

**No live transaction was created or tested in this work.** Production currently runs the READY deployment for `0bf713b5340f469fb70ba6149465049d08fd65e6`, which includes the test-only Stripe secret and webhook guards. The additional webhook retry, account-session revocation, browser security headers and deterministic build changes are in PR #19 and are not production-active until that PR merges and a new deployment is verified. Do not use a live key or remove the test-mode guard. Any real-money provider onboarding and business verification must be handled by an eligible adult legal/business representative after provider eligibility has been confirmed.
