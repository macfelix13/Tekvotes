-- 000042: TrustShield (Ledger & Vote Integrity) & ThreatShield (Bot/Fraud/Blocklist Telemetry)
-- Super Admin only (service_role access only; zero anon/authenticated exposure)

create table if not exists public.security_threat_events (
  id                uuid primary key default gen_random_uuid(),
  event_kind        text not null,
  severity          text not null check (severity in ('low', 'medium', 'high', 'critical')),
  status            text not null default 'open' check (status in ('open', 'auto_blocked', 'blocked', 'cleared')),
  ip_address        text,
  target_type       text check (target_type is null or target_type in ('ip', 'phone', 'email')),
  target_value      text,
  route             text not null,
  details           jsonb not null default '{}'::jsonb,
  resolved_by       uuid references public.profiles (id) on delete set null,
  resolved_at       timestamptz,
  created_at        timestamptz not null default now()
);

create index if not exists idx_security_threat_events_created
  on public.security_threat_events (created_at desc);

create index if not exists idx_security_threat_events_status_sev
  on public.security_threat_events (status, severity, created_at desc);

create table if not exists public.security_blocklist (
  id            uuid primary key default gen_random_uuid(),
  target_type   text not null check (target_type in ('ip', 'phone', 'email')),
  target_value  text not null,
  reason        text not null,
  source        text not null default 'super_admin' check (source in ('auto', 'super_admin')),
  expires_at    timestamptz,
  active        boolean not null default true,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists idx_security_blocklist_active_unique
  on public.security_blocklist (target_type, target_value)
  where active = true;

create index if not exists idx_security_blocklist_lookup
  on public.security_blocklist (target_type, target_value, active, expires_at);

alter table public.security_threat_events enable row level security;
alter table public.security_blocklist enable row level security;

revoke all on public.security_threat_events from public, anon, authenticated;
revoke all on public.security_blocklist from public, anon, authenticated;
grant all on public.security_threat_events to service_role;
grant all on public.security_blocklist to service_role;

-- ---------------------------------------------------------------- 1. Fast Blocklist Lookup RPC
create or replace function public.app_is_target_blocked(
  p_ip text default null,
  p_phone text default null,
  p_email text default null
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_hit record;
begin
  select id, target_type, target_value, reason, source, expires_at
  into v_hit
  from public.security_blocklist
  where active = true
    and (expires_at is null or expires_at > now())
    and (
      (p_ip is not null and p_ip <> '' and p_ip <> 'unknown' and target_type = 'ip' and target_value = p_ip)
      or (p_phone is not null and p_phone <> '' and target_type = 'phone' and target_value = p_phone)
      or (p_email is not null and p_email <> '' and target_type = 'email' and target_value = lower(p_email))
    )
  order by created_at desc
  limit 1;

  if found then
    return jsonb_build_object(
      'blocked', true,
      'targetType', v_hit.target_type,
      'targetValue', v_hit.target_value,
      'reason', v_hit.reason,
      'source', v_hit.source,
      'expiresAt', v_hit.expires_at
    );
  end if;

  return jsonb_build_object('blocked', false);
end $$;

revoke all on function public.app_is_target_blocked(text, text, text) from public, anon, authenticated;
grant execute on function public.app_is_target_blocked(text, text, text) to service_role;

-- ---------------------------------------------------------------- 2. TrustShield Full Integrity Verification RPC
create or replace function public.app_verify_trustshield_integrity()
returns jsonb language plpgsql security definer set search_path = public, fin, pg_temp as $$
declare
  v_tally_mismatches bigint := 0;
  v_unbalanced_journals bigint := 0;
  v_missing_vote_ledger bigint := 0;
  v_ticket_pass_mismatches bigint := 0;
  v_negative_anomalies bigint := 0;
  v_total_ledger_votes bigint := 0;
  v_total_journals bigint := 0;
  v_total_issued_passes bigint := 0;
  v_all_passed boolean;
begin
  -- Check 1: Every category_entry_tallies row matches SUM(vote_ledger.votes)
  with ledger_sums as (
    select
      category_entry_id,
      coalesce(sum(case when entry_type = 'credit' then votes else -votes end), 0)::bigint as net_votes
    from public.vote_ledger
    group by category_entry_id
  )
  select count(*) into v_tally_mismatches
  from (
    select coalesce(t.category_entry_id, l.category_entry_id) as ce_id
    from public.category_entry_tallies t
    full outer join ledger_sums l on l.category_entry_id = t.category_entry_id
    where coalesce(t.total_votes, 0) <> coalesce(l.net_votes, 0)
  ) diff;

  -- Check 2: Every double-entry financial journal balances (SUM(debit) = SUM(credit))
  select count(*) into v_unbalanced_journals
  from (
    select journal_id
    from fin.ledger_entries
    group by journal_id
    having coalesce(sum(case when direction = 'debit' then amount_minor else 0 end), 0)
        <> coalesce(sum(case when direction = 'credit' then amount_minor else 0 end), 0)
  ) j;

  -- Check 3: Every credited voting_order has a matching vote_ledger credit row
  select count(*) into v_missing_vote_ledger
  from public.voting_orders vo
  where vo.status = 'credited'
    and not exists (
      select 1 from public.vote_ledger vl
      where vl.order_id = vo.id and vl.entry_type = 'credit' and vl.votes = vo.snapshot_votes
    );

  -- Check 4: Every paid ticket_order has exact matching issued_tickets count
  select count(*) into v_ticket_pass_mismatches
  from public.ticket_orders tor
  where tor.status = 'paid'
    and (
      select count(*) from public.issued_tickets it where it.order_id = tor.id
    ) <> tor.quantity;

  -- Check 5: No negative tallies, negative sold_count, or un-journaled paid ticket orders (amount > 0)
  select (
    (select count(*) from public.category_entry_tallies where total_votes < 0) +
    (select count(*) from public.event_ticket_tiers where sold_count < 0) +
    (select count(*) from public.ticket_orders where status = 'paid' and total_amount_minor > 0 and journal_id is null)
  ) into v_negative_anomalies;

  select coalesce(sum(case when entry_type = 'credit' then votes else -votes end), 0)::bigint
    into v_total_ledger_votes
  from public.vote_ledger;

  select count(*)::bigint into v_total_journals from fin.ledger_journals;
  select count(*)::bigint into v_total_issued_passes from public.issued_tickets;

  v_all_passed := (
    v_tally_mismatches = 0
    and v_unbalanced_journals = 0
    and v_missing_vote_ledger = 0
    and v_ticket_pass_mismatches = 0
    and v_negative_anomalies = 0
  );

  return jsonb_build_object(
    'checkedAt', now(),
    'allPassed', v_all_passed,
    'metrics', jsonb_build_object(
      'totalLedgerVotes', v_total_ledger_votes,
      'totalFinancialJournals', v_total_journals,
      'totalIssuedPasses', v_total_issued_passes
    ),
    'checks', jsonb_build_array(
      jsonb_build_object(
        'id', 'vote_ledger_tally_parity',
        'label', 'Vote Ledger vs. Live Tally Parity',
        'passed', v_tally_mismatches = 0,
        'anomalies', v_tally_mismatches
      ),
      jsonb_build_object(
        'id', 'double_entry_journal_balance',
        'label', 'Double-Entry Financial Journal Balance (Debits = Credits)',
        'passed', v_unbalanced_journals = 0,
        'anomalies', v_unbalanced_journals
      ),
      jsonb_build_object(
        'id', 'credited_order_ledger_parity',
        'label', 'Credited Vote Orders vs. Immutable Ledger',
        'passed', v_missing_vote_ledger = 0,
        'anomalies', v_missing_vote_ledger
      ),
      jsonb_build_object(
        'id', 'ticket_pass_issuance_parity',
        'label', 'Paid Ticket Orders vs. Issued QR Passes',
        'passed', v_ticket_pass_mismatches = 0,
        'anomalies', v_ticket_pass_mismatches
      ),
      jsonb_build_object(
        'id', 'boundary_and_journal_safety',
        'label', 'Zero Negative Tallies / Un-Journaled Paid Orders',
        'passed', v_negative_anomalies = 0,
        'anomalies', v_negative_anomalies
      )
    )
  );
end $$;

revoke all on function public.app_verify_trustshield_integrity() from public, anon, authenticated;
grant execute on function public.app_verify_trustshield_integrity() to service_role;
