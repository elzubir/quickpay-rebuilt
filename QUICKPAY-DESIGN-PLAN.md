# QuickPay visual rebuild

## Design direction

The reference is [DICH — A New Era of Futuristic Fashion](https://dich-fashion.webflow.io/). The rebuild borrows its *design language*, not its assets or page copy: an editorial scale of typography, dark system-like framing, short interface labels, layered visual depth, orbital movement and deliberate transitions. Those ideas are translated into a payment product rather than a fashion campaign.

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

- Homepage: new editorial hero, orbital payment visual, journey section, business workspace preview, adjustable demo and new footer.
- Business access: new dark introduction, cream account panel, new typography and focus states.
- Business dashboard: dark navigation rail, warm workspace canvas, redesigned metrics, panels, tables and status treatments. Existing Supabase and API behaviour remains in place.
- Customer checkout: matching brand, typography, input treatment and payment call-to-action. Existing checkout, QR, staff attribution and optional fundraiser behaviour remain in place.
- Staff portal: matching identity and colour system while retaining its existing passcode and team-management functions.

## Implementation notes

The rebuild uses the existing Next.js, React, Lucide and CSS stack; it does not add a 3D engine or animation dependency. The visual scene is built from CSS perspective, SVG and DOM elements so the interaction remains responsive and comparatively lightweight. Existing payment routes, API requests, Supabase authentication and Stripe checkout calls were not intentionally changed as part of this visual rebuild.

## Verification still required

The files have been committed to `main`, but a production build and browser/device QA have not been run from this editing session. Before treating the redesign as release-ready, check the production build, test the rocket transition from mouse and touch targets, verify sign-in/sign-up and checkout, and inspect narrow mobile layouts plus reduced-motion behaviour.
