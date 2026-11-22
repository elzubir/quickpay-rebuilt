# QuickPay

QuickPay is a QR-led payment and staff-management platform. The business workspace foundation supports separate merchants, business owners, staff accounts, individual QR codes, tax-registration preferences and business-specific payment-provider records.

## Hosting

The source of truth is this GitHub repository, and **Vercel is the hosting and deployment platform**. The connected Vercel project handles preview and production deployments from Git according to its project settings. GitHub Actions is used for code checks (TypeScript and the standard Next.js production build); it does not deploy a second copy of the app.

## Business workspace

- Visit `/business` to register or sign in with an email address and password.
- Confirm the email address using Supabase Auth before creating a business workspace.
- The dashboard at `/business/dashboard` includes an operational overview, paginated payment ledger, staff and QR management, products, payment links, invoice drafts, customers, locations, reports, payout readiness, tax preferences and business profile.
- Staff sign in to the existing staff portal using their individual 6–10 digit passcode.
- Staff QR codes open a public, branded business profile at `/pay/<token>`. QR tokens are random, unguessable values; staff UUIDs are not used as public QR identifiers.
- Business membership is checked server-side for every business-management API request. Business data tables have RLS enabled and direct `anon` / `authenticated` table access revoked; server routes use the service-role key.

## Database setup

The repository contains `supabase/schema.sql`, but it is a **partial historical snapshot, not a verified blank-project bootstrap**. The linked Supabase project currently has 28 public tables; the snapshot only defines 15 and omits later developer-audit/content/feedback, device-session, rate-limit and Stripe webhook tables, along with some later-added columns and function definitions. Its header now explicitly warns against using it alone to provision a new project.

The live Supabase migration history currently contains 31 recorded migrations. Four historical migrations present in the live project are not currently tracked in the repository:

- `20261024211949_quickpay_staff_payment_schema`
- `20261026150857_pin_only_staff_auth_compat`
- `20261026151326_pin_digest_index`
- `20261026201436_create_barcelona_fundraising_contributions`

Do not invent or re-run these historical migrations. Recover their reviewed source or produce a verified, consolidated baseline, then test it against a completely empty development database before declaring fresh-project setup supported.

For the existing linked project, apply only new forward migrations after checking the hosted migration ledger. Every GitHub migration filename must match the corresponding recorded Supabase version. Never reapply an already-recorded migration. The multi-business foundation migration is:

`supabase/migrations/20261114164344_multi_business_foundation.sql`

It creates business workspaces, memberships, locations, payment-provider account records, tax settings and unique staff QR codes. It adds tenant and tax columns to the existing staff, QR-scan and payment-ledger tables without deleting existing records.

**Outstanding foundation task:** restore migration parity or produce an authoritative reviewed baseline, then prove that an empty Supabase development database can be provisioned from GitHub alone. The current snapshot is not suitable for that test.

## Payment and tax activation status

**The main-branch source keeps QuickPay checkout and webhook flows in Stripe test mode.** Vercel automatically builds from the connected Git branch, but this document does not claim that any particular commit is currently live: check the Vercel deployment inspector before relying on a release. Business Connect remains unavailable until its test-mode environment settings and signed webhook destinations are configured by an authorised adult platform representative. No end-to-end provider transaction has been completed. Root service checkout and fundraiser routes also reject anything other than a Stripe test secret.

Each business has its own Stripe Accounts v2 merchant connected account. The integration uses:
- Full Stripe Dashboard access for the connected business.
- Direct charges created on that connected account.
- Stripe-managed processing fee collection.
- Stripe-managed negative-balance responsibility.
- Stripe-hosted onboarding and account-status refresh.
- Test-only guards that reject missing Connect configuration, a non-test secret key and live-mode Connect webhook events.

QuickPay does not pool business customer funds into a shared QuickPay balance. QR and payment-link Checkout Sessions are created on the appropriate connected account. A signed connected-account webhook must reconcile a Checkout Session to its stored business checkout attempt before it is added to the ledger; the customer return redirect is never proof of payment.

### Current business payment features

- Staff QR Checkout with staff and business attribution.
- Legacy root service/fundraiser checkout routes require a Stripe test secret, and the legacy webhook rejects live-mode events.
- Reusable fixed-amount and customer-choice payment links, expiry and optional tips.
- Server-side transaction search, status/date filtering and pagination across the full business ledger.
- Business-scoped transaction details, staff attribution and available Stripe receipt links.
- Full and partial refunds with idempotency, database balance reservations and verified refund webhook projection.
- CSV export with spreadsheet-formula injection protection.
- Connected-account dispute lifecycle tracking, status and evidence deadlines, with in-app alerts when disputes open or close.
- Connected-account payout balance and recent payout visibility, with webhook-projected GBP payout history, failed-payout alerts and on-demand itemised balance-transaction breakdowns that compare contributing net with payout amount. This is a first-pass reconciliation check, not a bank-statement or accounting certification.
- A provider adapter contract, currently implemented for Stripe only.

The new payment operations tables are business_payment_checkouts, business_payment_refund_attempts, business_payment_disputes, business_provider_payouts and business_payment_notifications. They are service-role-only, have RLS enabled and no direct anon/authenticated table access. Business API routes verify the signed-in user's active membership before accessing these records.

The linked Supabase project currently contains 28 public tables and 31 recorded migrations. The connected-payment migrations are:
- 20261121150643_quickpay_connect_direct_payments
- 20261121153248_quickpay_payment_link_checkout_attribution_and_tips
- 20261121161537_quickpay_payment_disputes_and_payout_tracking
- 20261121163920_quickpay_payment_notifications

### Test-mode configuration gate

The current Vercel project inventory does not contain the Connect-specific settings. Connect remains disabled until an authorised adult platform representative has confirmed Stripe platform eligibility, selected a dedicated Stripe test-mode setup and configured the required webhook destinations and signing secrets directly in the provider and Vercel dashboards.

Required server environment settings:
- STRIPE_SECRET_KEY: a dedicated test secret beginning sk_test_. Do not copy a production secret into Preview.
- STRIPE_CONNECT_ENABLED=true: set only after the test key and webhooks are configured.
- STRIPE_CONNECT_TEST_MODE_ONLY=true: must remain true.
- STRIPE_CONNECT_WEBHOOK_SECRET: signing secret for /api/stripe/connect-webhook.
- STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET: signing secret for /api/stripe/connect-platform-webhook.
- NEXT_PUBLIC_APP_URL: canonical HTTPS URL for redirects.

Configure two separate Stripe Connect event destinations:
1. Connected accounts, snapshot events, at /api/stripe/connect-webhook for direct-charge Checkout, refunds, disputes and payouts.
2. Your account, thin events, at /api/stripe/connect-platform-webhook for Accounts v2 account status and requirements updates.

The legacy /api/stripe/webhook remains for legacy platform-level Checkout and fundraiser events only. Do not route connected direct-charge events to it.

No end-to-end QR payment, payment-link payment, refund, dispute or payout test has been performed against a configured Stripe test connected account. CI passing means the source type-checks, unit tests pass and the Next.js build completes; it is not evidence of a successful provider transaction. The linked database currently has no connected merchant account or business payment transactions. Keep the app visibly in test mode until a full provider test run is completed.

### Tax and receipts

The tax registration settings are currently business records, not a tax calculator. Stripe automatic tax is disabled in the connected Checkout adapter; the payment ledger records tax as zero until the connected business's tax responsibility, registrations, provider configuration, inclusive/exclusive price handling, refund allocation and reporting have been implemented together. Do not enable tax calculation based only on a saved VAT preference.

The adapter passes a supplied customer email to Stripe as a receipt email address, and transaction details can expose the connected-account Stripe receipt URL when Stripe provides one. Stripe does not automatically email receipts for test-mode payments. Real receipt delivery depends on the connected merchant's Stripe receipt settings and must be verified in an authorised provider test setup.

### Remaining payment work

- Complete the adult-authorised Stripe test-mode platform setup and configure the two Connect webhook destinations.
- Run end-to-end tests for onboarding, QR, payment links, delayed/failed/expired Checkout, duplicate webhook delivery, partial/full refunds, payout events, disputes and cross-business access boundaries.
- Extend payout views into balance-transaction, fee and settlement reconciliation; the current view is a first-pass balance snapshot and recent payout history.
- Add email/push notifications and an evidence workflow; the dashboard now shows in-app alerts for dispute opening/closure and failed payouts, while evidence submission remains in the business's Full Stripe Dashboard.
- Implement and verify the correct tax flow for the chosen business and tax-responsibility model.
- Add automated browser tests and security regression tests for payment routes and tenant isolation.
- Add monitoring and operational runbooks for webhook retries, ambiguous refund reservations, payout discrepancies and provider outages.

Native Tap to Pay is not implemented. It requires a native iOS/Android app with the Stripe Terminal SDK, device/location setup, payment webhooks and device testing. Additional payment-provider adapters are also not implemented.

**No live payment was created or tested as part of this work.** The main-branch source rejects live Stripe keys, but that protection is not yet on the current production deployment. Do not use production checkout until Vercel is updated and the deployed source and environment have been reviewed. Do not add a live Stripe key or switch off the test-only guard. Provider onboarding, legal/tax decisions and any real identity or banking verification must be completed by an eligible adult authorised to represent the relevant legal business, and only after Stripe has approved the configuration.
## Existing legacy checkout

The root page and `/fundraise` remain the pre-existing QuickPay checkout and independent fundraiser. The legacy checkout uses the existing platform Stripe account and is not the multi-business direct-payment flow. QR scanning is not proof that a payment succeeded; the ledger is updated only from signature-verified provider webhooks.

## Environment variables

- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (preferred) or `NEXT_PUBLIC_SUPABASE_ANON_KEY` (legacy fallback)
- `SUPABASE_SERVICE_ROLE_KEY` — server only
- `STRIPE_SECRET_KEY` — server-only key; this branch requires an `sk_test_` key for Connect
- `STRIPE_WEBHOOK_SECRET` — legacy platform checkout webhook
- `STRIPE_CONNECT_ENABLED` — set to `true` only in a private test environment
- `STRIPE_CONNECT_TEST_MODE_ONLY` — must remain `true`; Connect routes reject live keys and live webhook events
- `STRIPE_CONNECT_WEBHOOK_SECRET` — signing secret for connected-account snapshot events at `/api/stripe/connect-webhook`
- `STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET` — signing secret for platform Accounts v2 thin notifications at `/api/stripe/connect-platform-webhook`

Never expose a Supabase service-role key or Stripe secret in browser code or a `NEXT_PUBLIC_*` variable.

## Local development

1. Copy `.env.example` to `.env.local` and fill in the Supabase values.
2. Run `npm install`, then `npm run dev`.
3. Run `npm run test:unit`, `npm run typecheck` and `npm run build` before merging.

Before live payments, complete eligible platform ownership and provider onboarding, the approved Connect charge/responsibility model, connected-account webhook and reconciliation, tested refunds/disputes, rate limits and abuse controls, monitoring, audit logging, accessibility/security review and the appropriate legal/compliance review.


## Webhook and refund reliability

- Verified Stripe webhook deliveries are recorded in `quickpay_stripe_webhook_events` using the provider event ID as the idempotency key.
- A database RPC atomically claims each event with an expiring lease. A concurrent delivery cannot claim the same live lease; failed and abandoned deliveries can be reclaimed, and only the current lease owner can finish an event.
- Cumulative refunds are projected through a single database transaction that locks both related ledger rows and uses monotonic refund amounts. This prevents an older out-of-order Stripe refund snapshot from reducing a previously recorded refund. After Checkout ledger creation, the handler re-reads the provider's latest charge refund state to cover a refund event that arrived before the payment record existed.
- Completed/ignored deliveries are acknowledged on retry; failed deliveries remain retryable and store a bounded diagnostic message.
- The legacy platform webhook continues to ignore connected-account payment events. The main branch provides `/api/stripe/connect-webhook` for connected-account Checkout, refund, dispute and payout snapshot events, and `/api/stripe/connect-platform-webhook` for platform-scope Accounts v2 thin account notifications.
- Refund accounting is stored in integer pence and distinguishes paid, partially refunded and fully refunded states. Combined legacy checkout refunds are allocated to the service payment first and then the optional fundraiser contribution.
- Financial, customer, staff and dashboard summary functions include partially refunded payments as settled transactions and calculate net value after refunds. The staff payment-summary RPC has its own unique name; it no longer overloads the zero-argument platform summary.
- The database enforces refund bounds and uniqueness of non-null payment-intent references for the legacy payment ledger.
- Run `npm run test:unit`, `npm run typecheck`, and `npm run build` before merging.

## Production activation gates

Do not enable live merchant payments until an eligible platform legal entity and Stripe Connect configuration have been approved by Stripe, the charge/responsibility model and tax obligations are confirmed, connected-account onboarding and both webhook destinations are configured, the complete QR/link/refund/dispute/payout paths pass end-to-end tests in Stripe test mode, and tenant isolation, operational monitoring, incident response, backups and reconciliation are reviewed. Live activation also requires an authorised adult legal/business representative. This repository does not establish regulatory authorisation or replace legal, tax, or payment-provider review.


## Database regression tests

Four rollback-only SQL integration tests are included:

- `tests/webhook-claim-rpc.sql` checks initial claims, simultaneous duplicate blocking, stale lease rejection, failed-event retry, terminal acknowledgements and recovery of expired leases.
- `tests/payment-summary-partial-refund.sql` checks that a £10 payment with a £2.50 refund remains a settled transaction and contributes £7.50 net to the relevant summaries.
- `tests/refund-projection-monotonic.sql` checks service-first allocation, direct fundraiser refunds, and that stale cumulative refund snapshots cannot reduce either ledger.
- `tests/atomic-business-onboarding.sql` verifies that a workspace, owner membership, tax profile, default location and audit entry are created as one transaction.

Run these only against a development/test database with a privileged database role. All four scripts wrap synthetic writes in a transaction and roll them back. The matching logic has also been exercised against the linked database during this hardening pass.

## Legacy checkout tax safety

The legacy service checkout currently has Stripe automatic tax explicitly disabled. Its current ledger metadata accounts for the service amount and optional fundraiser amount, but does not yet allocate a tax component. Keeping automatic tax disabled prevents Stripe's final total from exceeding the amounts the webhook can independently verify. Do not enable automatic tax until the tax amount, tax behavior, payment ledger projection, refund allocation and customer receipt have been implemented and tested together.

## Dependency reproducibility

The repository currently has no npm lockfile. CI therefore uses `npm install` rather than `npm ci`; transitive dependency resolution is not yet fully reproducible. Commit a reviewed `package-lock.json` before treating dependency installation as fully deterministic. Do not generate a placeholder lockfile.

## Atomic business onboarding

Business workspace creation now runs through `quickpay_create_business_workspace`, which creates the business, owner membership, default UK tax settings, main location and audit event in one database transaction. This prevents a partially provisioned workspace if any dependent insert fails. The API authenticates the owner first and the database function is executable only by `service_role`.


## Stripe Connect: test-mode activation

QuickPay's multi-business Connect integration is deliberately locked to Stripe test mode. It will remain disabled until every prerequisite below is configured; the dashboard now lists any missing checks without exposing secret values.

An eligible adult who is authorised to represent the platform must complete provider-side setup. Do not use live keys or real customer/banking details during this test-only stage.

1. In the Stripe **test environment**, create a connected-account webhook destination pointing to `https://quickpay-rebuilt.vercel.app/api/stripe/connect-webhook`. Subscribe it to the checkout-session, refund, charge-refund, dispute and payout events handled by that endpoint. Save its signing secret in Vercel as `STRIPE_CONNECT_WEBHOOK_SECRET`.
2. Create a separate Stripe **Accounts v2 event destination** pointing to `https://quickpay-rebuilt.vercel.app/api/stripe/connect-platform-webhook` for connected-account status/requirement events. Save its signing secret in Vercel as `STRIPE_CONNECT_PLATFORM_WEBHOOK_SECRET`. Do not reuse the first endpoint's secret.
3. Set `STRIPE_SECRET_KEY` to a Stripe test secret beginning with `sk_test_`, set `NEXT_PUBLIC_APP_URL=https://quickpay-rebuilt.vercel.app`, and set `STRIPE_CONNECT_TEST_MODE_ONLY=true`.
4. Only after both test webhook destinations and all other checks are complete, set `STRIPE_CONNECT_ENABLED=true` in the Vercel Production environment and redeploy.

The server checks all prerequisites before creating any connected account. A missing secret, a live-mode key, or a missing test-only switch keeps Connect disabled. This is not authorisation for live processing; live payments remain unsupported by this deployment.
