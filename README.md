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

The repository contains `supabase/schema.sql`, but it is a **partial historical snapshot, not a verified blank-project bootstrap**. The linked Supabase project currently has 25 public tables; the snapshot only defines 15 and omits later developer-audit/content/feedback, device-session, rate-limit and Stripe webhook tables, along with some later-added columns and function definitions. Its header now explicitly warns against using it alone to provision a new project.

The live Supabase migration history currently contains 28 recorded migrations. Four historical migrations present in the live project are not currently tracked in the repository:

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

**The new business workspace does not yet accept live merchant payments.** The existing root checkout is the legacy single-account Stripe Checkout flow and must not be used as the payment route for newly onboarded businesses.

The Connect direct-payment implementation is being introduced on the feature branch and is **test-mode only**. It creates a Stripe Accounts v2 merchant connected account per business, uses full Stripe Dashboard access, direct charges, Stripe-managed processing fees and Stripe-managed negative-balance liability. QR payments are created on the individual connected account; QuickPay does not collect customer funds into one shared platform balance.

The feature branch now contains hosted connected-account onboarding, account-status refresh, customer-facing QR Checkout and fixed/customer-choice payment-link Checkout, public payment-status polling, connected-account webhook handling, a business-scoped payment ledger and a provider adapter contract for future processors. A payment is recorded only after a signature-verified Connect webhook reconciles it to a saved checkout attempt and the correct business. Checkout retries reuse an idempotency key, return pages poll the server-side status endpoint, and the page never treats a Stripe redirect as proof of payment. Refund requests use the connected account, reserve the refundable amount in the database, and update ledger totals from verified provider events.

The additive Connect migration has been applied to the linked Supabase project as migration version `20261121150643` and is tracked in GitHub as `supabase/migrations/20261121150643_quickpay_connect_direct_payments.sql`. It creates service-role-only checkout and refund reservation tables, adds provider-independent references to the payment ledger, and installs atomic refund reservation/projection functions. The source migration filename matches the recorded Supabase version, so it will not be re-applied by the normal migration runner.

**The Connect flow is still disabled in Vercel.** The current preview branch has no Connect test secret or webhook signing secrets configured, and the existing Stripe account context available to this session is live-mode. Do not copy production Stripe credentials into Preview. An authorized adult platform representative must configure a dedicated Stripe test-mode secret and webhook signing secrets directly in Vercel after confirming the provider account's eligibility. Keep `STRIPE_CONNECT_TEST_MODE_ONLY=true`; the code rejects live keys and live webhook events. The linked database currently has no connected merchant accounts or payment records, and its existing business/QR/staff setup is inactive, so no payment can currently be initiated.

This implementation creates a new connected-account relationship through Stripe-hosted onboarding. A business can use its existing Stripe sign-in and may be able to reuse its legal-entity details, but the flow creates a dedicated connected account for QuickPay; it does not attach an existing standalone Stripe account itself. OAuth-based linking of existing standalone accounts is not included in this Accounts v2 implementation and needs a separate Stripe-supported compatibility review. Payment-link checkout now supports fixed and customer-choice amounts. Still not implemented: tip collection, dispute lifecycle/evidence, complete payout reconciliation, native Tap to Pay and additional provider adapters. Do not use live keys or enable live payments. Any real provider verification and legal/provider onboarding must be completed by an eligible adult who is authorised to represent the business, after platform eligibility and provider approval are established.

Tax registration preferences can be saved per business. Automatic tax calculation is deliberately marked inactive until each connected business account has the required tax registration and Stripe Tax configuration. A saved registration preference is not proof of registration and does not submit tax returns or remit tax.

The Android Tap to Pay app is not included in this web foundation. It requires a native Android integration using Stripe Terminal and Tap to Pay SDKs, plus Stripe's platform enablement and supported-device checks.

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
- The legacy platform webhook continues to ignore connected-account payment events. The Connect branch adds `/api/stripe/connect-webhook` for connected-account Checkout and refund snapshot events, and `/api/stripe/connect-platform-webhook` for platform-scope Accounts v2 thin account notifications.
- Refund accounting is stored in integer pence and distinguishes paid, partially refunded and fully refunded states. Combined legacy checkout refunds are allocated to the service payment first and then the optional fundraiser contribution.
- Financial, customer, staff and dashboard summary functions include partially refunded payments as settled transactions and calculate net value after refunds. The staff payment-summary RPC has its own unique name; it no longer overloads the zero-argument platform summary.
- The database enforces refund bounds and uniqueness of non-null payment-intent references for the legacy payment ledger.
- Run `npm run test:unit`, `npm run typecheck`, and `npm run build` before merging.

## Production activation gates

Do not enable live merchant payments until an eligible platform legal entity and Stripe Connect configuration have been approved, the charge/responsibility model is confirmed, connected-account onboarding and webhook handling are implemented, refund/dispute flows are tested, tenant isolation and RLS grants are reviewed, and end-to-end tests pass in Stripe test mode. This repository does not itself establish regulatory authorisation or replace legal, tax, or payment-provider review.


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
