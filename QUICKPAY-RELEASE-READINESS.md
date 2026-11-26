# QuickPay — release readiness and backend hardening

Updated: 26 November 2026

This document records verified state and remaining release blockers. A passing deployment is not a release certification.

## Changes completed in this hardening pass

- Added 19 indexes covering the 19 foreign keys reported as unindexed by the Supabase performance advisor.
- Re-ran the Supabase performance advisor after applying the migration. The `unindexed_foreign_keys` finding is now absent.
- Confirmed all 33 public tables have RLS enabled.
- Confirmed no direct table privileges are currently granted to `anon`, `authenticated`, or `PUBLIC` through the checked public-table grants.
- Confirmed the only three public-schema RLS policies are explicit deny policies on `payment_transactions`, `qr_scans`, and `staff_profiles` (`USING false` and `WITH CHECK false`).
- Reviewed the public-schema functions: execute grants on the inspected functions are restricted to `service_role`; security-definer functions use an empty search path.
- Retained the Stripe test-only safeguards. Do not remove test-mode restrictions or enable live processing as part of this work.

## Outstanding security work

### Supabase Auth leaked-password protection

The Supabase security advisor reports `auth_leaked_password_protection` as WARN. It is disabled. This is a project Auth setting, not a PostgreSQL setting, and cannot be safely toggled by a SQL migration. Enable the leaked-password protection option in the project's Supabase Auth password settings, if the project plan supports it, then re-run the security advisor.

Supabase documentation: https://supabase.com/docs/guides/auth/password-security

### RLS and server-only access model

Thirty public tables have RLS enabled without policies. This is currently paired with no direct table grants to client roles. Do not add blanket `authenticated` policies to clear the advisor. Any future direct Data API access must have a table-specific ownership/tenant policy and explicit tests for cross-business access.

The application uses a server-side service-role client. Every route using it must independently enforce authentication, active membership, business scope, and effective permission before reading or changing tenant data. The current audit is not a formal penetration test.

### Unused indexes

The performance advisor reports 48 unused indexes. Do not delete these based on the current counters alone. The project has very low transaction volume; several indexes may simply not have seen realistic traffic. Review after a representative workload and query-plan measurements.

## Outstanding reliability work

- The live database has 49 applied migration versions and the repository now contains 49 versioned migration files. Three filenames were corrected to match the applied database versions. Four early migration files were reconstructed from the retained initial schema and the current database definitions because their original files were missing from Git history. Their version list now matches the remote history, but a clean-database bootstrap test is still required before calling fresh-project provisioning reproducible.
- The repository has no `package-lock.json`; CI currently uses `npm install`. Vercel has also emitted a Next.js warning about missing SWC lockfile dependencies. A lockfile must be generated from the actual dependency graph and verified with `npm ci`; it must not be fabricated offline.
- Auth password protection needs a dashboard-level change and post-change verification.
- Authenticated browser tests are still needed for owner, admin, manager, staff, two-business isolation, invitation lifecycle, session revocation, payment links, QR attribution, refunds, disputes, payouts, and reports.
- Provider-backed payment journeys have not been fully end-to-end tested. Continue test-mode-only validation. No live-money workflow is approved by this readiness record.

## Product capabilities still incomplete

- Invoices: issuing, line-item/document generation, sending/reminders, hosted payment and paid lifecycle.
- Customers: complete customer profiles, notes, consent/preferences, and communication history.
- Products: stock movements, stock adjustment history, checkout integration and inventory reconciliation.
- Tax: validated tax calculations, refund reversals and tax exports; saved preferences alone are not a tax engine.
- Disputes: evidence upload/submission and dispute-resolution workflow.
- Notifications: email and push delivery; current in-app alerts are not delivery confirmation.
- Tap to Pay: native device/payment-provider implementation and certification.
- Reporting: provider-fee, payout, tax and accounting reconciliation still needs end-to-end evidence.

Do not describe a dashboard tab or saved draft as a complete capability unless its whole workflow has been implemented and tested.

## Performance baseline

The database is PostgreSQL 17.11 in `eu-west-1`, with a reported database size of approximately 15 MB at the time of the audit. The public schema contained 33 tables. Current row counts are low and are not a meaningful production-load benchmark.

## Release gate

QuickPay should not be described as ready for public launch until:
1. Historical migrations are reconciled and a clean-database bootstrap test passes.
2. A deterministic dependency lockfile is committed and CI uses `npm ci`.
3. Leaked-password protection is enabled and rechecked.
4. Every service-role API route passes authenticated tenant-isolation and permission tests.
5. Owner/admin/member workflows pass browser E2E tests on desktop and mobile.
6. Test-mode checkout, webhook replay/retry, refund, dispute, and payout workflows pass.
7. Every incomplete product capability is either finished or clearly labelled unavailable.

Stripe remains test-only in this codebase. This document does not authorize live payments or live provider onboarding.
