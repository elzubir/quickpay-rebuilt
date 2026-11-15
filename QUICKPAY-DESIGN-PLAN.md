# QuickPay visual rebuild

## Design direction

The current business workspace now takes its product-structure cues from [SumUp UK](https://www.sumup.com/en-gb/) and SumUp's documented merchant tools: an at-a-glance business overview, clearly separated payment activity, staff access and reporting, and quick routes into common tasks. The official SumUp material describes sales reports, transaction detail, employee-level permissions, multiple business profiles and QR payment links ([business management](https://help.sumup.com/en-GB/sections/4m16OTFeGtZa7A29WZnA0V-business-management), [employee roles](https://help.sumup.com/en-GB/articles/4mbwv5D5RzeasSxqC04cFM-user-types-and-employee-profiles), [QR payment links](https://help.sumup.com/en-GB/sections/-business-management)).

QuickPay borrows those *product patterns*, not SumUp's branding, assets or copy. Its dashboard uses a persistent business navigation rail, clear operational metrics, recent transaction records, setup status and dedicated areas for team, payments, tax and business identity. QuickPay's QR attribution and staff-specific links remain its own product focus. The visual system is intentionally lighter, calmer and more information-led than the earlier experimental direction, with dense data presented in readable cards and tables.

The public QuickPay landing page now uses a clearer product-led structure—product preview, customer journey, business tools and team access—while the signed-in workspace follows the merchant-dashboard design language. The customer checkout remains a focused, separate flow.

## QuickPay identity

| Token | Value | Use |
| --- | --- | --- |
| Night | `#081521` | Main immersive surfaces, workspace navigation |
| Deep blue | `#102431` | Secondary dark surfaces |
| Warm paper | `#F5F4EC` | Product and form surfaces |
| Signal lime | `#CFF76A` | Primary actions, focus and status accents |
| Mint | `#91E4D0` | Supporting confirmation and activity accents |
| Soft violet | `#AAA0FF` | Rare supporting accent |
| Display | Space Grotesk | Headlines, amounts and prominent interface labels |
| Body | DM Sans | Forms, navigation and supporting copy |

The logo is a custom inline SVG rocket mark so it stays crisp at small sizes and does not require an external image asset.

## Motion rules

- The homepage payment core responds subtly to pointer position; orbit lines and supporting interface elements move independently to create depth.
- The sample payment experience changes its state when activated. It is explicitly labelled as a simulation and never creates a real payment.
- Scroll reveals are used for section entrances rather than every individual element.
- The shared rocket transition intercepts only same-origin links that opt in with `qp-rocket-launch`. It flies from the clicked control, navigates using the Next.js App Router and fades away on the destination page.
- Motion is removed or reduced when the visitor has enabled `prefers-reduced-motion`.

## Surfaces updated

- Homepage: product-led hero, product navigation, business workspace preview, QR journey, business-management summary, team access, adjustable demo and footer.
- Business access: new dark introduction, cream account panel, new typography and focus states.
- Business dashboard: dark navigation rail, warm workspace canvas, redesigned metrics, panels, tables and status treatments. Existing Supabase and API behaviour remains in place.
- Customer checkout: matching brand, typography, input treatment and payment call-to-action. Existing checkout, QR, staff attribution and optional fundraiser behaviour remain in place.
- Staff portal: matching identity and colour system while retaining its existing passcode and team-management functions.

## Implementation notes

The rebuild uses the existing Next.js, React, Lucide and CSS stack; it does not add a 3D engine or animation dependency. The visual scene is built from CSS perspective, SVG and DOM elements so the interaction remains responsive and comparatively lightweight. Existing payment routes, API requests, Supabase authentication and Stripe checkout calls were not intentionally changed as part of this visual rebuild.

## SumUp-inspired dashboard implementation

- A merchant-style workspace navigation with Overview, Payments, Staff & QR codes, Tax settings and Business profile.
- An overview focused on actual processed volume, transaction count, active team members and active staff QR links.
- Recent payment activity, a seven-day activity visual and setup/provider status. Empty states are shown when there is no real data; sample sales or fake balances are not used.
- Searchable/filterable transaction records with CSV export, individual staff QR viewing, business profile editing and saved tax settings.
- Responsive navigation and layouts for mobile widths; keyboard focus, clear state badges and reduced-motion handling.

The QuickPay payment-provider connection remains unavailable in this build. The dashboard must not imply that businesses can accept live card payments until secure provider onboarding and verification are implemented.

The files have been committed to `main`, but a production build and browser/device QA have not been run from this editing session. Before treating the redesign as release-ready, check the production build, test the rocket transition from mouse and touch targets, verify sign-in/sign-up and checkout, and inspect narrow mobile layouts plus reduced-motion behaviour.


## Reference links
- [SumUp UK — Products and business tools](https://www.sumup.com/en-gb/)
- [SumUp Business Management — employee profiles, multiple businesses and business tools](https://help.sumup.com/en-GB/sections/4m16OTFeGtZa7A29WZnA0V-business-management)
- [SumUp employee roles and permissions](https://help.sumup.com/en-GB/articles/4mbwv5D5RzeasSxqC04cFM-user-types-and-employee-profiles)
- [SumUp QR payment links](https://help.sumup.com/en-GB/sections/-business-management)


## Public-site implementation
- The homepage describes the current QuickPay product and separates business login, workspace creation and staff access.
- The customer journey explains workspace setup, individual QR links and reviewing provider-confirmed payment records.
- Sample dashboard figures remain clearly marked as illustrative; checkout simulation does not create a real payment.


## Expanded merchant operations release
- Added database-backed products, reusable payment-link records, invoice drafts, business audit events and extended location/team metadata.
- Added customer summaries and full-ledger financial totals through restricted SECURITY INVOKER database functions. Public and authenticated roles cannot execute these summary functions; the server-side service role can.
- Added management screens for payments pagination, reports, customers, payouts readiness, individual QR profiles, payment links, products, invoice drafts and business locations.
- Added a public payment-link information page. It deliberately does not start a payment: connected-account checkout is not activated.
- Staff portal payment links now point to `/pay?staff=...`, not the marketing homepage.
- Navigation between product pages now uses a centre-out page tear, rocket liftoff, exhaust trail, shockwave, paper-edge masks and reduced-motion handling.
- Remaining work: Stripe Connect account onboarding and charges, payout history, full customer profiles, invoice PDF/email lifecycle, product checkout/POS, stock movements, staff invitations and permission editing, branch assignment, QR print/PNG workflows, custom reporting, provider fees, legal/support launch materials and end-to-end browser/device QA.
