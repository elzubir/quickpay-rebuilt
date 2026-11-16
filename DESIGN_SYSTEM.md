# QuickPay design system

This is the shared visual foundation for the public site, owner workspace, staff portal, sign-in surfaces and customer QR profile.

## Brand and colour roles

- Deep ink: `#171B32` — primary text, navigation and dark workspace panels.
- Ink soft: `#343B5C` — secondary headings and high-emphasis supporting text.
- Cobalt: `#405CF5` — primary action, brand mark, active navigation and selected states.
- Strong cobalt: `#2944D5` — hover and pressed states.
- Coral: `#FF805C` — secondary accent, status highlights and small moments of warmth.
- Paper: `#F5F4EF` — main page canvas and warm neutral surfaces.
- White: `#FFFFFF` — cards, form surfaces and elevated panels.
- Muted: `#69708A` — explanatory and secondary text.
- Border: `#DDE1ED` — dividers and card edges.
- Night: `#141A35` — deep illustrative panels and focused dark surfaces.
- Blue soft: `#E9ECFF` — selected backgrounds and low-emphasis highlight panels.

Cobalt is the primary interaction colour. Coral is an accent, not a second primary button colour. Keep small text on light surfaces at accessible contrast. Text on cobalt buttons is white; status must always use text as well as colour. Merchant custom brand colours remain merchant-owned and are not overwritten by the application theme.

## Typography

- Space Grotesk: display headings, navigation titles, card headings and prominent amounts.
- DM Sans: body copy, labels, form controls, tables and secondary navigation.

Body copy should normally be 11–14px depending on context. Avoid tiny, letter-spaced uppercase labels unless they identify a real section or state. Remove decorative copy that repeats the product name or adds no decision-making value.

## Layout

- Public pages use a clear navigation, one primary message, one dominant action and supporting sections.
- Owner pages use a responsive workspace shell, clear horizontal navigation on desktop and a compact drawer on mobile.
- Sign-in pages use a split editorial layout on wider screens and a stacked layout on mobile.
- Forms group related fields and use visible labels with sufficient contrast.
- Data tables remain horizontally scrollable on narrow screens where a card conversion would lose important context.
- Security and device management belongs inside Account & Security, not a separate unrelated portal.

## Motion

Use motion to communicate hierarchy, orientation or state:
- Owner sign-in uses a slow atmospheric colour field, a short dashboard-card reveal and a restrained action-button light sweep.
- Staff sign-in uses a slow orbit and a subtle floating device panel to reinforce device/session identity.
- Device lists enter with a small stagger; refresh indicators are reserved for loading.
- Keep control transitions around 160–260ms. Large atmospheric motion stays slow and low contrast.
- Respect `prefers-reduced-motion`; no essential information may depend on animation. Disable non-essential movement for reduced-motion preferences.

Avoid motion that looks like a loading state when the app is idle. Animation should never conceal important content or delay access to a form.

## Content rules

Every label, banner or helper sentence must explain a task, status, requirement or next step. Do not add decorative route names, repeated product names, fake live metrics or invented readiness claims.

All demo values must be clearly identified as illustrative. Planned features must carry an explicit in-development status. Do not present a button that appears to activate a payment capability until the full provider and device integration is working.
