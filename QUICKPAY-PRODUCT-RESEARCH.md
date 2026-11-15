# QuickPay product research and product priorities

**Product definition:** QuickPay is a QR-led merchant operating workspace. A customer scans a staff or checkout QR, the merchant attributes the sale to the correct person/location, and the owner manages payments, people, products and business operations from one place. It should feel like a reliable payments product first, not a generic admin template.

**Research basis:** The structure below is informed by UK merchant products and official guidance from Square, Shopify POS, Stripe Connect and the UK Information Commissioner's Office. These are product-pattern references, not claims that QuickPay already has feature parity.

## What a merchant platform must get right

### 1. Trust and money movement — essential
- A verified merchant onboarding flow with explicit test/live states and a clear list of outstanding provider requirements.
- Checkout that uses a regulated payment provider's hosted or embedded payment components. QuickPay must never collect raw card numbers or bank credentials in its own form.
- A transaction ledger with stable IDs, timestamps, amount, currency, fee/refund breakdown, payment method, customer receipt details, staff attribution and location attribution.
- Webhook-verified payment status. The browser redirect alone must never mark a payment as paid.
- Refunds and partial refunds with permissions, reason, audit event and provider reconciliation.
- Payout status and settlement records sourced from the provider. Never invent a balance, estimated payout date or fee.
- Clear handling for pending, failed, paid, partially refunded, refunded, disputed and reversed transactions.

### 2. People, permissions and locations — essential
- Each staff member has an individual identity and personal passcode; shared logins destroy attribution.
- Owner, administrator, manager and staff access must be distinct.
- Permissions need to be explicit and server-enforced, not only hidden buttons. In particular, bank/provider settings, business deletion, member management, refunds and exports are high-risk actions.
- Location assignment scopes which branch's data and operations a team member can access.
- Invite, edit, pause, remove and restore access; generate a replacement passcode; show who made each change.
- A staff departure should disable sign-in and public QR access immediately while preserving transaction attribution that must remain in the ledger.

Square's UK team workflow combines personal passcodes, job details, permission sets and location assignment. Its permissions guidance says access determines what team members can see or do, with location access controlling which location's data they can manage. Shopify POS likewise uses unique staff PINs and roles, with staff actions attributed to the person using the PIN.

### 3. Day-to-day merchant operations — essential
- A home screen showing real sales totals, net after refunds, transaction count, provider readiness and recent activity.
- Transactions with search, date/status filters, detail view and export.
- A QR studio for staff and location-specific QR destinations, including preview, print, download, pause and reissue.
- A people directory and location manager.
- A catalogue with price, tax treatment and inventory setting. Inventory counts should only change from an audited stock action or completed sale.
- A customer record that is built from real transaction data and has a clear privacy/consent model.
- An audit log for access changes, refunds, payout actions, settings changes and business closure.

### 4. Reporting — essential, then deepen
- Minimum launch reports: daily sales, transaction count, refunds, net/gross, staff attribution and location attribution.
- Date-range filters and CSV exports must operate on the full database query, not merely the currently loaded page.
- Later reporting can add payment methods, product/category sales, fees, VAT/tax, disputes, discounts, cash tracking and comparisons.

Shopify POS reporting includes sales and staff performance views. Square provides merchant reports and analysis for sales, items, categories, discounts, taxes and transaction information. QuickPay should start with the reliable subset and only show metrics its ledger can prove.

## Feature priority

| Priority | Build | Why |
| --- | --- | --- |
| P0 — before live payments | Stripe Connect onboarding, account capability checks, hosted/embedded checkout, webhook verification, payment ledger, provider fees, refunds, payout reconciliation, test/live separation | Money and merchant readiness must be correct before the interface promises that a payment can be accepted. |
| P0 — before a team pilot | Individual staff identities, roles and server-side permissions, location scope, staff removal/restore, passcode reset, audit log, QR pause/reissue | Access, attribution and branch separation are core trust requirements. |
| P1 — first merchant release | Full transaction details, receipts, CSV exports, sales reports, QR print packs, business profile, support settings, tax profile, business closure and account controls | These form the basic owner workflow around actual trading. |
| P2 — operational depth | Real POS basket, catalogue checkout, stock movements, purchase orders, invoice issue/PDF/send/payment, richer customer profiles, scheduled reports and notifications | Valuable after real payments and reporting are reliable. |
| Later / optional | Loyalty, staff chat, rosters, appointment booking, advanced custom dashboards, marketing automation, complex promotions | These can distract from the central job: taking, attributing and reconciling payments. |

## Navigation and language

The redesigned merchant desk groups features around how an owner works:

- **Home:** overview, setup readiness and recent activity.
- **Money:** Transactions, Payouts, Payment links and Invoices.
- **Customers & sales:** Customers and Products.
- **Operations:** People, QR studio and Locations.
- **Insights:** Insights and Activity log.
- **Business & account:** Tax settings, Business settings and Account & security.

Labels should describe the job rather than the database object. Use “Transactions” instead of “Payments” for the ledger, “People” instead of “Team” for staff access, “QR studio” instead of “QR centre”, and “Insights” instead of a vague “Reports”. The navigation labels deliberately stay factual: a saved payment link is not a working checkout, a draft invoice is not an issued invoice, and a pending provider account is not an active payment account.

## Interaction and motion principles

QuickPay uses three purposeful transitions:
- **Tear / reveal:** two paper layers pull apart and reveal the destination page underneath.
- **Tide / sweep:** a layered wave moves across people, location and operations screens.
- **Rush / tap:** a payment card accelerates across the frame with contactless rings for checkout and money flows.

Animations are a transition layer, not a loading delay. The target page should render underneath, route changes should not be blocked by a long animation, and reduced-motion preferences should disable motion. Do not use the same rocket on every screen; reserve the brand mark for product identity and launch moments.

## Account closure, staff removal and records

Staff removal is an access action, not a financial deletion: block sign-in, disable QR, keep necessary ledger attribution, and allow owners to review or restore the profile where appropriate.

Business closure and personal account deletion are separate actions. Business self-service deletion should only be available when there is no payment history, issued invoice, or connected provider account. Otherwise the account needs a managed closure and retention review. Personal account deletion must not silently delete financial records or break transaction attribution.

The ICO says the UK right to erasure is not absolute and can have exceptions, including legal obligations and legal claims. This means QuickPay should not promise that every record disappears when a login or workspace is closed. A valid erasure request needs a case-by-case data review and clear communication; this product note is not legal advice.

## Current QuickPay implementation boundary

Already present in the codebase: business workspaces, basic onboarding, staff PIN accounts, locations, staff QR records, products, draft invoices, payment-link records, customer summaries, a transaction ledger and audit rows.

Not yet live or complete: Stripe Connect onboarding, actual checkout, webhook-based payment creation, refunds, verified payouts, full invoice issue/send/collect lifecycle, inventory movements, complete CRM, date-range reporting, fully granular permission sets, and bulk QR management. A stored link or draft is not a payment.

## Acceptance checklist for each release

1. Does the screen show only facts backed by provider or database records?
2. Are permissions checked by the API for every sensitive action?
3. Does staff removal revoke access and QR immediately without deleting necessary attribution?
4. Are all amounts and totals tied to a known currency and date range?
5. Does each destructive action require recent password confirmation and a clear summary of what stays or goes?
6. Are empty, loading, error and permission-denied states designed as carefully as the happy path?
7. Does desktop, tablet and mobile navigation behave consistently, including keyboard access and reduced motion?
8. Are the real create/edit/remove/restore flows tested against Supabase and the payment provider before calling them finished?

## References

- Square UK — [Add and manage team members](https://squareup.com/help/gb/en/article/8356-add-and-manage-team-members)
- Square UK — [Create and edit permission sets](https://squareup.com/help/gb/en/article/5822-employee-permissions)
- Square UK — [Set up analytics and reporting](https://squareup.com/help/gb/en/article/5072-summaries-and-reports-from-the-online-dashboard)
- Shopify — [Point of Sale staff management](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/staff-management)
- Shopify — [Managing staff in the Shopify POS app](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/staff-management/managing-staff)
- Shopify — [Managing Shopify POS PINs](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/manage-your-shopify-pos-pin)
- Stripe — [Connect platforms](https://support.stripe.com/topics/connect-%28platform%29?locale=en-GB)
- Stripe — [Platform onboarding and risk requirements](https://support.stripe.com/questions/connect-platforms-manage-onboarding-and-risk-requirements-for-connected-accounts?locale=en-GB)
- ICO — [Right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)
