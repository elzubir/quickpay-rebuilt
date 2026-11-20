-- Regression test: cumulative Stripe refund snapshots must never move
-- either the service or fundraiser ledger backwards.
-- All synthetic payment rows are rolled back at the end.

begin;

do $test$
declare
  result record;
  payment_row record;
  donation_row record;
begin
  insert into public.payment_transactions (
    stripe_session_id, stripe_payment_intent_id, amount_pence, currency, status,
    reference, refunded_pence, paid_at, subtotal_pence, tax_amount_pence, total_amount_pence
  ) values (
    'cs_quickpay_atomic_refund_test', 'pi_quickpay_atomic_refund_test', 1000, 'gbp', 'paid',
    'refund-projection-test', 0, clock_timestamp(), 1000, 0, 1000
  );

  insert into public.fundraising_contributions (
    stripe_session_id, stripe_payment_intent_id, amount_pence, currency, status,
    supporter_email, refunded_pence, paid_at
  ) values (
    'cs_quickpay_atomic_refund_test', 'pi_quickpay_atomic_refund_test', 200, 'gbp', 'paid',
    'refund-test@example.invalid', 0, clock_timestamp()
  );

  select * into result from public.quickpay_apply_legacy_refund(
    'pi_quickpay_atomic_refund_test', 150, 1000, 200, false
  );
  if result.payment_updated is distinct from true or result.donation_updated is distinct from true then
    raise exception 'Partial refund was not applied to both ledgers';
  end if;

  select refunded_pence,status into payment_row
    from public.payment_transactions where stripe_payment_intent_id='pi_quickpay_atomic_refund_test';
  select refunded_pence,status into donation_row
    from public.fundraising_contributions where stripe_payment_intent_id='pi_quickpay_atomic_refund_test';
  if payment_row.refunded_pence <> 150 or payment_row.status <> 'partially_refunded'
     or donation_row.refunded_pence <> 0 or donation_row.status <> 'paid' then
    raise exception 'Initial service-first partial refund allocation is incorrect';
  end if;

  perform public.quickpay_apply_legacy_refund('pi_quickpay_atomic_refund_test', 1100, 1000, 200, false);
  -- An earlier cumulative snapshot arriving afterwards must not reduce refunds.
  perform public.quickpay_apply_legacy_refund('pi_quickpay_atomic_refund_test', 400, 1000, 200, false);

  select refunded_pence,status into payment_row
    from public.payment_transactions where stripe_payment_intent_id='pi_quickpay_atomic_refund_test';
  select refunded_pence,status into donation_row
    from public.fundraising_contributions where stripe_payment_intent_id='pi_quickpay_atomic_refund_test';
  if payment_row.refunded_pence <> 1000 or payment_row.status <> 'refunded'
     or donation_row.refunded_pence <> 100 or donation_row.status <> 'partially_refunded' then
    raise exception 'A stale earlier refund event regressed the cumulative refund projection';
  end if;

  perform public.quickpay_apply_legacy_refund('pi_quickpay_atomic_refund_test', 1200, 1000, 200, false);
  perform public.quickpay_apply_legacy_refund('pi_quickpay_atomic_refund_test', 900, 1000, 200, false);

  select refunded_pence,status into payment_row
    from public.payment_transactions where stripe_payment_intent_id='pi_quickpay_atomic_refund_test';
  select refunded_pence,status into donation_row
    from public.fundraising_contributions where stripe_payment_intent_id='pi_quickpay_atomic_refund_test';
  if payment_row.refunded_pence <> 1000 or payment_row.status <> 'refunded'
     or donation_row.refunded_pence <> 200 or donation_row.status <> 'refunded' then
    raise exception 'A stale event regressed a fully refunded payment';
  end if;

  insert into public.fundraising_contributions (
    stripe_session_id, stripe_payment_intent_id, amount_pence, currency, status,
    supporter_email, refunded_pence, paid_at
  ) values (
    'cs_quickpay_direct_refund_test', 'pi_quickpay_direct_refund_test', 500, 'gbp', 'paid',
    'direct-refund-test@example.invalid', 0, clock_timestamp()
  );

  perform public.quickpay_apply_legacy_refund('pi_quickpay_direct_refund_test', 300, 0, 0, true);
  perform public.quickpay_apply_legacy_refund('pi_quickpay_direct_refund_test', 100, 0, 0, true);

  select refunded_pence,status into donation_row
    from public.fundraising_contributions where stripe_payment_intent_id='pi_quickpay_direct_refund_test';
  if donation_row.refunded_pence <> 300 or donation_row.status <> 'partially_refunded' then
    raise exception 'Direct fundraiser refund was not monotonic';
  end if;
end
$test$;

rollback;
