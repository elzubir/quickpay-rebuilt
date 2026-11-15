# QuickPay product research and release specification

**Product definition:** QuickPay is a QR-led merchant operating workspace. A customer scans a staff or checkout QR, completes a secure payment through a provider, and the confirmed transaction is attributed to the correct business, person and location. The owner manages transactions, staff, branches, products and day-to-day operations from one place.

**Research principle:** Learn from established merchant products, then keep the first release focused. QuickPay must feel dependable and understandable rather than like a generic admin template. Feature names must be truthful: saved drafts are not live checkouts, pending provider accounts are not active, and a chart must never invent money.

## Research findings

### Square: individual team identity and location access
Square's UK team workflow uses individual profiles and personal passcodes, lets owners select permission sets, assigns team members to locations and supports editing, deactivation and roster export. Its documentation notes that deactivated profiles can be reactivated later without losing the profile. QuickPay should follow the same core pattern: named staff identity, location-aware access, temporary pause, explicit removal, restore and audit history.
- [Square UK — Add and manage team members](https://squareup.com/help/gb/en/article/8356-add-and-manage-team-members)
- [Square UK — Create and edit permission sets](https://squareup.com/help/gb/en/article/5822-employee-permissions)

### Shopify POS: an overview that connects insight to action
Shopify's POS overview provides gross sales, orders, discounts and returns; time filters such as Today, Last 7 days and Last 30 days; location filtering; and direct entry points to staff and location management. Its activity log helps owners review high-risk actions such as refunds and manual discounts. QuickPay's home should therefore combine a small, accurate financial snapshot, a date range, a location filter, recent transactions, business readiness and direct shortcuts.
- [Shopify — Point of Sale overview](https://help.shopify.com/en/manual/sell-in-person/getting-started/shopify-pos-from-admin/overview)

### Stripe: the complete money workflow
Stripe groups payment operations into accepting payments, processing and handling disputes, settlement and reconciliation, payouts and reporting. Its Dashboard supports searchable records, exports, real-time data, refunds and dispute review. QuickPay's Money area should follow that workflow: transaction ledger, payment detail, refund/dispute status, verified payouts, reconciliation and exports—not just decorative sales cards.
- [Stripe — Payments features](https://stripe.com/payments/features)

### UK data protection: deletion is not always erasure
The ICO explains that the right to erasure is not absolute. Certain information may need to be restricted rather than erased where it must be retained for evidence or legal reasons. QuickPay must distinguish staff access removal, business closure and personal-account deletion. It must not promise that a login deletion wipes all financial history.
- [ICO — Right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)
- [Data Protection Act 2018, section 47](https://www.legislation.gov.uk/ukpga/2018/12/section/47)

## Recommended information architecture

| Group | Pages | Purpose |
| --- | --- | --- |
| Home | Home | Performance, readiness, recent activity and the next useful task. |
| Money | Transactions, Payouts, Payment links, Invoice drafts | Track and prepare money-related work. |
| Sales | Customers, Product catalogue | Understand buyers and the products/services sold. |
| Team & locations | Staff & access, QR codes, Locations | Manage people, permissions, branches and attribution. |
| Reports | Business reports, Activity log | Measure performance and inspect important workspace changes. |
| Business & security | Tax profile, Business profile, Account & security | Maintain business information and manage account access. |

Use labels that explain the owner's task rather than internal database objects. “Staff & access” is more specific than “People”; “Product catalogue” is clearer than “Products”; “Invoice drafts” makes the unfinished lifecycle explicit. Avoid status labels like “Active” on a payment-link record when checkout cannot collect a payment.

## Feature priority: essential versus optional

### P0 — required before live payments

| Capability | Minimum safe release |
| --- | --- |
| Merchant onboarding | Provider-hosted or embedded onboarding for each merchant; show verification requirements, capability state, test/live mode and restrictions. |
| Secure checkout | Use provider checkout elements. QuickPay must never collect raw card numbers or bank credentials directly. |
| Payment confirmation | Verify provider webhooks on the server. A return URL or browser-side “success” state must not mark a payment as paid. |
| Transaction ledger | Stable reference, timestamp, amount, currency, status, provider fees, refunds, receipt details, business, staff and location attribution. |
| Refunds and disputes | Provider-backed full/partial refunds, permissions, reason, status and audit history. Disputes need a visible case/status workflow. |
| Payouts and settlement | Provider-sourced balances, payout status, fees and reconciliation. Never invent available funds, settlement dates or expected totals. |
| Staff identity | Individual credentials, owner/admin/manager/staff roles, location scope, invite/setup, edit, pause, remove, restore and one-time passcode reset. |
| Access control | Enforce permissions in API routes. Provider settings, business closure, team management, refunds and sensitive exports must not rely on hidden buttons alone. |
| Audit log | Record who changed access, refunded money, edited settings, closed a workspace or performed another sensitive action. |
| Business lifecycle | Safe business closure and personal-account deletion, recent reauthentication and a retention review that preserves necessary financial history. |

### P1 — needed for a credible first merchant release

- **Home:** date range and location filter; gross, net after refunds, transaction and refund totals; provider readiness; recent payments; setup attention list; quick actions.
- **Transactions:** searchable ledger, date/status filters, detail view, receipt and export of the full filtered dataset.
- **QR studio:** staff/location QR destinations, preview, print, download, pause, reissue and destination testing.
- **Staff:** searchable roster, role, location, access state, last activity, edit, reset, pause, remove, restore and export.
- **Locations:** address, contact, business hours, default branch and active/paused state.
- **Product catalogue:** item/service, SKU, category, price, tax treatment and inventory tracking settings.
- **Customer basics:** payment history, receipt identity, privacy and contact preferences.
- **Reports:** daily/weekly/monthly views, staff and location totals, refunds, exports and an explicit report period.
- **Business and account settings:** identity, support contact, tax profile, password/security, sign-out, closure and account deletion controls.

### P2 — operational depth after core payments work

- POS basket, product checkout, tips, receipts and returns.
- Inventory movements, stock adjustments, suppliers and purchase orders.
- Full invoice lifecycle: numbering, PDF, delivery, reminders, overdue state, customer checkout and payment reconciliation.
- Customer profiles, notes, consent/preferences and communication history.
- Scheduled reports, payment-method breakdown, provider fees, VAT reports and deeper staff/location comparisons.
- Bulk QR print packs, controlled QR rotation and scan analytics.
- Fine-grained permission editor, secure invitations and detailed staff activity history.

### Later / optional — not launch blockers

Loyalty points, staff chat, rota/shift management, appointments, marketing automation, advanced CRM pipelines, complex promotions, custom report builders and multiple accounting/ERP integrations. These should not delay accurate payments, trustworthy records or safe team management.

## Home page specification

A merchant should understand the business state within a few seconds:

1. **Welcome and status:** business name, selected location, provider state and one primary action.
2. **Financial snapshot:** net after refunds, gross processed, transaction count and refund total, all tied to a selectable date range.
3. **Performance:** daily sales and previous-period comparison only when the data supports it.
4. **Attention list:** provider verification, missing business information, low stock (when inventory is live), failed payments or unresolved disputes.
5. **Recent transactions:** reference, customer, staff/location, amount, status and time.
6. **Recent changes:** sensitive actions and team events with a link to the complete activity log.
7. **Quick tasks:** add staff, open QR studio, view transactions and manage locations.

Never display a simulated account balance, fake growth percentage, invented payout date or fabricated chart. Empty states must explain what data will appear and which real action enables it.

## Staff lifecycle

- **Add:** create an individual identity, role, location, Staff ID and one-time passcode. Reveal the passcode once and provide a secure copy action.
- **Pause:** temporarily disable sign-in; keep the profile and allow reactivation with its existing credentials.
- **Remove:** revoke sign-in and QR access immediately, clear credentials, record who removed the profile and preserve transaction attribution.
- **Restore:** require owner confirmation and issue a fresh temporary passcode. Never restore an old passcode.
- **Audit:** record add, edit, pause, remove, restore and passcode reset.
- **Permissions:** restrict people to their assigned locations and allowed actions. A manager cannot change their own role or grant themselves owner access.

## Motion system

Motion should make QuickPay memorable without delaying the job:

- **Tear / page reveal:** render the destination underneath, then pull two torn-paper layers apart and peel them off to reveal the new page. Use for general workspace navigation.
- **Tide / wave sweep:** a layered wave sweeps through and recedes. Use for team, location and QR screens.
- **Rush / contactless payment:** a payment card travels towards a terminal, contactless rings appear and a receipt follows. Use for transactions, checkout and payout navigation.

The destination page should remain live underneath the transition. Motion must not block an important action, and reduced-motion preferences must disable it. The QuickPay Q remains the brand mark; repeating a cartoon rocket is not a substitute for product storytelling.

## Current implementation boundary

Present in the codebase (subject to authenticated end-to-end testing): business workspaces and profiles, owner/staff login, PIN-based staff accounts, staff QR records, locations, product records, payment-link records, invoice drafts, customer summaries, a transaction ledger, activity rows, staff pause/remove/restore, account/business closure checks and basic exports.

Not yet a live-payment platform: Stripe Connect onboarding, real checkout, webhook-driven payment creation, refunds/disputes, provider-confirmed balances and payouts, fee reconciliation, invoice issue/send/collect, POS basket, stock movements, complete CRM, custom date-range reporting and a full permission-set editor. A stored payment link or invoice draft is not a collected payment. A QR record is not proof that its destination is a functioning checkout.

## Release acceptance

1. Every financial figure has a known currency, state and date range and comes from a verified provider/ledger record.
2. Sensitive actions are enforced server-side and recorded in an audit event.
3. Staff pause/remove revokes access immediately; restoration issues a new passcode.
4. Staff removal never erases transaction attribution.
5. Business closure is blocked when payment history, provider accounts or issued invoices require managed settlement/retention review.
6. Personal account deletion requires recent reauthentication, resolves workspace membership and preserves financial records that must be retained.
7. Search, filters and exports operate on the complete matching dataset, not only the visible page.
8. Empty, loading, error, access-denied and disabled-provider states are truthful and designed.
9. Desktop, tablet and mobile layouts work with keyboard access and reduced motion.
10. Create/edit/pause/remove/restore/QR/export flows are tested against real Supabase and provider environments before being called complete.

## References
- Square UK — [Add and manage team members](https://squareup.com/help/gb/en/article/8356-add-and-manage-team-members)
- Square UK — [Create and edit permission sets](https://squareup.com/help/gb/en/article/5822-employee-permissions)
- Shopify — [Point of Sale overview](https://help.shopify.com/en/manual/sell-in-person/getting-started/shopify-pos-from-admin/overview)
- Stripe — [Payments features](https://stripe.com/payments/features)
- ICO — [Right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)
- UK legislation — [Data Protection Act 2018, section 47](https://www.legislation.gov.uk/ukpga/2018/12/section/47)
