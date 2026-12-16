-- TekVotes API Idempotency Protection:
-- Atomic DB-backed idempotency keys for financial & mutation endpoints
-- (voting checkout, ticket checkout, settlements, refunds, nominations).

create table if not exists private.api_idempotency_keys (
  scope_key       text primary key,
  request_hash    text not null,
  status          text not null check (status in ('in_progress', 'completed')),
  response_status integer,
  response_body   jsonb,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null
);

create index if not exists idx_api_idempotency_keys_expires_at
  on private.api_idempotency_keys (expires_at);

alter table private.api_idempotency_keys enable row level security;
revoke all on table private.api_idempotency_keys from public, anon, authenticated;
grant all on table private.api_idempotency_keys to service_role;

create or replace function public.app_begin_idempotency(
  p_scope_key text,
  p_request_hash text,
  p_ttl_seconds integer default 86400
) returns jsonb
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_expires timestamptz := v_now + make_interval(secs => greatest(60, p_ttl_seconds));
  v_row private.api_idempotency_keys%rowtype;
  v_inserted integer := 0;
begin
  delete from private.api_idempotency_keys
  where scope_key = p_scope_key
    and expires_at <= v_now;

  insert into private.api_idempotency_keys (
    scope_key,
    request_hash,
    status,
    created_at,
    expires_at
  )
  values (
    p_scope_key,
    p_request_hash,
    'in_progress',
    v_now,
    v_expires
  )
  on conflict (scope_key) do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted > 0 then
    return jsonb_build_object('state', 'acquired');
  end if;

  select * into v_row
  from private.api_idempotency_keys
  where scope_key = p_scope_key;

  if not found then
    return jsonb_build_object('state', 'in_progress');
  end if;

  if v_row.request_hash <> p_request_hash then
    return jsonb_build_object('state', 'mismatch');
  end if;

  if v_row.status = 'completed' then
    return jsonb_build_object(
      'state', 'replay',
      'response_status', v_row.response_status,
      'response_body', v_row.response_body
    );
  end if;

  return jsonb_build_object('state', 'in_progress');
end;
$$;

create or replace function public.app_finish_idempotency(
  p_scope_key text,
  p_response_status integer,
  p_response_body jsonb
) returns void
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
begin
  update private.api_idempotency_keys
  set status = 'completed',
      response_status = p_response_status,
      response_body = p_response_body
  where scope_key = p_scope_key;
end;
$$;

create or replace function public.app_abort_idempotency(
  p_scope_key text
) returns void
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
begin
  delete from private.api_idempotency_keys
  where scope_key = p_scope_key
    and status = 'in_progress';
end;
$$;

revoke all on function public.app_begin_idempotency(text, text, integer) from public, anon, authenticated;
grant execute on function public.app_begin_idempotency(text, text, integer) to service_role;

revoke all on function public.app_finish_idempotency(text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.app_finish_idempotency(text, integer, jsonb) to service_role;

revoke all on function public.app_abort_idempotency(text) from public, anon, authenticated;
grant execute on function public.app_abort_idempotency(text) to service_role;
