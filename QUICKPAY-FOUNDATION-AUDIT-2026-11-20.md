# QuickPay foundation hardening audit — 20 November 2026

## Scope and status

This report records engineering work completed in `foundation/hardening-pass-2026-11-20` against the linked Supabase project and the repository branch.

This is an implementation and verification report, not a certification that QuickPay is production-ready, PCI compliant, or authorised to provide payment services. The branch is represented by draft PR #13. It has not been merged, and no Vercel deployment or live merchant-payment activation has been initiated.

## Changes implemented

### Stripe webhook delivery control

- Replaced the read-then-update duplicate check with a database-side atomic claim keyed by Stripe event ID.
- Added expiring processing leases, attempt counters, last-attempt timestamps and recovery for failed or abandoned processing.
- Only the active lease owner can finish or fail an event.
- Concurrent deliveries are returned a retryable 5xx rather than being incorrectly acknowledged as complete.
- Connected-account events remain deliberately ignored by the legacy platform webhook until a dedicated Connect webhook is implemented.

### Refund projection

- Added a single database function to update legacy service-payment and optional fundraiser ledger rows in one transaction.
- Row locks serialize updates to paired ledger records.
- Cumulative refund snapshots are monotonic, so older out-of-order events cannot reduce an already recorded refund.
- Refunds are allocated to service amount first, then optional fundraiser contribution.
- Checkout completion re-reads the latest Stripe charge refund amount after creating ledger rows, covering out-of-order refund delivery.
- Direct fundraiser refunds use the same monotonic projection.

### Financial reporting and dashboard consistency

- Financial and dashboard summaries now count partially refunded payments as settled and calculate net values after refunds.
- Replaced the staff summary overload with a uniquely named `quickpay_staff_payment_summary(uuid)` RPC to avoid PostgREST overload ambiguity.
- Owner staff detail metrics use database aggregates instead of deriving lifetime totals from only the latest 100 rows.
- The business payment UI and CSV export support the partially-refunded status.

### Business onboarding and staff lifecycle

- Business workspace creation is handled by a service-role-only database transaction that creates the workspace, owner membership, UK tax defaults, main location and audit event together.
- Business staff creation now inserts the profile, QR code and audit record in one database transaction, after the route creates the corresponding Supabase Auth user. The route attempts to remove that Auth user if database creation fails; Auth and Postgres are separate systems, so cleanup failure remains an operational edge case to monitor.
- Business staff updates, removals, restorations and passcode resets now use a database transaction that re-checks tenant membership and the `team.manage` permission.
- Staff profile changes, remembered-session revocation, QR activation/deactivation and the business audit event now commit or roll back together.
- Developer/editor access requires an explicit `QUICKPAY_DEVELOPER_EMAILS` allowlist; no hard-coded developer fallback remains.

### Database setup and dependency management

- Corrected setup documentation: `supabase/schema.sql` is a partial snapshot, not a verified blank-project bootstrap.
- Documented the migration-history gap and missing dependency lockfile.
- Added rollback-only SQL regression scripts for webhook claims, partial-refund reporting, monotonic refund projection, business onboarding and staff lifecycle mutations.

## Supabase migrations applied

The live Supabase migration ledger currently contains 24 migrations. The eight migrations added during this hardening sequence are recorded below, and their matching source files are present in this branch:

1. `20261120150945_20261120152000_webhook_atomic_claims`
2. `20261120151333_quickpay_partial_refund_reporting`
3. `20261120151437_quickpay_fix_payment_summary_overload`
4. `20261120152412_quickpay_atomic_refund_projection`
5. `20261120153004_quickpay_unique_staff_summary_rpc`
6. `20261120153352_quickpay_atomic_business_onboarding`
7. `20261120153558_quickpay_atomic_business_staff_creation`
8. `20261120155215_quickpay_atomic_business_staff_update`

## Verification completed

### GitHub Actions

The latest recorded CI run for branch head `9a660b830742f4dd8a8fbcaf5a2f2ad45a20c55e` completed successfully (run `44767837860`). Dependency installation, `npm audit`, unit tests, TypeScript type-check and the Next.js production build all passed on that exact commit. Any later branch commit must receive its own CI run before merge.

### Supabase database checks

- Webhook claim/retry/expiry regression logic passed inside a transaction that was rolled back.
- Partial-refund reporting regression logic passed inside a rolled-back transaction. A synthetic £10 payment with a £2.50 refund was counted as settled and reported as £7.50 net.
- Monotonic refund projection regression logic passed inside a rolled-back transaction. It checked service-first allocation, direct fundraiser refunds and stale cumulative snapshots.
- Atomic business onboarding regression logic passed inside a rolled-back transaction.
- Atomic business staff update regression logic passed inside a rolled-back transaction. It checked removal/restoration, QR state, session revocation, audit records and rejection of an unauthorised actor.
- Platform and staff summary RPCs execute separately without an ambiguous overload.
- Table grants were inspected: the audited public tables expose no direct table privileges to `anon` or `authenticated`; access is through `service_role`. The 19 RLS-enabled/no-policy advisor findings correspond to tables with no direct client-role grants in that check.
- The webhook claim/finish, refund projection, staff update and business onboarding/staff creation RPCs were checked as `SECURITY INVOKER`, with an empty search path and execution limited to `service_role`. Existing reporting functions that use `SECURITY DEFINER` remain restricted to `service_role` and use an empty search path.

SQL regression files in `tests/` are intended for an isolated test database and privileged role. They use rollback transactions; do not run them in environments where rollback semantics or transactional side effects differ.

## Remaining blockers before production or live payments

### Database reproducibility

- The linked database has 22 public tables, while `supabase/schema.sql` defines only 15.
- Four historic migrations in the live database are still not tracked as matching source files in the repository:
  - `20261024211949_quickpay_staff_payment_schema`
  - `20261026150857_pin_only_staff_auth_compat`
  - `20261026151326_pin_digest_index`
  - `20261026201436_create_barcelona_fundraising_contributions`
- Recover the reviewed historical sources or create an authoritative consolidated baseline, then prove it provisions a completely empty development database. Until this is done, GitHub alone cannot reproduce the linked database.

### Security and access control

- Supabase Auth leaked-password protection is still disabled and must be enabled in Auth settings.
- A route-by-route security review and automated negative cross-tenant tests are still outstanding. Server-side business membership/role checks exist, but the complete surface has not been independently penetration-tested.
- Storage policies, account recovery, owner reauthentication, session revocation and sensitive file access need explicit positive and negative tests.
- Security advisor findings must be rechecked after any changes to table grants, policies, functions or views.

### Payment architecture

- Stripe Connect onboarding, connected-account checkout, a dedicated connected-account webhook, payout reconciliation, disputes and merchant refund handling are not implemented.
- Business QR profiles and payment links are not yet payable through the multi-business Connect flow. Payment links are drafts and the public QR journey correctly reports that payment is not ready.
- The Connect charge model and responsibility for provider fees, refunds, disputes, negative balances and payouts must be selected and reviewed.
- Legacy Checkout automatic tax is disabled because the ledger does not yet model tax in the same verified refund and reconciliation flow. Do not re-enable until tax is included consistently in amounts, ledger entries, refunds and receipts.
- No complete Stripe test-mode browser/e2e suite currently exercises onboarding, checkout, webhook delivery, refunds and disputes.

### Dependencies and operations

- There is no npm lockfile. CI uses `npm install`, so exact transitive dependency resolution is not reproducible. Add a reviewed lockfile and move CI to `npm ci` after validating the package environment.
- Monitoring, alerting, scheduled payment reconciliation, backup/restore drills, incident runbooks and tested recovery procedures are outstanding.
- Load testing, browser/device testing and accessibility verification are outstanding.

### Legal and activation gates

Live merchant payments must remain disabled until an eligible adult/legal entity owns and approves the platform, the provider approves the relevant account and Connect configuration, business/tax responsibilities are confirmed, and independent security and payment-flow testing is complete. Software implementation alone does not establish regulatory authorisation or provider approval.

## Release position

The foundation is materially stronger: webhook concurrency, refund consistency, reporting, workspace onboarding and staff lifecycle mutations have been hardened, and CI passed on the last recorded branch head. It is reasonable to begin the next **non-live product-development phase** on this branch, subject to continuing CI and keeping payments in test/disabled mode.

It is not a 100% complete or production-grade foundation. Database bootstrap reproducibility, full security verification, Stripe Connect, complete test-mode e2e coverage, deterministic dependency installation and operational readiness remain open.
