# QuickPay — authentication and business workspace rework plan

**Prepared:** 15 November 2026  
**Scope:** Remembered devices and sessions, owner/business sign-in, staff sign-in, and a complete business workspace information-architecture and interaction rework.

## Executive recommendation

Keep the new cobalt / ink / warm-paper visual identity, but rebuild the application structure around three clearly separate experiences:

1. **Business account access** — Supabase email/password authentication for owners and authorised business users.
2. **Staff access** — Staff ID plus passcode, with a separate remembered-device session model suitable for shared devices.
3. **Business workspace** — a persistent application shell, stable Overview destination, task-based navigation, URL-addressable sections, and a role-aware command centre.

Do not identify a browser through invasive fingerprinting. A remembered browser should be represented by a random, first-party device token issued by QuickPay, not by collecting a hardware ID or attempting to uniquely fingerprint the device.

## 1. Current implementation scan

### Business account authentication

- The browser client already sets Supabase `persistSession: true` and `autoRefreshToken: true`. Supabase JS therefore already attempts to retain the session in browser local storage and refresh access tokens.
- Business sign-in is email/password. Signup, email confirmation, forgot-password and password reset flows exist.
- The dashboard restores the Supabase session with `getSession()` and listens for `onAuthStateChange`.
- The application does not currently use `@supabase/ssr`, a server-side cookie client, or a Next.js session-refresh middleware/proxy layer. Business APIs accept a bearer token and validate it server-side.
- There is no visible “Remember this browser” choice, remembered-device registry, active-device list, device revocation UI, or clear in-product session-duration explanation.

**Interpretation:** normal business login already has browser persistence configured. It should ordinarily survive closing and reopening the same browser when site storage is retained. A user being asked to sign in repeatedly is not proof that `persistSession` is missing. First investigate the actual deployed origin, browser storage, Supabase Auth session settings, password-reset/sign-out events, and session refresh failures. The redesign should make the behaviour explicit and add server-aware session handling.

### Staff authentication

- Staff use a separate Staff ID/email plus a 6–10 digit passcode.
- The server issues a custom HMAC-signed session token with a **12-hour expiry**.
- The browser currently stores that token in **`sessionStorage`**. This is scoped to the browser tab session and is cleared when that session ends; it is not a remembered-device implementation.
- Staff requests validate the token, then check that the profile remains active and that its `pin_updated_at` value has not changed. This correctly gives PIN changes/resets a way to invalidate older sessions.
- PIN attempts are counted by IP over a time window. The existing control is IP-based and is not an atomic account-level rate limiter.
- Staff do not have a self-service lost-passcode recovery flow; the owner/admin must help them.

**Interpretation:** staff sign-in is the clearest reason that users will be asked to sign in again after closing a tab or browser. Simply moving the current 12-hour token into local storage and extending it to 30 days would be an inadequate security fix because the session is not individually registered or centrally revocable.

### Overview access

- The dashboard already defaults to `overview` when it opens.
- Overview is already the first item in the business navigation.
- However, dashboard sections are selected using component state. The selected section is not currently represented as a stable page URL. This makes direct links, browser Back/Forward navigation, bookmarks and restoring the exact page after refresh less reliable than they should be.

**Decision:** Overview will remain a permanent destination available from every business workspace screen. It will have a stable URL and will never require signing out and back in.

## 2. Remembered browser and session design

### Desired behaviour

Recommended starting policy:

| Access type | Normal behaviour | Remembered-device behaviour |
| --- | --- | --- |
| Owner / business user | Keep the user signed in across browser restarts on the same browser | 14 days of inactivity, with a 30-day maximum session age |
| Staff on a personal device | Require an explicit “Remember this device” choice | 14 days of inactivity, with a 30-day maximum session age |
| Staff on a shared till / work device | Do not assume the device is personal | Default to no remembered session; provide a clear sign-out action |

These are product defaults to validate against the Supabase plan and Auth configuration before release. Do not promise a 30-day session unless the server actually enforces the maximum age.

### How a browser is remembered

1. On successful sign-in, QuickPay creates a cryptographically random, high-entropy device/session secret.
2. The browser receives a first-party secure cookie for that session. The server stores only a hash of the secret, never the raw secret.
3. The database session record is linked to the authenticated user or staff profile and contains created time, last activity, idle expiry, absolute expiry, revocation state and a human-readable device label.
4. The device label can be a best-effort description such as “Chrome on Windows”. User-agent strings are unreliable and must only be used as a display hint, not as proof of identity.
5. The server refreshes/rotates valid sessions and updates last-used time at a controlled interval. Expired or revoked sessions are rejected by the server.
6. Changing a staff passcode, removing a staff member, disabling a business account, or revoking a device invalidates the relevant sessions.
7. The Account & Security page lists remembered devices and allows “Sign out this device” and “Sign out all other devices”.

**Do not use browser fingerprinting.** It is unreliable across browser updates and privacy settings, can misidentify shared computers, and is unnecessary. The random first-party device token is the browser identifier. Do not store passwords in local storage or create a permanent device identity from hardware/browser characteristics.

### Business-account session implementation

- Move the Next.js application to the supported Supabase SSR pattern using `@supabase/ssr`, with browser and server clients and a session refresh layer compatible with the repository's Next.js version.
- Use the official Supabase Auth session and refresh-token lifecycle rather than creating a second competing owner-auth token.
- Verify authenticated identity server-side for protected pages and actions. Do not treat a browser-provided user object or an unverified cookie as proof of identity.
- Add explicit app-level session policy and user-visible session controls. Supabase Auth's time-box and inactivity controls are plan-dependent; confirm availability in the actual project before relying on dashboard settings alone.
- Keep recent reauthentication for destructive or sensitive actions such as account/business closure and high-impact access changes.

### Staff-session implementation

Create a database-backed staff session registry. A session record should include:

- Session ID and a hash of the random session secret.
- Staff profile ID and business ID.
- Created time, last-used time, idle expiry and absolute expiry.
- Revoked timestamp and revocation reason.
- A safe display label and optional coarse metadata such as user-agent family and a keyed hash of the last IP address.

Issue the random secret in a secure first-party cookie. Do not store the raw secret in the database or expose it in application logs. Rotate the secret on refresh. Validate the session record, staff active status, business status and passcode-version timestamp on every authenticated request. PIN changes and staff removal revoke all associated sessions.

Keep passcode authentication separate from owner email/password authentication. Never turn staff PINs into Supabase owner passwords or mix the two login forms into one credential system.

### Account & Security screen

Add the following controls:
- Remembered devices and last-used time.
- Revoke one device.
- Sign out all other devices.
- Show the current device clearly.
- Change password / change staff passcode.
- Recent-authentication prompts for sensitive changes.
- Optional MFA for owner/admin accounts as a later security milestone.
- Clear explanation of what happens when staff are paused, removed or restored.

## 3. Complete owner and staff access redesign

The two portals should look like one QuickPay product but retain distinct sign-in methods and different safety expectations.

### Owner / business login

**Entry screen**
- One clear sign-in form: email and password.
- A distinct “Create a business account” route, not a competing second primary action.
- Forgot password, email confirmation and resend confirmation states designed into the form.
- A “Remember this browser” explanation/choice tied to the actual 14-day/30-day policy.
- Friendly errors that explain whether the issue is an incorrect password, unconfirmed email, expired session or unavailable service.
- No decorative filler labels, fake activity, or ambiguous “workspace ready” claims.

**After sign-in**
- Resolve the user's business memberships.
- If there is one business, open its Overview.
- If there are multiple businesses, show a proper workspace picker with name, role and status.
- If there are no businesses, open a guided business setup flow.
- Preserve a safe return destination for sign-in links without allowing open redirects.

### Staff login

**Entry screen**
- Staff ID as the primary identifier; email may be an optional supported alternative where configured.
- Numeric passcode input with show/hide and clear length guidance.
- “Remember this device” only when the device is intended to be personal; visibly warn about shared devices.
- A clear “Ask your manager for a new passcode” recovery route.
- Locked/rate-limited states with remaining wait time, without revealing whether a specific Staff ID exists.
- Owner/admin sign-in remains a separate link and opens the owner login screen.

**After sign-in**
- Staff land on a personal “My day” page with their QR destination, current access/location, recent attributed activity and account security.
- Owners/admins using staff credentials land on a distinct owner console or are routed to the business workspace. Do not mix staff and owner dashboard capabilities in one undifferentiated screen.
- Paused or removed staff are denied immediately and shown a safe explanation.

## 4. Complete business workspace rework

Keep the new cobalt, ink, warm-paper and coral identity. Rebuild information architecture and navigation, not just CSS.

### Application shell

**Desktop**
- Persistent navigation rail with a compact/collapsible mode.
- Top bar with business switcher, global search/command palette, notifications, help and account menu.
- Main content area with page title, concise purpose, primary action and relevant filters.
- Optional right-side “Needs attention” panel on Overview, not on every page.

**Mobile**
- Compact top bar with business switcher.
- Drawer navigation and a small, predictable bottom shortcut area for Overview, Transactions and Team.
- Filters and tables designed for touch; no tiny horizontal-scroll nav as the only way to reach a page.

### Navigation structure

| Group | Pages | Main job |
| --- | --- | --- |
| Workspace | Overview | Understand the business and what needs attention |
| Payments | Transactions, Payment links, Invoices, Payouts | Track payment records and payment lifecycle |
| Sales | Products & services, Customers | Maintain the catalogue and customer records |
| Team | Staff & permissions, QR studio, Locations | Manage people, access and attribution |
| Insights | Reports, Activity log | Understand performance and review changes |
| Settings | Business profile, Tax settings, Account & security | Configure identity and access |

Tap to Pay should appear as a roadmap/availability state until the native app and Terminal integration exist. It must not look like a working payment action.

### Overview — permanent home destination

Overview should be reachable from every page without signing out. It should show only data that exists and is confirmed:

- Date range and location filters.
- Net after refunds, gross paid, successful transactions and refunds.
- Provider connection/readiness state, separated from Tap to Pay readiness.
- Setup tasks that have a real next action.
- Recent transactions with direct links to transaction detail.
- Team/QR summary and meaningful activity.
- Empty states that explain what is not connected or not yet available.

The Overview route should be bookmarkable and restorable. Use stable routes or URL query state for dashboard sections instead of keeping the selected tab only in React memory. Browser Back/Forward and refresh must behave predictably.

### Page-level workflows to design

- **Transactions:** database-backed search and filters, date range, status, staff and location filters, transaction detail, provider reference, receipt and refund/dispute state.
- **Payment links:** draft/configuration state now; live checkout only after connected-account checkout is implemented and verified.
- **Invoices:** clearly labelled drafts until numbering, issue/send, PDF, due reminders, payment collection and paid reconciliation exist.
- **Products:** catalogue, categories, variants where needed, stock history and stock changes tied to confirmed sales.
- **Customers:** full profile, transaction history, contact details, notes and consent/preferences where appropriate.
- **Staff & permissions:** role templates, per-action permissions, location scope, staff status, passcode reset, device sessions and audit trail.
- **QR studio:** individual and bulk print packs, preview, copy, download, deactivate/reissue and rotation history.
- **Locations:** address, contact details, time zone, opening hours, staff access scope and location reporting.
- **Reports:** date range, location/staff filters, fees, refunds, net totals, exports and comparison periods.
- **Activity log:** search/filter by actor, date, action and target; critical operations must write an audit event reliably.
- **Business settings:** business identity, brand, provider status, tax profile, security and safe closure/transfer workflows.

## 5. Feature gap audit

### P0 — resolve before any real merchant payment launch

1. **Stripe Connect onboarding and merchant account verification** are not complete for the multi-business platform.
2. **Business QR profiles and payment links are not live checkout flows.** They currently show information or an unavailable state; they cannot collect a business payment.
3. **Connected-account checkout and payment routing** need a reviewed charge model, server-side permissions, idempotency and business/staff/location attribution.
4. **Full webhook lifecycle** needs connected-account events, async success/failure, duplicate-event handling, refunds, disputes, reversals and reconciliation.
5. **Payout/settlement history** must come from provider data; the current payout page is a readiness state, not a payout manager.
6. **Tap to Pay** requires a native iOS/Android or React Native mobile client, Stripe Terminal integration and compatible-device checks. The web dashboard cannot accept an NFC tap.
7. **Launch/privacy readiness:** the public privacy notice still needs the actual operator/legal details, contact, lawful basis and retention schedule reviewed and completed.
8. **Security release gates:** route-level abuse controls, monitoring, webhook failure visibility, backup/restore drills and authenticated end-to-end testing.

### P1 — missing or partial merchant operations

- Transaction detail pages and receipt workflow.
- Full server-side search and flexible date/staff/location filters.
- Payment links that proceed to a verified checkout.
- Invoice issue/send/PDF/reminder/collection lifecycle.
- POS basket and checkout for products/services.
- Inventory movement, restock and stock adjustment history.
- Complete customer records and CRM workflows.
- Custom reports, fee/net settlement metrics, comparisons and scheduled exports.
- Fine-grained staff permission sets and multiple-location access.
- Bulk QR print packs, token rotation history and reliable scan analytics.
- Richer branch operations such as opening hours and location-specific settings.
- Workspace transfer/leave flows and a clearer ownership lifecycle.
- Notification preferences and actionable in-app alerts.

### P1 — security, consistency and test gaps found in the scan

- Staff login throttling is currently IP-based and non-atomic; add atomic IP and account/identifier protection.
- Business and staff access need a proper remembered-device/session registry and revoke controls.
- Some business operation writes and their audit-log inserts are separate operations; use transactions/database functions for changes that must succeed together, and handle audit-write errors.
- The repository's CI runs dependency install, TypeScript and Next.js build, but not automated browser journeys, unit tests, visual regression or accessibility checks.
- No lockfile is present in the repository tree, so dependency installation is not fully reproducible.
- The current product database's Supabase leaked-password protection advisor is reporting that this setting is disabled; review and enable it if compatible with the chosen Auth policy.
- Several tables report RLS enabled with no policies. This appears intended to be fail-closed alongside server-side service-role access and revoked direct client grants; verify grants and server-only access before changing policies. Do not add broad authenticated policies simply to silence the advisor.

### P2 — valuable after core workflows

- Loyalty, promotions, subscriptions, rota/shifts, appointments and team communication.
- Advanced inventory purchasing/supplier management.
- Saved report views and automated exports.
- More detailed customer retention and repeat-visit analytics.

## 6. Database and release dependency discovered

The QuickPay Supabase database currently reports its latest applied migration as `20261115161502`. The repository contains later migrations:

- `20261115180000_staff_dashboard_accurate_aggregates.sql`
- `20261115180500_quickpay_brand_defaults.sql`

A read-only schema check also found that `public.quickpay_staff_dashboard_summary(uuid,uuid,boolean)` is **not present** in the database, while the current staff summary API calls it. Until the correct migration is reviewed and applied to the correct project, that endpoint can return an error. This is a deployment/database mismatch, not a visual issue. Do not apply migrations to production without confirming the target project and reviewing the SQL first.

## 7. Delivery phases and acceptance criteria

### Phase 1 — session foundation
- Confirm Supabase Auth session settings and why business sessions are being lost.
- Add supported SSR session refresh and server-side identity verification.
- Add remembered-device/session tables and revocation.
- Replace staff `sessionStorage` token handling with database-backed, rotating sessions.
- Implement 14-day inactivity and 30-day absolute caps, with explicit shared-device behaviour.
- Test browser restart, tab closure, refresh-token rotation, revocation, PIN reset and staff removal.

**Acceptance:** same remembered browser stays signed in within policy; expired/revoked sessions are rejected server-side; another browser is not silently trusted; logout and credential reset invalidate the correct sessions.

### Phase 2 — owner and staff entry redesign
- Build separate, role-appropriate owner and staff login experiences.
- Add consistent pending, success, error, recovery and rate-limit states.
- Add workspace selection after owner login.
- Add staff personal landing page and owner-console routing.

**Acceptance:** email confirmation, login, reset, multiple businesses, staff PIN reset, device remember/revoke and keyboard/mobile form behaviour all pass end-to-end tests.

### Phase 3 — business workspace architecture
- Rebuild the persistent shell and route structure.
- Make Overview a stable destination and introduce URL-addressable sections.
- Implement responsive navigation, global search, role-aware navigation and business switching.
- Rebuild Overview around real data and actionable next steps.
- Standardise every page's filters, forms, detail screens, empty states and page-level actions.

**Acceptance:** every page can be bookmarked/refreshed; browser Back/Forward works; Overview is one action away from all pages; mobile navigation does not hide essential destinations.

### Phase 4 — operational features
- Prioritise staff permissions, QR studio, transaction detail, customer records and reports.
- Complete invoices, payment links, POS and inventory only with matching backend workflows.
- Make audit logging transactional and searchable.

**Acceptance:** permissions are enforced by APIs, not just by hiding UI; every sensitive change is attributable; exports match the visible filters; no draft is presented as a completed payment.

### Phase 5 — payment launch and Tap to Pay
- Complete eligible provider onboarding, connected-account payment flow, webhook/refund/dispute lifecycle and payout reconciliation.
- Build the native mobile app and Terminal/Tap to Pay flow separately from the web workspace.
- Keep live acceptance disabled until provider approval, end-to-end tests and operational support are complete.

**Acceptance:** test-mode lifecycle passes before any authorised live rollout. Web UI never claims payment success without verified provider confirmation.

## 8. Testing required for every phase

- Unit tests for session expiry, rotation, revocation and role/permission evaluation.
- API tests for owner, admin, manager and staff boundaries.
- Browser end-to-end tests for login, logout, remembered device, expiry, staff PIN reset, workspace switching, Overview navigation and core business tasks.
- Browser restart and multiple-browser tests.
- Accessibility: keyboard-only navigation, screen reader labels, visible focus, contrast, zoom to 200% and reduced motion.
- Responsive review at 320, 375, 390, 430, tablet, 1366 and 1440 CSS-pixel widths.
- Supabase migration verification and security advisor review.
- Stripe test-mode webhooks, duplicate delivery, failed payment, partial/full refund and reconciliation tests.

## Recommended implementation order

Start with **Phase 1 session foundation**, because remembered access affects both login experiences and every protected workspace request. Then redesign both access screens, then rebuild the business shell and Overview. Do not begin with visual changes to the login forms alone: the browser persistence, staff session storage and server validation need to be fixed underneath them first.
