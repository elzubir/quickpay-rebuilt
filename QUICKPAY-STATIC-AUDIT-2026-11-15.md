# QuickPay static UI and product audit — 15 November 2026

## Scope and confidence

This is a source-level review of the current `main` branch. It covered the route inventory, public and merchant-facing page structure, the dashboard and staff/owner style layers, business and staff authentication helpers, all API route families, Stripe checkout/webhook handling, and the Supabase migration inventory. It also includes a pass over privacy disclosures, staff credential lifecycle, scan counting, audit writes and the deployment configuration.

It is **not** a browser-based visual test, a penetration test, a Stripe test-mode run, or a live Supabase end-to-end test. No Vercel dashboard was opened. Screenshots and real device rendering still need to be checked before visual issues can be marked closed.

## Changes made in this pass

- Added a final dashboard style layer to make the sidebar, navigation icons, page headings, action buttons, cards and overview metrics use predictable layout slots and spacing.
- Changed overview metric icons from floating/absolute positioning to a dedicated grid cell, keeping them clear of the amount and label.
- Improved typography, spacing, focus states and mobile breakpoints across the public homepage, owner access, staff portal and public QR/payment-link pages.
- Standardised the visible palette around deep petrol/navy, forest/emerald and restrained lime accents.
- Fixed a staff lifecycle bug: restoring a removed staff member from the business dashboard now creates a fresh temporary passcode, stores its hash, and returns it once to the owner for copying. The dashboard now displays that one-time credential rather than telling the owner to reset it separately.
- Removed a hard-coded owner email from the staff PIN bootstrap path and replaced the real address in `.env.example` with a placeholder. The owner email must now be configured privately through the runtime environment.
- Hardened PIN attempt logging: database errors when reading or writing attempt records now fail closed instead of silently bypassing the existing IP threshold. This is still not a complete atomic or account-level rate limiter.
- Corrected the staff directory counters so paused staff are not counted as active.
- The previous hosting correction remains in place: Vercel is the hosting platform; Cloudflare-specific workflow/configuration and dependencies were removed.

## Findings

### P0 — required before QuickPay can accept merchant payments

- **Public privacy notice is not launch-ready.** The `/privacy` page identifies itself as a draft and says the operator's legal name, monitored privacy contact, lawful bases and retention schedule are still missing. Complete and review these details before opening the service to the public; do not publish guessed legal details.


1. **Business QR codes are not live payment checkouts.** The public business QR endpoint deliberately reports payment unavailable. A customer can open the profile, but it does not create a connected-account charge.
2. **Merchant Stripe Connect is incomplete.** There is no complete business onboarding and connected-account checkout flow, charge configuration, connected-account webhook processing, or reconciliation lifecycle. The existing root checkout uses the legacy QuickPay platform Stripe account and is not the route for newly onboarded merchants.
3. **The verified webhook is only a partial payment lifecycle.** It verifies Stripe signatures and upserts successful Checkout sessions, and it handles charge refunds. It does not yet provide the full connected-account event model, dispute/chargeback workflow, complete asynchronous failure/expiry handling, or settlement reconciliation. Partial-refund status and allocation between a base payment and any fundraiser add-on need explicit tests.
4. **Checkout protection needs strengthening.** The legacy checkout and fundraiser checkout validate their input, but there is no route-level throttling or explicit Stripe idempotency strategy in those handlers. Add abuse controls before public launch.
5. **Test the money path end to end in Stripe test mode.** A browser return URL must never be treated as proof of payment; only a verified provider event should update the ledger. Test duplicate webhook deliveries, delayed payment methods, partial/full refunds, failed payments and network retries.

### P1 — core merchant operations still missing or incomplete

- **Transactions:** the list is paginated, but it has no full transaction-detail screen/API, receipt workflow, or complete search and date/location/staff filter experience. CSV export has a limited all/7-day/30-day range and should push filtering into the database as data grows.
- **Payment links:** records can be saved as drafts and opened publicly, but there is no connected-account checkout/payment completion flow.
- **Invoices:** creation is draft-only. Issuing, PDF generation, sending, due reminders, payment matching and lifecycle states are still needed.
- **Products and stock:** products can be catalogued, but there is no real POS basket/checkout and no stock movement tied to a confirmed sale.
- **Locations:** basic location records and staff assignment exist, but fuller branch operations (opening hours, contact details, reporting scope and location-level controls) are missing.
- **Staff permissions:** owner/admin checks exist, but there is no full permission-set editor or fine-grained role and location scope matrix. The business workspace and legacy staff owner console also have overlapping staff-management APIs that should eventually be consolidated.
- **Customers and reports:** customer information is primarily derived from payment history; there is no full CRM lifecycle. Reports need custom date ranges, location/staff filters, fees/refunds/net settlement measures and scheduled exports.
- **Workspace exit:** deletion is carefully guarded to preserve financial history, but a member/manager leave-workspace or ownership-transfer workflow is not complete.

### P1 — security and reliability work

- **Staff PIN throttling:** the PIN route now fails closed if the attempt-count query or attempt-log insert fails, and the hard-coded owner-email fallback has been removed. The current threshold remains IP-based and is not atomic; add atomic rate limiting plus account/identifier-level protection before production.
- **Public scan counting:** the public QR profile endpoint writes a scan row during a GET. Crawlers, preview services, repeated refreshes and scripted requests can inflate scan counts. Move this to a deliberate, throttled scan event and define what counts as a genuine scan.
- **Audit consistency:** several writes update the business record, QR state and audit log as separate database calls. A failure between them can leave a partial result. Some operation audit helpers do not check the audit insert error. Important lifecycle changes should use transactional database functions and verify audit insertion.
- **Fundraiser summary scale:** the public summary route currently reads all contribution rows and totals them in application code on every request. Move the total into a database aggregate or cached summary.
- **Operational controls:** add structured monitoring, alerting, backup/restore drills, webhook failure visibility, and documented support/recovery procedures.
- **Styling architecture:** the dashboard currently layers several generations of CSS plus the new polish override. This pass adds a stabilising cascade layer, but duplicated selectors and colour definitions should be consolidated into shared design tokens and component-level styles after real screenshots confirm the fixes.

### P2 — valuable later additions

- Stock adjustments, purchase orders and inventory history.
- Better customer profiles and repeat-customer history.
- Saved report filters, scheduled reports and bulk QR print packs.
- QR rotation history and scan analytics after scan measurement is made trustworthy.
- Optional loyalty, promotions, appointments, rota/shifts and team communication only after the core payment and operations journeys work.

## Quality assurance gaps

- The GitHub Actions workflow currently runs dependency installation, TypeScript checking and the standard Next.js production build. It does not run unit tests, browser end-to-end tests, visual regression tests or an accessibility audit.
- No lockfile appears in the repository tree, so installs are not fully reproducible. Add and commit the package-manager lockfile, then use the matching deterministic CI install command.
- No browser/device visual test has been performed during this pass. Verify at minimum 320/375/390/430px mobile widths, tablet, 1366px and 1440px desktop widths, including long business names, long labels, empty states and error messages.
- Run keyboard-only and screen-reader checks, zoom to 200%, contrast checks, and confirm reduced-motion behaviour.
- Verify the owner/staff login environment configuration in Vercel (including `QUICKPAY_OWNER_EMAIL` if the legacy PIN owner console is used). Do not put private owner details or PINs in source control, and never share the secret values in chat.
- Test the actual Supabase workflows for owner signup, multi-business switching, adding staff, QR generation, pause, removal, restore, one-time passcode delivery, PIN reset, business closure and account deletion.
- Test Stripe test-mode checkout/webhook/refund scenarios independently from the legacy fundraiser flow.

## Recommended build order

1. Finish a browser-based visual pass and fix any remaining collisions shown by real screenshots.
2. Add deterministic installs, automated tests and accessible component checks.
3. Complete Stripe Connect onboarding and connected-account payment flow, then webhook/refund/dispute/reconciliation coverage.
4. Build transaction detail/search/filter/receipt workflows.
5. Complete the staff permissions and location scopes.
6. Turn draft links and invoices into real provider-backed workflows; then POS and inventory.
7. Expand reports and customer operations.

## Current truthful status

QuickPay has a substantial merchant-workspace foundation, business and staff access flows, staff QR profiles, product/location/catalogue records, draft links and invoices, a paginated ledger, CSV export, and an existing legacy platform checkout. It is **not yet a complete live merchant payment platform**. A styled QR profile, connected-account flag or draft payment link is not evidence that a merchant can receive a QuickPay payment.
