-- TekVotes Phase 26: Super Admin Full Event Deletion (Approved or Awaiting Approval)
-- Allows Super Admins to permanently delete any event (draft, pending_approval, rejected, revoked, or approved)
-- while safely cleaning up dependent rows across public & fin schemas and writing a permanent audit_logs entry.

create or replace function private.forbid_mutation()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('tekvotes.super_admin_event_purge', true), '') = 'on' then
    return old;
  end if;
  raise exception 'IMMUTABLE_TABLE: % on % is not allowed', tg_op, tg_table_name
    using errcode = 'P0001';
end $$;

create or replace function private.assert_score_editable()
returns trigger
language plpgsql
as $$
declare
  v_status public.submission_status;
begin
  if tg_op = 'DELETE' and coalesce(current_setting('tekvotes.super_admin_event_purge', true), '') = 'on' then
    return old;
  end if;
  select status into v_status from public.judging_submissions where id = old.submission_id;
  if v_status in ('submitted', 'superseded') then
    raise exception 'SCORES_LOCKED: Submitted scores cannot be directly edited. Request a formal correction version' using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;

create or replace function public.app_super_admin_delete_event(
  p_actor uuid,
  p_event_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, fin, pg_temp
as $$
declare
  v_event record;
  v_journal_ids uuid[];
begin
  if not private.user_is_platform(p_actor, 'super_admin') then
    raise exception 'FORBIDDEN: Super Admin authority required to delete events'
      using errcode = '42501';
  end if;

  select id, organization_id, name, public_code, slug, approval_status, voting_status
  into v_event
  from public.events
  where id = p_event_id
  for update;

  if not found then
    raise exception 'EVENT_NOT_FOUND: Event does not exist'
      using errcode = 'P0002';
  end if;

  perform set_config('tekvotes.super_admin_event_purge', 'on', true);

  select coalesce(array_agg(distinct jid), '{}'::uuid[])
  into v_journal_ids
  from (
    select journal_id as jid
    from fin.ledger_entries
    where event_id = p_event_id and journal_id is not null
    union
    select journal_id as jid
    from public.ticket_orders
    where event_id = p_event_id and journal_id is not null
    union
    select journal_id as jid
    from fin.commission_entries
    where order_id in (select id from public.voting_orders where event_id = p_event_id)
      and journal_id is not null
    union
    select journal_id as jid
    from fin.refunds
    where event_id = p_event_id and journal_id is not null
  ) j;

  delete from public.judging_scores
  where submission_id in (
    select id
    from public.judging_submissions
    where category_entry_id in (
      select id from public.category_entries where event_id = p_event_id
    )
  );

  delete from public.issued_tickets where event_id = p_event_id;
  delete from public.ticket_orders where event_id = p_event_id;

  delete from fin.refunds
  where event_id = p_event_id
     or order_id in (select id from public.voting_orders where event_id = p_event_id)
     or journal_id = any(v_journal_ids);

  delete from fin.commission_entries
  where order_id in (select id from public.voting_orders where event_id = p_event_id)
     or journal_id = any(v_journal_ids);

  delete from public.vote_ledger
  where event_id = p_event_id
     or order_id in (select id from public.voting_orders where event_id = p_event_id);

  delete from fin.payment_transactions
  where order_id in (select id from public.voting_orders where event_id = p_event_id);

  delete from fin.payment_attempts
  where order_id in (select id from public.voting_orders where event_id = p_event_id);

  delete from public.voting_orders where event_id = p_event_id;

  delete from fin.settlement_request_items where event_id = p_event_id;

  update fin.settlements
  set journal_id = null
  where journal_id = any(v_journal_ids);

  delete from fin.ledger_entries
  where event_id = p_event_id
     or journal_id = any(v_journal_ids);

  update fin.ledger_journals
  set reverses_journal_id = null
  where reverses_journal_id = any(v_journal_ids);

  delete from fin.ledger_journals
  where id = any(v_journal_ids);

  delete from public.events
  where id = p_event_id;

  perform set_config('tekvotes.super_admin_event_purge', 'off', true);

  perform private.write_audit(
    p_actor,
    'event.deleted_by_super_admin',
    'event',
    v_event.id::text,
    v_event.organization_id,
    v_event.id,
    jsonb_build_object(
      'name', v_event.name,
      'public_code', v_event.public_code,
      'slug', v_event.slug,
      'approval_status', v_event.approval_status,
      'voting_status', v_event.voting_status
    ),
    null,
    coalesce(nullif(btrim(p_reason), ''), 'Deleted by Super Admin')
  );

  return jsonb_build_object(
    'deleted', true,
    'eventId', v_event.id,
    'name', v_event.name,
    'publicCode', v_event.public_code
  );
end $$;

grant execute on function public.app_super_admin_delete_event(uuid, uuid, text) to service_role, authenticated;
