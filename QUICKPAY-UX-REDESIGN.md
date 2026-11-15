# QuickPay — interface system and UX plan

## Product direction
QuickPay should feel like a professional merchant product: calm, deliberate, fast to scan and reliable with financial information. SumUp, Square and Shopify POS inform the information hierarchy and task patterns; QuickPay keeps its own rocket identity, colour system and product language.

The visual system uses deep petrol/navy for navigation and product moments, warm chalk for workspace surfaces, forest green for operational emphasis and a restrained lime accent for primary actions and active states. Lime is not used on every card or label. Space Grotesk carries headings and high-value figures; DM Sans handles controls, tables and supporting text.

## Business workspace
Navigation is grouped by merchant tasks: Workspace; Money; Customers & sales; People & places; Insights & settings. Desktop uses a persistent rail, a compact sticky header and one content canvas. The current business, account role and business setup status remain legible. Mobile navigation becomes an off-canvas drawer with scrim, close control, Escape handling and body-scroll restoration.

The Overview leads with four signals: gross processed, transaction count, active team and active QR profiles. Gross processed receives the visual emphasis; supporting measures remain neutral. Three common actions follow. Then come real payment activity, business readiness, recent transactions, provider readiness and tax setup. Empty states explain why there is no data. No sample money, fabricated balances or invented payment trends.

All dashboard sections share the same page heading, spacing scale, card surfaces, status badges, field controls, table rules and responsive behaviour. Tables stay readable and may scroll horizontally within their own container on smaller screens.

## Owner access
Owner sign-in is a focused account task, visually separate from staff sign-in. The left story panel explains the merchant workspace and uses the rocket as a restrained orbital illustration. The right card supports sign-in, account creation, password visibility, confirmation messaging and forgotten-password recovery. The reset-password page has a single focused job and returns the owner to sign-in after a successful update.

## Staff access
Staff access is a two-field sign-in: Staff ID (or permitted owner email) and 6–10 digit passcode. There is no on-screen keypad. Mobile devices use the native numeric keyboard; desktop staff can use a physical keyboard. Passcode visibility is optional via a reveal control. A clear loading state restores existing sessions without flashing the login form. The page tells staff how to recover access through their owner or manager and does not promise self-service recovery that does not exist.

The rocket illustration sits on a dark story panel; the light form stays legible and fast. No decorative effect blocks the authentication task.

## Accessibility and motion
Keyboard focus is visible on all inputs, buttons, links and menus. Inputs have explicit labels and browser autocomplete hints. Motion respects reduced-motion preferences. The shared route transition is separate from authentication submission.

## Acceptance checks
- Owner login remains the default mode and signup can be selected.
- Owner sign-in supports password visibility, confirmation messaging and password-reset requests.
- Reset links route to a working page that validates the recovery session and updates the password.
- Staff sign-in accepts Staff ID or supported owner email and a 6–10 digit passcode.
- Staff sign-in works with native numeric keyboard and physical keyboard, without an on-screen keypad.
- Passcode reveal is optional and the field remains obscured by default.
- A saved staff session is restored before presenting the login form.
- Dashboard navigation remains labelled, keyboard-operable and responsive.
- Overview values come from stored business data only.
- Cards, tables, fields, badges and empty states share one design system.
- Reduced-motion preference is respected.
- Type-check and production build pass before the release is considered complete.
