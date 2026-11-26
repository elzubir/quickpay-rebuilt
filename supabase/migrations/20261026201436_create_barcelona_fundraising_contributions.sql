-- Historical fundraising contribution ledger (GBP).
-- Payment/refund state is projected from verified Stripe webhook events.
CREATE TABLE IF NOT EXISTS public.fundraising_contributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_session_id text NOT NULL UNIQUE,
  stripe_payment_intent_id text UNIQUE,
  amount_pence bigint NOT NULL CHECK (amount_pence > 0),
  currency text NOT NULL DEFAULT 'gbp' CHECK (currency = 'gbp'),
  status text NOT NULL DEFAULT 'paid'
    CHECK (status IN ('paid', 'partially_refunded', 'refunded')),
  supporter_name text,
  supporter_email text NOT NULL,
  supporter_message text,
  anonymous boolean NOT NULL DEFAULT false,
  refunded_pence bigint NOT NULL DEFAULT 0
    CHECK (refunded_pence >= 0 AND refunded_pence <= amount_pence),
  paid_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS fundraising_contributions_paid_at_idx
  ON public.fundraising_contributions (paid_at DESC);
CREATE INDEX IF NOT EXISTS fundraising_contributions_status_idx
  ON public.fundraising_contributions (status);

ALTER TABLE public.fundraising_contributions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fundraising_contributions FROM anon, authenticated;
