-- Apply cumulative Stripe refund snapshots monotonically and atomically.
-- Stripe may deliver refund events out of order; an older snapshot must never
-- reduce the refunded amount already recorded in either related ledger row.

create or replace function public.quickpay_apply_legacy_refund(
  p_payment_intent_id text,
  p_total_refund_pence bigint,
  p_base_amount_pence bigint,
  p_donation_amount_pence bigint,
  p_direct_fundraiser boolean default false
)
returns table(payment_updated boolean, donation_updated boolean)
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_payment_amount bigint;
  v_payment_refunded bigint;
  v_donation_amount bigint;
  v_donation_refunded bigint;
  v_has_payment boolean := false;
  v_has_donation boolean := false;
  v_base_amount bigint := 0;
  v_base_refund bigint := 0;
  v_donation_refund bigint := 0;
  v_final_base_refund bigint := 0;
  v_final_donation_refund bigint := 0;
  v_payment_updated boolean := false;
  v_donation_updated boolean := false;
begin
  if p_payment_intent_id is null
     or length(btrim(p_payment_intent_id)) < 1
     or length(p_payment_intent_id) > 255 then
    raise exception 'A valid Stripe payment intent ID is required';
  end if;

  if p_total_refund_pence is null or p_total_refund_pence < 0
     or p_base_amount_pence is null or p_base_amount_pence < 0
     or p_donation_amount_pence is null or p_donation_amount_pence < 0 then
    raise exception 'Refund and allocation amounts must be non-negative integer pence';
  end if;

  -- All callers lock the service row first, then the fundraiser row, so a
  -- combined refund is applied consistently in one database transaction.
  select amount_pence, refunded_pence
    into v_payment_amount, v_payment_refunded
  from public.payment_transactions
  where stripe_payment_intent_id = p_payment_intent_id
  for update;
  v_has_payment := found;

  select amount_pence, refunded_pence
    into v_donation_amount, v_donation_refunded
  from public.fundraising_contributions
  where stripe_payment_intent_id = p_payment_intent_id
  for update;
  v_has_donation := found;

  -- Stripe can deliver a refund event before the Checkout completion event
  -- creates local ledger rows. The later Checkout event performs a provider
  -- state reconciliation, so this call safely becomes a no-op.
  if not v_has_payment and not v_has_donation then
    return query select false, false;
    return;
  end if;

  if p_direct_fundraiser then
    v_base_amount := 0;
    v_donation_amount := coalesce(v_donation_amount, p_donation_amount_pence);
  else
    v_base_amount := coalesce(v_payment_amount, p_base_amount_pence);
    v_donation_amount := coalesce(v_donation_amount, p_donation_amount_pence);
  end if;

  if v_base_amount < 0 or v_donation_amount < 0
     or v_base_amount > 9000000000000000
     or v_donation_amount > 9000000000000000
     or v_base_amount + v_donation_amount > 9000000000000000 then
    raise exception 'Refund allocation amounts are outside the supported range';
  end if;

  if p_total_refund_pence > v_base_amount + v_donation_amount then
    raise exception 'Provider refund exceeds the recorded payment amount';
  end if;

  v_base_refund := least(v_base_amount, p_total_refund_pence);
  v_donation_refund := least(v_donation_amount, greatest(p_total_refund_pence - v_base_amount, 0));

  if v_has_payment then
    v_final_base_refund := greatest(coalesce(v_payment_refunded, 0), v_base_refund);
    update public.payment_transactions
    set refunded_pence = v_final_base_refund,
        status = case
          when v_final_base_refund >= v_base_amount then 'refunded'
          when v_final_base_refund > 0 then 'partially_refunded'
          else 'paid'
        end,
        updated_at = clock_timestamp()
    where stripe_payment_intent_id = p_payment_intent_id;
    v_payment_updated := true;
  end if;

  if v_has_donation then
    v_final_donation_refund := greatest(coalesce(v_donation_refunded, 0), v_donation_refund);
    update public.fundraising_contributions
    set refunded_pence = v_final_donation_refund,
        status = case
          when v_final_donation_refund >= v_donation_amount then 'refunded'
          when v_final_donation_refund > 0 then 'partially_refunded'
          else 'paid'
        end,
        updated_at = clock_timestamp()
    where stripe_payment_intent_id = p_payment_intent_id;
    v_donation_updated := true;
  end if;

  return query select v_payment_updated, v_donation_updated;
end;
$function$;

revoke all on function public.quickpay_apply_legacy_refund(text, bigint, bigint, bigint, boolean)
  from public, anon, authenticated;
grant execute on function public.quickpay_apply_legacy_refund(text, bigint, bigint, bigint, boolean)
  to service_role;

comment on function public.quickpay_apply_legacy_refund(text, bigint, bigint, bigint, boolean)
  is 'Applies cumulative legacy Stripe refunds monotonically and updates service and fundraiser ledgers atomically. Service-role only.';
