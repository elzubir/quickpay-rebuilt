# QuickPay — professional UX redesign

## Product direction

QuickPay should feel like a credible merchant workspace: calm, operational, quick to scan and confident with financial information. SumUp and Square were used as references for information hierarchy and merchant workflows, not as visual templates to copy.

The visual system uses a restrained night-navy navigation rail, warm neutral workspace surfaces, and a controlled lime accent. Lime is reserved for primary actions, active navigation and positive status. Most content remains neutral so transaction figures and operational states carry the attention.

## Business workspace information architecture

The dashboard navigation is grouped by the merchant's tasks rather than presenting thirteen unrelated destinations in one flat list:

- **Workspace:** Overview.
- **Money:** Payments, Payouts, Payment links and Invoices.
- **Customers & sales:** Customers and Products.
- **People & places:** Team, QR centre and Locations.
- **Insights & settings:** Reports, Tax settings and Business profile.

The overview is the landing point, not a collection of every feature. It prioritises recorded financial activity, team and QR counts, recent transactions, business readiness and a small set of next actions. Empty states explain what data is missing and never invent financial activity.

## Navigation and responsive behaviour

Desktop uses a persistent grouped navigation rail, a concise workspace header and a single content canvas. The rail shows the active business and the current role, with the active destination clearly marked.

On smaller screens the navigation becomes an off-canvas drawer with a visible menu trigger, scrim, close control, Escape-key support and scroll lock. Navigation labels remain available; icons do not become the only way to identify a destination.

Buttons, inputs, table actions and navigation controls require visible keyboard focus. Motion respects the reduced-motion user preference.

## Staff access journey

Staff access is separate from business-owner access. The sign-in form asks for:

1. Staff ID (or the owner email for the legacy owner console).
2. The staff member's 6–10 digit passcode.

The owner receives the generated Staff ID at account creation and can view or copy it later. Resetting a passcode returns a new passcode and the Staff ID together; passcodes remain hashed and are never retrievable from the database.

The staff login page uses a two-column composition: a distinct QuickPay team-access story with the orbiting rocket motif, and a focused sign-in form. On mobile the story compresses above the form. The numeric keypad remains available, but a physical keyboard can also be used.

## Motion and brand

The rocket is a brand accent, not a constant distraction. It appears in the shared route transition and in restrained login-page illustrations. The existing page-tear transition stays separate from form interactions and must never delay authentication submission.

## UX acceptance checks

- Desktop dashboard navigation groups all sections and identifies the active destination.
- Mobile navigation opens, closes from the scrim and close button, closes with Escape, and restores body scrolling.
- Business access opens in login mode by default; new owners can deliberately switch to account creation.
- Staff creation shows a Staff ID immediately and offers a copy action.
- Both the legacy staff portal and the business-managed team use the same Staff ID + passcode sign-in API.
- Staff ID is visible to the owner in the team list and QR preview; passcodes are never shown after creation.
- Incorrect credentials, inactive users, network failures and rate limits produce clear feedback.
- Keyboard focus is visible, forms are labelled, and reduced-motion preferences are respected.
- No customer payment is implied to be available until a connected merchant payment flow has been implemented and verified.
