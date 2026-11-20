# QuickPay foundation hardening audit — 20 November 2026

## Scope and status

This document records the implementation and verification completed in the hardening branch `foundation/hardening-pass-2026-11-20` against the connected Supabase project.

This is an engineering progress report, not a certification that QuickPay is production-ready, PCI compliant, or authorised to provide payment services. No production deployment was initiated as part of this work. The branch is intended for review and CI validation; it has not been merged.

## Changes implemented

### Stripe webhook delivery control

- Replaced the webhook's read-then-update duplicate check with a single database-side atomic claim operation keyed by Stripe event ID.
- Added expiring processing leases, attempt counters, last-attempt timestamps and recovery for failed or abandoned processing.
- A worker can finish an event only while it owns the current lease token.
- An active concurrent duplicate is not acknowledged as complete; it returns a retryable server error.
- Completed and intentionally ignored events are terminal and safely acknowledged on redelivery.
- Connected-account events remain deliberately ignored by the legacy platform-account webhook until the dedicated Connect handler exists.

### Refund projection

- Added a single database function that updates the legacy service-payment and optional fundraiser ledger rows in one transaction.
- Row locks serialize updates to the paired ledger records.
- Refund snapshots are monotonic: an older out-of-order cumulative Stripe refund event cannot reduce an already recorded refund amount.
- Refund allocation remains service amount first, then optional fundraiser contribution.
- The Checkout completion path re-reads the PaymentIntent's latest charge refund amount after inserting ledger rows. This handles the ordering case where a refund event arrived before the Checkout-completion event created local records.
- Direct fundraiser refunds use the same monotonic database projection.

### Financial reporting and dashboard consistency

- Financial and dashboard summary functions now treat `partially_refunded` as a settled transaction.
- Net values are calculated after refunds; gross and refund values remain separately available.
- Replaced the staff summary overload with a uniquely named `quickpay_staff_payment_summary(uuid)` RPC. The database now exposes separate, unambiguous platform and staff summary functions.
- Owner staff detail metrics now use database aggregates rather than deriving lifetime totals from only the latest 100 rows.
- The business payment UI and CSV export now support a partially-refunded status filter.

### Database and documentation

- Added four rollback-only SQL regression scripts for webhook claims, partial-refund reporting, monotonic refund projection and atomic business onboarding.
- Replaced sequential business workspace inserts with a service-role-only database RPC that creates the business, owner membership, UK tax defaults, main location and audit entry in one transaction.
- Removed the implicit hard-coded developer email fallback. Developer/editor access now requires an explicit `QUICKPAY_DEVELOPER_EMAILS` allowlist in the private environment.
- Corrected the database setup documentation: the repository's `supabase/schema.sql` exists, but it is only a partial snapshot and is not a verified blank-project bootstrap.
- Documented the current migration-history gap and the lack of a dependency lockfile.
- Removed the implicit hard-coded developer email fallback. Developer/editor access now requires an explicit `QUICKPAY_DEVELOPER_EMAILS` allowlist in the private environment.

## Supabase migrations applied and verified

The following six forward migrations were applied to the linked Supabase project. The exact filenames are present in this branch and match the versions recorded in the Supabase migration ledger:

1. `20261120150945_20261120152000_webhook_atomic_claims`
2. `20261120151333_quickpay_partial_refund_reporting`
3. `20261120151437_quickpay_fix_payment_summary_overload`
4. `20261120152412_quickpay_atomic_refund_projection`
5. `20261120153004_quickpay_unique_staff_summary_rpc`
6. `20261120153352_quickpay_atomic_business_onboarding`

The hosted migration ledger currently contains 22 migrations in total. No existing migration was re-applied during this work.

## Verification completed

- Atomic webhook claim test logic passed against Supabase inside a transaction that was rolled back. It checked first claim, duplicate blocking, terminal event handling, failed-event retry, lease expiry recovery and rejection of stale lease tokens.
- Partial-refund reporting regression logic passed against Supabase inside a rolled-back transaction. A synthetic £10 transaction with a £2.50 refund was counted as settled and reported as £7.50 net.
- Atomic refund projection regression logic passed against Supabase inside a rolled-back transaction. It checked service-first allocation, direct fundraiser refunds and stale cumulative snapshots not reducing previously recorded refunds.
- The platform summary (`quickpay_payment_summary()`) and the staff summary (`quickpay_staff_payment_summary(null::uuid)`) both executed successfully under distinct RPC names.
- The webhook claim, webhook completion and refund-projection RPCs are `SECURITY INVOKER`, have an empty search path, are executable by `service_role`, and are not executable by `anon` or `authenticated`. The staff financial summary is `SECURITY DEFINER`, has an empty search path and is likewise restricted to `service_role`.
- Existing GitHub Actions for the preceding merged PR #12 had passed dependency installation, dependency audit, unit tests, type-check and Next.js production build. The current hardening branch still needs its own CI run; do not infer its build status from PR #12.

The SQL regression scripts are stored under `tests/`. Run them only against an isolated development/test database using a privileged database role; each script wraps synthetic writes in a transaction and rolls back.

## Outstanding blockers to a true production-grade foundation

### Database reproducibility

- The live Supabase project has 22 public tables, while `supabase/schema.sql` currently defines only 15.
- The snapshot omits later tables for developer content/audit/feedback, business/staff device sessions, public rate-limit attempts and Stripe webhook delivery.
- The live database records four early migrations whose source files are not currently tracked in the repository:
  - `20261024211949_quickpay_staff_payment_schema`
  - `20261026150857_pin_only_staff_auth_compat`
  - `20261026151326_pin_digest_index`
  - `20261026201436_create_barcelona_fundraising_contributions`
- Recover the reviewed historical migration source or create an authoritative consolidated baseline, then prove it can provision a completely empty development database. Until then, GitHub alone cannot reproduce the linked database.

### Security and access control

- Supabase's security advisor reports 19 RLS-enabled/no-policy informational findings. A direct privilege audit found no direct table SELECT/INSERT/UPDATE/DELETE access for `anon` or `authenticated` on those service-role-only tables. The findings still need to be tracked and documented as intentional or corrected if access models change.
- Supabase Auth leaked-password protection remains disabled. It should be enabled in Auth settings.
- A formal route-by-route security review and automated cross-tenant isolation tests are still required. Server-side membership and role checks exist, but the whole attack surface has not been independently penetration-tested.
- Validate storage policies, sensitive file access, account recovery, session revocation and privileged owner actions with explicit negative tests.

### Payment architecture

- Stripe Connect onboarding, connected-account checkout, payout reconciliation and a dedicated connected-account webhook are not implemented.
- Business QR profiles and payment links are not yet payable through the multi-business Connect flow. Payment links are drafts; the public business QR journey reports that payment is not ready.
- A deliberate Connect charge model must be selected and reviewed, including responsibility for fees, refunds, disputes and negative balances.
- The legacy Checkout automatic-tax option has been explicitly disabled because the current ledger and refund projection do not yet allocate a tax component. Re-enable it only after tax amounts, tax behavior, ledger records, refund allocation and receipts are implemented and tested together.
- No complete Stripe test-mode end-to-end suite currently exercises merchant onboarding, checkout, webhook delivery, refunds and disputes.

### Dependency and operations

- There is no npm lockfile in the repository. CI uses `npm install`, so exact transitive dependency resolution is not yet reproducible. Add a reviewed lockfile and move CI to `npm ci` once the package environment can be installed and validated.
- Add production-grade monitoring, alerting, scheduled reconciliation, backup/restore drills, incident runbooks and tested recovery procedures.
- Load testing, browser/device testing and accessibility verification remain outstanding.

### Legal and activation gates

Live merchant payments must remain disabled until an eligible adult/legal entity owns and approves the platform, Stripe has approved the relevant account and Connect configuration, the business and tax responsibilities are confirmed, and independent security and payment-flow testing is complete. Software implementation alone does not create regulatory authorisation or provider approval.

## Release position

This branch makes meaningful improvements to webhook concurrency, refund consistency, dashboard reporting and operator documentation. It does **not** complete Stripe Connect, the clean-database bootstrap, full security verification, reproducible dependency installation or end-to-end payment testing. It should be reviewed and CI-tested before merge; it is not a live-payment release.
