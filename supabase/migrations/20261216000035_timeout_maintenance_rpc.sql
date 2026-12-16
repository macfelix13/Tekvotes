-- TekVotes Timeout & Stale Order Maintenance RPC:
-- 1. Allow 'expired' status on public.ticket_orders
-- 2. Daily maintenance RPC to expire unpaid orders older than 24h and purge expired idempotency/rate-limit rows

do $$
declare
  v_con text;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.ticket_orders'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%payment_initiated%'
  loop
    execute format('alter table public.ticket_orders drop constraint %I', v_con);
  end loop;

  alter table public.ticket_orders
    add constraint ticket_orders_status_check
    check (status in ('pending', 'payment_initiated', 'paid', 'failed', 'cancelled', 'refunded', 'expired'));
end $$;

create or replace function public.app_cleanup_expired_timeouts(
  p_stale_hours integer default 24
) returns jsonb
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
declare
  v_cutoff timestamptz := clock_timestamp() - make_interval(hours => greatest(1, p_stale_hours));
  v_expired_votes integer := 0;
  v_expired_tickets integer := 0;
  v_purged_idem integer := 0;
  v_purged_rates integer := 0;
begin
  update public.voting_orders
  set status = 'expired'
  where status in ('pending', 'payment_initiated')
    and created_at < v_cutoff;
  get diagnostics v_expired_votes = row_count;

  update public.ticket_orders
  set status = 'expired'
  where status in ('pending', 'payment_initiated')
    and created_at < v_cutoff;
  get diagnostics v_expired_tickets = row_count;

  delete from private.api_idempotency_keys
  where expires_at <= clock_timestamp();
  get diagnostics v_purged_idem = row_count;

  delete from private.security_rate_limits
  where window_start < clock_timestamp() - interval '2 days';
  get diagnostics v_purged_rates = row_count;

  return jsonb_build_object(
    'expired_voting_orders', v_expired_votes,
    'expired_ticket_orders', v_expired_tickets,
    'purged_idempotency_keys', v_purged_idem,
    'purged_rate_limits', v_purged_rates
  );
end;
$$;

revoke all on function public.app_cleanup_expired_timeouts(integer) from public, anon, authenticated;
grant execute on function public.app_cleanup_expired_timeouts(integer) to service_role;
