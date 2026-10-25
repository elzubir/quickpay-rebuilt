# QuickPay Rebuilt

A Next.js QR-led checkout app for GBP card payments, with Stripe Checkout, a Supabase-backed staff portal, and a webhook-driven payment ledger.

## Important payment distinction

This build accepts **card payments through Stripe Checkout**. A QR code links to the web checkout; it does not initiate a UK bank transfer. Do not describe a QR scan as proof of payment. The payment ledger is updated only from a signature-verified Stripe webhook. If you need bank-transfer QR codes, a compatible bank/payment provider and business onboarding are required.

## Local setup

1. Create a Supabase project and run `supabase/schema.sql` in its SQL editor.
2. Copy `.env.example` to `.env.local` and fill in the Supabase URL, anon key, service-role key, Stripe test secret, Stripe webhook signing secret, and app URL. Keep service-role and Stripe secrets server-only.
3. Install dependencies with `npm install` and run `npm run dev`.
4. Create staff users in Supabase Auth and add matching `staff_profiles` rows. Assign the `owner` role only to trusted owners.
5. In Stripe test mode, create a webhook endpoint for `/api/stripe/webhook` and subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `charge.refunded`.
6. Test checkout with Stripe test cards before adding live credentials.

## Environment variables

- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — server only
- `STRIPE_SECRET_KEY` — server only
- `STRIPE_WEBHOOK_SECRET` — server only

## Current scope and limitations

- Checkout uses Stripe Checkout for cards; no bank-transfer processing is implemented.
- Staff sign-in checks the Supabase Auth session and active staff profile; the summary API enforces the role and returns the latest 100 ledger rows.
- QR scan logging is best-effort and requires a valid staff UUID.
- The schema intentionally provides no direct client access to financial tables; server routes use the service-role key.
- Before live use, complete refund reconciliation (including partial refunds), rate limiting and abuse controls, monitoring/alerting, password reset/invite workflow, full audit logging, accessibility/security review, and legal/compliance review. Do not use production credentials until tested.

## Build

`npm run build`
deployment pushing
