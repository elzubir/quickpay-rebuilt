# Tap to Pay implementation plan

## Product state

QuickPay currently has a Next.js web application for business setup, team access, QR profiles and payment records. It does not currently contain a native iOS or Android application, a Stripe Terminal integration, or an active Tap to Pay transaction flow.

The dashboard now includes a Tap to Pay workspace page. It is an honest setup and roadmap screen; it does not collect card data or start payments.

## What Tap to Pay requires

Stripe's Tap to Pay functionality is integrated through Stripe Terminal's native iOS or Android SDK. The Terminal integration is required before adding Tap to Pay support. The web dashboard cannot itself read a phone's contactless NFC tap.

Official references:
- Stripe Tap to Pay overview: https://stripe.com/gb/terminal/tap-to-pay
- Stripe Terminal Tap to Pay support and integration FAQ: https://support.stripe.com/questions/tap-to-pay-on-iphone-or-android-and-stripe-terminal?locale=en-GB
- Stripe's Terminal SDK supports native iOS, Android and React Native app integrations.

UK availability is listed for compatible iPhone and Android devices, subject to supported-device, regional and provider requirements. Availability does not mean QuickPay is already enabled.

## Recommended build sequence

1. **Confirm merchant and funds-flow responsibilities.** Decide which legal business is contracting with the customer, who owns refunds and disputes, who receives funds, and how platform fees are handled. This must be settled before implementing a Connect charge pattern.
2. **Complete the merchant provider foundation.** Finish connected-account onboarding, capability state, business-to-account mapping, Terminal location setup and server-side permissions. Store provider identifiers server-side only.
3. **Create the mobile application.** Build an authenticated iOS and Android client (or a React Native app) with a secure QuickPay staff session. The mobile app must resolve the permitted business, staff member and location from the server, not trust identifiers supplied by the phone.
4. **Integrate Stripe Terminal.** Add Terminal connection-token support on the server, native reader discovery and connection, device eligibility checks and the Tap to Pay flow. Keep all secret keys on the server.
5. **Create and confirm payments safely.** Create PaymentIntents server-side with a stable idempotency key and metadata for the business, staff member, location and payment channel. Confirm and collect using the Terminal SDK. Do not trust a client success screen as the source of truth.
6. **Complete the ledger.** Add verified Terminal webhook handling, payment method attribution, refund and dispute state, fee and settlement reconciliation, duplicate-event handling and operational logs.
7. **Test before launch.** Test supported devices, interrupted connections, declined payments, duplicate requests, delayed webhooks, refunds, staff access removal, device reassignment and location changes in test mode before any production rollout.

## Data and access model

The existing QuickPay model already has businesses, staff profiles, locations and provider-account records. The Terminal integration should consistently relate each reader session and payment to:

- The authenticated staff profile.
- The business that staff member belongs to.
- The business location assigned to that session.
- The connected provider account selected by the server.
- The payment record and verified provider event.

A staff member must never be able to switch to another business by changing a request field. The server should derive and validate the business and account from the authenticated staff session.

## UI behavior until the integration is complete

- Show Tap to Pay as **In development**.
- Show provider account status separately from Terminal/Tap to Pay readiness.
- Explain that the web dashboard is for setup and reporting; acceptance happens inside the mobile app.
- Do not show an enabled “Start payment” action or simulate a successful live payment.
- Keep QR profile and transaction screens explicit about whether provider-backed payments are active.

## Launch gate

Do not enable live Tap to Pay until the legal business operator and payment provider have completed onboarding and the native mobile implementation, connected-account flow, ledger, webhook, refunds and reconciliation have passed testing. Live operation must be controlled by an authorised business operator and follow the provider's verification requirements.
