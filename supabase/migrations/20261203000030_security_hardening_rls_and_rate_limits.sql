-- TekVotes Security Hardening Migration:
-- 1. Enable RLS & lock down all fin.* financial tables
-- 2. Add persistent DB-backed rate limiting table & atomic RPC
-- 3. Support encrypted settlement account references & scrypt-hashed Gate PINs

-- ---------------------------------------------------------------- 1. RLS on fin.*
alter table if exists fin.payment_attempts enable row level security;
alter table if exists fin.payment_transactions enable row level security;
alter table if exists fin.payment_webhooks enable row level security;
alter table if exists fin.financial_accounts enable row level security;
alter table if exists fin.ledger_journals enable row level security;
alter table if exists fin.ledger_entries enable row level security;
alter table if exists fin.commission_rules enable row level security;
alter table if exists fin.commission_entries enable row level security;
alter table if exists fin.settlement_destinations enable row level security;
alter table if exists fin.settlement_requests enable row level security;
alter table if exists fin.settlement_request_items enable row level security;
alter table if exists fin.settlement_approvals enable row level security;
alter table if exists fin.settlements enable row level security;
alter table if exists fin.refunds enable row level security;

do $$
begin
  if to_regclass('public._tekvotes_migrations') is not null then
    execute 'alter table public._tekvotes_migrations enable row level security';
    execute 'revoke all on table public._tekvotes_migrations from public, anon, authenticated';
  end if;
end $$;

revoke all on schema fin from public, anon, authenticated;
revoke all on all tables in schema fin from public, anon, authenticated;
revoke all on all sequences in schema fin from public, anon, authenticated;

-- ---------------------------------------------------------------- 2. Persistent Rate Limits
create table if not exists private.security_rate_limits (
  bucket       text primary key,
  window_start timestamptz not null,
  hits         integer not null default 1 check (hits >= 1)
);

alter table private.security_rate_limits enable row level security;
revoke all on table private.security_rate_limits from public, anon, authenticated;
grant all on table private.security_rate_limits to service_role;

create or replace function public.app_check_rate_limit(
  p_bucket text,
  p_max_hits integer,
  p_window_seconds integer
) returns jsonb
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_window interval := make_interval(secs => greatest(1, p_window_seconds));
  v_row private.security_rate_limits%rowtype;
  v_allowed boolean;
  v_retry integer;
begin
  if p_bucket is null or length(btrim(p_bucket)) = 0 then
    raise exception 'INVALID_RATE_LIMIT_BUCKET' using errcode = 'P0001';
  end if;

  if random() < 0.01 then
    delete from private.security_rate_limits
    where window_start < v_now - interval '24 hours';
  end if;

  insert into private.security_rate_limits as rl (bucket, window_start, hits)
  values (p_bucket, v_now, 1)
  on conflict (bucket) do update
  set
    window_start = case
      when rl.window_start + v_window <= v_now then v_now
      else rl.window_start
    end,
    hits = case
      when rl.window_start + v_window <= v_now then 1
      else rl.hits + 1
    end
  returning * into v_row;

  v_allowed := v_row.hits <= greatest(1, p_max_hits);
  v_retry := greatest(
    1,
    ceil(extract(epoch from ((v_row.window_start + v_window) - v_now)))::integer
  );

  return jsonb_build_object(
    'allowed', v_allowed,
    'hits', v_row.hits,
    'remaining', greatest(0, p_max_hits - v_row.hits),
    'retry_after_seconds', case when v_allowed then 0 else v_retry end
  );
end $$;

revoke all on function public.app_check_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.app_check_rate_limit(text, integer, integer)
  to service_role;

-- ---------------------------------------------------------------- 3. Encrypted Payout Destinations
alter table fin.settlement_destinations
  add column if not exists encrypted_account_ref text;

drop function if exists public.app_request_settlement(uuid, uuid, bigint, text, text, text, text);

create or replace function public.app_request_settlement(
  p_org_id uuid,
  p_actor uuid,
  p_amount_minor bigint,
  p_dest_type text,
  p_provider text,
  p_account_number text,
  p_account_name text,
  p_encrypted_account text default null
) returns uuid
language plpgsql
security definer
set search_path = public, fin, pg_temp
as $$
declare
  v_currency char(3);
  v_avail bigint;
  v_reserved bigint;
  v_remaining bigint;
  v_dest_id uuid;
  v_req_id uuid;
  v_masked text;
  v_clean_acct text;
begin
  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = 'P0001';
  end if;

  if p_dest_type not in ('mobile_money', 'bank') then
    raise exception 'INVALID_DESTINATION_TYPE' using errcode = 'P0001';
  end if;

  select default_currency into v_currency from public.organizations where id = p_org_id;
  if not found then
    raise exception 'ORG_NOT_FOUND' using errcode = 'P0002';
  end if;

  perform 1 from public.organizations where id = p_org_id for update;

  select coalesce(available_to_settle_minor, 0) into v_avail
  from public.v_org_funds where organization_id = p_org_id;

  select coalesce(sum(amount_minor), 0) into v_reserved
  from fin.settlement_requests
  where organization_id = p_org_id
    and status in (
      'requested',
      'under_finance_review',
      'finance_approved',
      'super_admin_approved',
      'payout_initiated',
      'payout_processing'
    );

  v_remaining := coalesce(v_avail, 0) - coalesce(v_reserved, 0);
  if p_amount_minor > v_remaining then
    raise exception 'INSUFFICIENT_AVAILABLE_BALANCE: Available % minor, requested % minor', v_remaining, p_amount_minor
      using errcode = 'P0001';
  end if;

  v_clean_acct := regexp_replace(coalesce(p_account_number, ''), '\s+', '', 'g');
  if char_length(v_clean_acct) < 6 then
    raise exception 'INVALID_ACCOUNT_NUMBER' using errcode = 'P0001';
  end if;

  v_masked := p_provider || ' · ••••' || right(v_clean_acct, 4);

  insert into fin.settlement_destinations (
    organization_id,
    type,
    provider_recipient_code,
    encrypted_account_ref,
    masked_account,
    account_name
  ) values (
    p_org_id,
    p_dest_type,
    case when p_encrypted_account is not null then v_masked else p_provider || ':' || v_clean_acct end,
    p_encrypted_account,
    v_masked,
    trim(p_account_name)
  ) returning id into v_dest_id;

  insert into fin.settlement_requests (
    organization_id, requested_by, amount_minor, currency, destination_id, status
  ) values (
    p_org_id, p_actor, p_amount_minor, v_currency, v_dest_id, 'requested'
  ) returning id into v_req_id;

  perform private.write_audit(
    p_actor,
    'settlement.request',
    'settlement_requests',
    v_req_id::text,
    p_org_id,
    null,
    null,
    jsonb_build_object('amount_minor', p_amount_minor, 'destination', v_masked)
  );

  return v_req_id;
end $$;

revoke all on function public.app_request_settlement(uuid, uuid, bigint, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.app_request_settlement(uuid, uuid, bigint, text, text, text, text, text)
  to service_role;

-- ---------------------------------------------------------------- 4. Hashed & Encrypted Gate PINs
alter table public.event_gate_scanners
  drop constraint if exists event_gate_scanners_pin_code_check;

alter table public.event_gate_scanners
  drop constraint if exists event_gate_scanners_event_pin_uniq;

alter table public.event_gate_scanners
  alter column pin_code drop not null;

alter table public.event_gate_scanners
  add column if not exists pin_hash text,
  add column if not exists pin_encrypted text;
