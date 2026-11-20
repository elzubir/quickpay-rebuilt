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

The linked QuickPay Supabase project is the current reference environment. Its recorded migration history includes the original staff/payment schema and later compatibility migrations. The repository currently does **not** contain a complete blank-project bootstrap: `supabase/schema.sql` is not present, and several historical migrations recorded in the live database are not in the repository. Do not use this repository alone to provision a brand-new Supabase project yet.

For the existing linked project, apply only new forward migrations after reviewing their matching migration-history version. The multi-business foundation migration is:

`supabase/migrations/20261114164344_multi_business_foundation.sql`

It creates business workspaces, memberships, locations, payment-provider account records, tax settings and unique staff QR codes. It adds tenant and tax columns to the existing staff, QR-scan and payment-ledger tables without deleting existing records.

**Outstanding foundation task:** export and commit a reviewed baseline schema plus the missing historical migration files, then verify that a clean empty database can be provisioned from the repository alone.

## Payment and tax activation status

**The new business workspace does not yet accept live merchant payments.** The existing root checkout is the legacy single-account Stripe Checkout flow and must not be used as the payment route for newly onboarded businesses.

The new platform stores a separate provider account reference per business, but Connect onboarding and connected-account checkout remain disabled pending an eligible platform owner/legal entity, Stripe approval and a confirmed Connect charge/responsibility configuration. Do not enable live payment credentials until those requirements are complete.

Tax registration preferences can be saved per business. Automatic tax calculation is deliberately marked inactive until each connected business account has the required tax registration and Stripe Tax configuration. A saved registration preference is not proof of registration and does not submit tax returns or remit tax.

The Android Tap to Pay app is not included in this web foundation. It requires a native Android integration using Stripe Terminal and Tap to Pay SDKs, plus Stripe's platform enablement and supported-device checks.

## Existing legacy checkout

The root page and `/fundraise` remain the pre-existing QuickPay checkout and independent fundraiser. The legacy checkout uses the existing platform Stripe account and is not the multi-business direct-payment flow. QR scanning is not proof that a payment succeeded; the ledger is updated only from signature-verified provider webhooks.

## Environment variables

- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (preferred) or `NEXT_PUBLIC_SUPABASE_ANON_KEY` (legacy fallback)
- `SUPABASE_SERVICE_ROLE_KEY` — server only
- `STRIPE_SECRET_KEY` — legacy checkout only; keep test mode until verified
- `STRIPE_WEBHOOK_SECRET` — legacy checkout only

Never expose a Supabase service-role key or Stripe secret in browser code or a `NEXT_PUBLIC_*` variable.

## Local development

1. Copy `.env.example` to `.env.local` and fill in the Supabase values.
2. Run `npm install`, then `npm run dev`.
3. Run `npm run test:unit`, `npm run typecheck` and `npm run build` before merging.

Before live payments, complete provider onboarding, webhook reconciliation, partial-refund handling, rate limiting, abuse controls, monitoring, audit logging, accessibility/security review and the appropriate legal/compliance review.


## Webhook and refund reliability

- Verified Stripe webhook deliveries are recorded in `quickpay_stripe_webhook_events` using the provider event ID as the idempotency key.
- Completed/ignored deliveries are acknowledged on retry; failed deliveries remain retryable and store a bounded diagnostic message.
- The legacy platform webhook explicitly ignores connected-account events. A separate Connect webhook and connected-account reconciliation flow must be implemented before Connect payments are enabled.
- Refund accounting is stored in integer pence and distinguishes paid, partially refunded and fully refunded states. Combined legacy checkout refunds are allocated to the service payment first and then the optional fundraiser contribution.
- The database enforces refund bounds and uniqueness of non-null payment-intent references for the legacy payment ledger.
- Run `npm run test:unit`, `npm run typecheck`, and `npm run build` before merging.

## Production activation gates

Do not enable live merchant payments until an eligible platform legal entity and Stripe Connect configuration have been approved, the charge/responsibility model is confirmed, connected-account onboarding and webhook handling are implemented, refund/dispute flows are tested, tenant isolation and RLS grants are reviewed, and end-to-end tests pass in Stripe test mode. This repository does not itself establish regulatory authorisation or replace legal, tax, or payment-provider review.
