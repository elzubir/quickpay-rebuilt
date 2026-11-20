-- Regression test: partially refunded payments remain settled transactions,
-- while dashboard revenue totals are reduced by the refunded amount.
-- This test inserts synthetic data and rolls it back.

begin;

do $test$
declare
  before_global record;
  after_global record;
  before_staff record;
  after_staff record;
  before_metrics jsonb;
  after_metrics jsonb;
begin
  select * into before_global from public.quickpay_payment_summary();
  select * into before_staff from public.quickpay_staff_payment_summary(null::uuid);
  before_metrics := public.quickpay_staff_dashboard_summary(null::uuid, null::uuid, false)->'metrics';

  insert into public.payment_transactions (
    stripe_session_id, amount_pence, currency, status, reference, staff_id,
    paid_at, customer_email, refunded_pence, business_id,
    subtotal_pence, tax_amount_pence, total_amount_pence
  ) values (
    'cs_quickpay_partial_refund_regression_test', 1000, 'gbp', 'partially_refunded',
    'foundation-regression-test', null, clock_timestamp(),
    'foundation-test@example.invalid', 250, null, 1000, 0, 1000
  );

  select * into after_global from public.quickpay_payment_summary();
  select * into after_staff from public.quickpay_staff_payment_summary(null::uuid);
  after_metrics := public.quickpay_staff_dashboard_summary(null::uuid, null::uuid, false)->'metrics';

  if after_global.paid_count <> before_global.paid_count + 1
     or after_global.paid_total_pence <> before_global.paid_total_pence + 750
     or after_global.today_total_pence <> before_global.today_total_pence + 750
     or after_global.refunded_total_pence <> before_global.refunded_total_pence + 250 then
    raise exception 'Global payment summary did not include the partially refunded payment correctly';
  end if;

  if after_staff.total_pence <> before_staff.total_pence + 750
     or after_staff.paid_count <> before_staff.paid_count + 1 then
    raise exception 'Staff payment summary did not include the partially refunded payment correctly';
  end if;

  if (after_metrics->>'paidCount')::bigint <> (before_metrics->>'paidCount')::bigint + 1
     or (after_metrics->>'paidTotalPence')::bigint <> (before_metrics->>'paidTotalPence')::bigint + 750
     or (after_metrics->>'refundedPence')::bigint <> (before_metrics->>'refundedPence')::bigint + 250 then
    raise exception 'Staff dashboard metrics did not include the partially refunded payment correctly';
  end if;
end
$test$;

rollback;
