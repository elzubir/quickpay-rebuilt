# QuickPay Rebuilt

QuickPay is a Next.js QR-led checkout app for GBP card payments, with Stripe Checkout, a Supabase-backed staff portal, and a webhook-driven payment ledger.

## Hosting and deployment

The source of truth is this GitHub repository. GitHub Actions runs type-checks and a production build on pushes to `main`. Production deployment is configured for **Cloudflare Workers** using the OpenNext adapter; it does not require Vercel.

### One-time deployment setup

1. In Cloudflare, create or select an account and note the account ID.
2. In GitHub, open **Settings → Secrets and variables → Actions** and add:
   - `CLOUDFLARE_API_TOKEN` — a Cloudflare API token with permission to edit Workers.
   - `CLOUDFLARE_ACCOUNT_ID` — the Cloudflare account ID.
   - `NEXT_PUBLIC_APP_URL` — the final public URL for the deployed app.
   - `NEXT_PUBLIC_SUPABASE_URL` — the Supabase project URL.
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — the Supabase anon/publishable key.
3. In Cloudflare Workers, set these **server-side secrets** for the `quickpay-rebuilt` Worker:
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `STRIPE_SECRET_KEY`
   - `STRIPE_WEBHOOK_SECRET`
4. Apply `supabase/schema.sql` in the Supabase SQL editor.
5. In Stripe test mode, create a webhook endpoint at `<your-public-app-url>/api/stripe/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `charge.refunded`.
6. Open **Actions → Deploy QuickPay to Cloudflare Workers** and run the workflow, or push a code change to `main`.

Do not place server-side secrets in `NEXT_PUBLIC_*` variables, source files, or committed `.env` files. Keep Stripe in test mode until checkout, webhook verification, refunds, and the staff portal have been tested end-to-end.

### Local development

1. Create a Supabase project and run `supabase/schema.sql` in its SQL editor.
2. Copy `.env.example` to `.env.local` and fill in the values.
3. Run `npm install`, then `npm run dev`.
4. Run `npm run typecheck` and `npm run build` before committing.

## Important payment distinction

This build accepts **card payments through Stripe Checkout**. A QR code links to the web checkout; it does not initiate a UK bank transfer. Do not describe a QR scan as proof of payment. The payment ledger is updated only from a signature-verified Stripe webhook. If bank-transfer QR codes are required, a compatible bank/payment provider and business onboarding are needed.

## Environment variables

- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — server only
- `STRIPE_SECRET_KEY` — server only
- `STRIPE_WEBHOOK_SECRET` — server only

## Current scope and launch checklist

- Checkout uses Stripe Checkout for cards; no bank-transfer processing is implemented.
- Staff sign-in checks the Supabase Auth session and active staff profile; the summary API enforces the role and returns the latest 100 ledger rows.
- QR scan logging is best-effort and requires a valid staff UUID.
- The schema intentionally provides no direct client access to financial tables; server routes use the service-role key.
- Before live use, complete refund reconciliation (including partial refunds), rate limiting and abuse controls, monitoring/alerting, password reset/invite workflow, full audit logging, accessibility/security review, and legal/compliance review.
- A successful build is not proof that payment processing is ready for real money. Run test-mode checkout and verify the signed webhook and staff dashboard before enabling live Stripe credentials.
