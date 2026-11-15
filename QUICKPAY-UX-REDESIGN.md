# QuickPay — product interface and capability map

## Interface direction

QuickPay uses one merchant-workspace visual system: deep petrol for navigation and brand moments, warm neutral work surfaces, forest green for operational emphasis and a controlled lime accent. Space Grotesk carries headings and key figures; DM Sans handles controls, tables and supporting copy. Cards, forms, status badges, navigation, empty states, focus rings and responsive behaviour share the same rules.

The business workspace has a persistent dark navigation rail on desktop and a mobile off-canvas drawer. A quick-navigation palette is available with Ctrl/Command + K. Owner sign-in, staff sign-in, the signed-in staff area and the public staff QR profile are styled as parts of the same product rather than unrelated pages.

## Business workspace sections

| Area | Currently implemented |
| --- | --- |
| Overview | Ledger-backed financial totals, recorded 7-day activity, setup checklist and latest payment records. Sample money figures are not fabricated. |
| Payments | Business-scoped payment ledger, search/status/date filters for the loaded page, pagination and CSV export. |
| Payouts | Honest provider-not-connected state. No fabricated balance, payout history or schedule. |
| Payment links | Create, copy, pause/activate and delete reusable link records. Link checkout is not active. |
| Invoices | Create and remove draft invoice records. Issuing, PDF generation, email delivery and payment collection are not enabled. |
| Customers | Aggregated customer list based on email addresses on recorded payments. This is not yet a complete CRM. |
| Products | Create, activate/pause and remove catalogue records. Stock movements and checkout are not enabled. |
| Team | Add staff, assign a location, search the directory, edit core profile/contact details, pause/reactivate access and reset a staff passcode. |
| QR centre | Preview staff QR, copy its URL, download SVG or high-resolution PNG and print an individual QR. |
| Locations | Create locations, pause/reactivate them and choose the default location. Staff can be assigned to one location. |
| Reports | Current full-ledger headline totals and recent workspace activity. Custom reporting and comparisons are not yet active. |
| Tax | Store the business's own registration status, scheme and price treatment. This does not calculate or submit tax. |
| Business profile | Edit business identity, contact details, address, logo URL and customer-facing brand colours. |

## Team and QR improvements

- Each employee keeps an individual Staff ID, passcode and public QR destination.
- Staff can be added with a business location already assigned.
- Owners and administrators can edit staff name, work email, contact phone, job title and assigned location.
- Owners and administrators can issue a replacement temporary passcode. A cryptographically generated passcode is returned once, stored as a protected hash/digest, and the previous passcode stops working.
- The staff directory has local search across staff name, ID, email, job title and assigned location.
- QR profiles can be copied, downloaded in SVG/PNG formats and printed.
- The navigation command palette can be opened using Ctrl/Command + K and closed using Escape.

## Important operational boundaries

A business must not be shown as payment-ready while its own payment-provider account is not connected and approved. The following are not active product capabilities yet:

1. **Payments and settlement:** Stripe Connect onboarding for business accounts, verified connected-account checkout, refunds, disputes, webhook reconciliation, provider fees, payout balance/history/schedule and settlement reconciliation.
2. **Point of sale:** a proper till/basket, product checkout, tips in a real checkout, stock decrement/restock and payment receipts.
3. **Invoices:** numbering rules, line-item editor, PDF generation, issue/send/remind/cancel lifecycle, customer checkout and paid reconciliation.
4. **Customers:** full customer profiles, notes, customer search and filters, consent/preferences and communication history.
5. **Reporting:** selectable date ranges, downloadable report packs, payment-method and fee summaries, team/location comparisons and tax/payout reconciliation exports.
6. **Team operations:** fine-grained role/permission editor, secure invitation and onboarding workflow, staff access history, multi-location assignment and more granular manager controls.
7. **QR operations:** bulk QR print sheets, reissue/rotation history, scan analytics and branch-specific QR destinations.
8. **Business operations:** opening-hours editor, richer location details, inventory suppliers/purchase orders and audit-log filtering.

These gaps are explicitly distinguished from working records and user-interface elements. In particular, a saved payment-link or invoice draft is not a collected payment.

## Security and data integrity

The business APIs enforce authenticated business context and scope staff records to the current business. Passcodes are stored as a protected hash and digest; plaintext is shown only once on initial setup/reset. Financial dashboard totals are derived from payment records, not example data. Payment card and bank-account information must be captured by a connected payment provider's secure onboarding/checkout, never as ordinary QuickPay profile fields.

## Release acceptance

The changes should pass the GitHub type-check and production build. Before calling the redesign complete, the owner portal, staff portal and every business section still need visual testing at common desktop, tablet and mobile widths, including keyboard navigation and reduced-motion settings. Staff create/edit/location assign/pause/passcode reset and QR export/print need an authenticated end-to-end test. Provider activation remains a separate technical and compliance milestone.


## November 2026 — merchant desk redesign

The current information architecture and priority decisions are documented in `QUICKPAY-PRODUCT-RESEARCH.md`. The new merchant desk uses the labels Home, Transactions, Transfers, Checkout links, Invoices, Customers, Catalogue, People, QR studio, Locations, Insights, Activity log, Tax & compliance, Business settings, and Account & security.

The dashboard home has been rebuilt around live ledger totals, a recent activity chart, business readiness, latest transactions and an audit activity preview. A separate Account & security page and Activity log page have been added.

The new motion system uses three destination-aware transitions: paper tear/reveal, a layered tide sweep and a fast contactless card run. The destination screen is rendered underneath the transition; reduced-motion preferences disable animation.

Owner/admin staff operations now include removal and restoration. Removal disables staff authentication and the individual QR destination, clears the passcode credentials, and preserves historical transaction attribution. The business closure flow and personal account deletion flow are intentionally separate; both require recent password re-authentication and block cases where payment history, issued invoices, connected providers or workspace membership cannot be safely closed through self-service.

These controls still require authenticated end-to-end tests. A passing production build does not replace tests against the actual owner, admin, staff and financial-record states.
