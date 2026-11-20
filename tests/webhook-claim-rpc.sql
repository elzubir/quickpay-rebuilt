-- Repeatable database integration test for atomic Stripe webhook claims.
-- Run with a privileged database role; the transaction is rolled back at the end.

begin;

do $test$
declare
  first_claim record;
  duplicate_claim record;
  retry_claim record;
  terminal_claim record;
  stale_claim record;
  finished boolean;
  old_lease uuid := gen_random_uuid();
begin
  select * into first_claim
  from public.quickpay_claim_stripe_webhook_event(
    'evt_quickpay_test_retry_path', 'checkout.session.completed', null, false, 120
  );
  if first_claim.claimed is distinct from true or first_claim.lease_token is null then
    raise exception 'Initial event claim failed';
  end if;

  select * into duplicate_claim
  from public.quickpay_claim_stripe_webhook_event(
    'evt_quickpay_test_retry_path', 'checkout.session.completed', null, false, 120
  );
  if duplicate_claim.claimed is distinct from false
     or duplicate_claim.terminal is distinct from false
     or duplicate_claim.lease_token is not null then
    raise exception 'An active duplicate delivery was not blocked';
  end if;

  select public.quickpay_finish_stripe_webhook_event(
    'evt_quickpay_test_retry_path', gen_random_uuid(), 'processed', null
  ) into finished;
  if finished is distinct from false then
    raise exception 'A caller without the lease was allowed to finish the event';
  end if;

  select public.quickpay_finish_stripe_webhook_event(
    'evt_quickpay_test_retry_path', first_claim.lease_token, 'failed', 'test failure'
  ) into finished;
  if finished is distinct from true then
    raise exception 'The event owner could not mark its delivery as failed';
  end if;

  select * into retry_claim
  from public.quickpay_claim_stripe_webhook_event(
    'evt_quickpay_test_retry_path', 'checkout.session.completed', null, false, 120
  );
  if retry_claim.claimed is distinct from true
     or retry_claim.attempt_count <> 2
     or retry_claim.lease_token = first_claim.lease_token then
    raise exception 'A failed event could not be safely reclaimed';
  end if;

  select public.quickpay_finish_stripe_webhook_event(
    'evt_quickpay_test_retry_path', retry_claim.lease_token, 'processed', null
  ) into finished;
  if finished is distinct from true then
    raise exception 'The retry owner could not mark the event processed';
  end if;

  select * into terminal_claim
  from public.quickpay_claim_stripe_webhook_event(
    'evt_quickpay_test_retry_path', 'checkout.session.completed', null, false, 120
  );
  if terminal_claim.claimed is distinct from false
     or terminal_claim.terminal is distinct from true then
    raise exception 'A completed event was not treated as terminal';
  end if;

  insert into public.quickpay_stripe_webhook_events (
    stripe_event_id, event_type, livemode, processing_status, attempt_count,
    received_at, last_attempt_at, lease_token, lease_expires_at
  ) values (
    'evt_quickpay_test_expired_lease', 'charge.refunded', false, 'processing', 7,
    clock_timestamp(), clock_timestamp(), old_lease, clock_timestamp() - interval '1 minute'
  );

  select * into stale_claim
  from public.quickpay_claim_stripe_webhook_event(
    'evt_quickpay_test_expired_lease', 'charge.refunded', null, false, 120
  );
  if stale_claim.claimed is distinct from true
     or stale_claim.attempt_count <> 8
     or stale_claim.lease_token = old_lease then
    raise exception 'An expired processing lease was not recovered';
  end if;

  select public.quickpay_finish_stripe_webhook_event(
    'evt_quickpay_test_expired_lease', old_lease, 'processed', null
  ) into finished;
  if finished is distinct from false then
    raise exception 'A worker with an expired lease could still finish the event';
  end if;

  select public.quickpay_finish_stripe_webhook_event(
    'evt_quickpay_test_expired_lease', stale_claim.lease_token, 'ignored', 'test-only connected event'
  ) into finished;
  if finished is distinct from true then
    raise exception 'The recovered lease owner could not finish the event';
  end if;
end
$test$;

rollback;
