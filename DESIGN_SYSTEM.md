# QuickPay design system

This is the shared visual foundation for the public site, owner workspace, staff portal and customer QR profile.

## Brand and colour roles

- Deep forest: `#08251C` — primary dark surfaces and hero panels.
- Emerald: `#0B704B` — primary actions, active navigation and interactive accents.
- Strong emerald: `#075B3C` — hover and pressed states.
- Citron: `#D8F36A` — decorative highlights and high-contrast actions on dark surfaces only.
- Porcelain: `#F5F8F3` — page background.
- White: `#FFFFFF` — cards and form surfaces.
- Ink: `#12251B` — primary text.
- Muted ink: `#52675A` — explanatory and secondary text.
- Border: `#DBE5DB` — dividers and card edges.

Do not use citron for small text on white. Do not place muted text on dark surfaces unless it has been checked for readable contrast. Keep text on emerald buttons white, and text on citron buttons deep forest.

## Typography

- Manrope: headings, card titles, prominent amounts and the QuickPay wordmark.
- Inter: body text, labels, form controls, tables and navigation.

Body copy should be 11–14px depending on context. Avoid tiny, letter-spaced uppercase labels unless they identify a real section or state. Remove decorative copy that repeats the product name or adds no decision-making value.

## Layout

- Public pages use a clear navigation, one primary message, one dominant action and supporting sections.
- Owner pages use a light navigation rail, a white top bar and a restrained off-white content canvas.
- Forms group related fields and use labels with enough contrast.
- Status should always use both text and visual treatment; colour alone is not sufficient.
- Mobile navigation becomes a drawer; data tables remain horizontally scrollable where needed.

## Motion

Use motion to communicate hierarchy or state:
- Reveal content as it enters view.
- Use short hover lifts on interactive cards.
- Use the QR scan line and NFC pulse only in illustrative product mockups.
- Keep transitions around 160–260ms for controls.
- Respect `prefers-reduced-motion`; no essential information may depend on animation.

## Content rules

Every label, banner or helper sentence must explain a task, status, requirement or next step. Do not add strings such as decorative route names, repeated product names, fake live metrics or invented readiness claims.

All demo values must be clearly identified as illustrative. Planned features must carry an explicit in-development status. Do not present a button that appears to activate a payment capability until the full provider and device integration is working.
