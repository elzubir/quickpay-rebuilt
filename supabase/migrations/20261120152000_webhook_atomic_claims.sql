-- Atomic webhook claiming: a delivery can only be processed by one worker at a time.
-- Stale processing leases can be reclaimed after a process crash or timeout.

alter table public.quickpay_stripe_webhook_events
  add column if not exists lease_token uuid,
  add column if not exists lease_expires_at timestamptz,
  add column if not exists last_attempt_at timestamptz;

create index if not exists quickpay_stripe_webhook_events_lease_idx
  on public.quickpay_stripe_webhook_events(lease_expires_at)
  where processing_status = 'processing';

create or replace function public.quickpay_claim_stripe_webhook_event(
  p_stripe_event_id text,
  p_event_type text,
  p_connected_account_id text,
  p_livemode boolean,
  p_lease_seconds integer default 120
)
returns table (
  claimed boolean,
  terminal boolean,
  lease_token uuid,
  processing_status text,
  attempt_count integer
)
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_token uuid := gen_random_uuid();
  v_event public.quickpay_stripe_webhook_events%rowtype;
begin
  if nullif(btrim(p_stripe_event_id), '') is null
     or length(p_stripe_event_id) > 255
     or nullif(btrim(p_event_type), '') is null
     or length(p_event_type) > 160 then
    raise exception 'Invalid Stripe event identity';
  end if;

  if p_lease_seconds is null or p_lease_seconds < 30 or p_lease_seconds > 600 then
    raise exception 'Webhook lease must be between 30 and 600 seconds';
  end if;

  insert into public.quickpay_stripe_webhook_events as existing (
    stripe_event_id,
    event_type,
    connected_account_id,
    livemode,
    processing_status,
    attempt_count,
    received_at,
    last_attempt_at,
    lease_token,
    lease_expires_at
  )
  values (
    p_stripe_event_id,
    p_event_type,
    p_connected_account_id,
    p_livemode,
    'processing',
    1,
    clock_timestamp(),
    clock_timestamp(),
    v_token,
    clock_timestamp() + make_interval(secs => p_lease_seconds)
  )
  on conflict (stripe_event_id) do update
    set processing_status = 'processing',
        attempt_count = existing.attempt_count + 1,
        last_attempt_at = clock_timestamp(),
        processed_at = null,
        last_error = null,
        lease_token = excluded.lease_token,
        lease_expires_at = excluded.lease_expires_at
    where existing.processing_status = 'failed'
       or (
         existing.processing_status = 'processing'
         and (existing.lease_expires_at is null or existing.lease_expires_at <= clock_timestamp())
       )
  returning existing.* into v_event;

  if found then
    return query
      select true, false, v_event.lease_token, v_event.processing_status, v_event.attempt_count;
    return;
  end if;

  select * into v_event
  from public.quickpay_stripe_webhook_events
  where stripe_event_id = p_stripe_event_id;

  if not found then
    raise exception 'Webhook event could not be claimed or read';
  end if;

  return query
    select false,
           v_event.processing_status in ('processed', 'ignored'),
           null::uuid,
           v_event.processing_status,
           v_event.attempt_count;
end;
$function$;

create or replace function public.quickpay_finish_stripe_webhook_event(
  p_stripe_event_id text,
  p_lease_token uuid,
  p_status text,
  p_error text default null
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_updated integer;
begin
  if p_status is null or p_status not in ('processed', 'failed', 'ignored') then
    raise exception 'Invalid webhook completion status';
  end if;

  if p_stripe_event_id is null or p_lease_token is null then
    return false;
  end if;

  update public.quickpay_stripe_webhook_events
  set processing_status = p_status,
      processed_at = case when p_status in ('processed', 'ignored') then clock_timestamp() else null end,
      last_error = case when p_status = 'failed' then left(p_error, 500)
                        when p_status = 'ignored' then left(p_error, 500)
                        else null end,
      lease_token = null,
      lease_expires_at = null
  where stripe_event_id = p_stripe_event_id
    and processing_status = 'processing'
    and lease_token = p_lease_token;

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$function$;

revoke all on function public.quickpay_claim_stripe_webhook_event(text, text, text, boolean, integer)
  from public, anon, authenticated;
revoke all on function public.quickpay_finish_stripe_webhook_event(text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.quickpay_claim_stripe_webhook_event(text, text, text, boolean, integer)
  to service_role;
grant execute on function public.quickpay_finish_stripe_webhook_event(text, uuid, text, text)
  to service_role;

comment on function public.quickpay_claim_stripe_webhook_event(text, text, text, boolean, integer)
  is 'Atomically claims a Stripe webhook event using an expiring lease; service_role only.';
comment on function public.quickpay_finish_stripe_webhook_event(text, uuid, text, text)
  is 'Completes or fails a webhook event only when the caller still owns its processing lease; service_role only.';
