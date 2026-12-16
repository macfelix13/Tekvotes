-- TekVotes Platform Scaling Migration:
-- 1. 13 B-tree / composite indexes covering all hot checkout, My Passes history, timeout expiry, and portal queries
-- 2. Exact SQL revenue & commission rollup RPC (app_get_event_revenue_rollups) replacing truncated LIMIT 1000 JS aggregation

-- ---------------------------------------------------------------- 1. Guest Voter & My Passes History Lookup Indexes
create index if not exists voters_phone_lookup_idx
  on public.voters (phone_e164)
  where phone_e164 is not null;

create index if not exists voters_email_lookup_idx
  on public.voters (email)
  where email is not null;

create index if not exists ticket_orders_buyer_phone_idx
  on public.ticket_orders (buyer_phone_e164, created_at desc);

create index if not exists ticket_orders_buyer_email_idx
  on public.ticket_orders (buyer_email, created_at desc)
  where buyer_email is not null;

-- ---------------------------------------------------------------- 2. Order, Pass, Contestant & Audit Composite Indexes
create index if not exists voting_orders_org_created_idx
  on public.voting_orders (organization_id, created_at desc);

create index if not exists voting_orders_status_created_idx
  on public.voting_orders (status, created_at desc);

create index if not exists voting_orders_created_idx
  on public.voting_orders (created_at desc);

create index if not exists ticket_orders_org_created_idx
  on public.ticket_orders (organization_id, created_at desc);

create index if not exists ticket_orders_status_created_idx
  on public.ticket_orders (status, created_at desc);

create index if not exists issued_tickets_org_created_idx
  on public.issued_tickets (organization_id, created_at desc);

create index if not exists category_entries_event_order_idx
  on public.category_entries (event_id, display_order);

create index if not exists category_entries_org_idx
  on public.category_entries (organization_id);

create index if not exists audit_logs_at_idx
  on public.audit_logs (at desc);

-- ---------------------------------------------------------------- 3. Exact SQL Event Revenue & Commission Rollups
create or replace function public.app_get_event_revenue_rollups(
  p_org_id uuid default null
)
returns table (
  event_id uuid,
  organization_id uuid,
  credited_votes bigint,
  gross_vote_minor bigint,
  base_vote_minor bigint,
  vote_commission_minor bigint,
  paid_tickets_qty bigint,
  gross_ticket_minor bigint,
  ticket_commission_minor bigint
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with vote_agg as (
    select
      vo.event_id,
      vo.organization_id,
      coalesce(sum(vo.snapshot_votes), 0)::bigint as credited_votes,
      coalesce(sum(vo.snapshot_amount_minor), 0)::bigint as gross_vote_minor,
      coalesce(sum(vo.snapshot_base_amount_minor), 0)::bigint as base_vote_minor,
      coalesce(
        sum(((vo.snapshot_base_amount_minor * coalesce(vo.commission_bps, 1000)) + 5000) / 10000),
        0
      )::bigint as vote_commission_minor
    from public.voting_orders vo
    where vo.status = 'credited'
      and (p_org_id is null or vo.organization_id = p_org_id)
    group by vo.event_id, vo.organization_id
  ),
  ticket_agg as (
    select
      to2.event_id,
      to2.organization_id,
      coalesce(sum(to2.quantity), 0)::bigint as paid_tickets_qty,
      coalesce(sum(to2.total_amount_minor), 0)::bigint as gross_ticket_minor,
      coalesce(
        sum(((to2.base_amount_minor * coalesce(to2.commission_bps, 1000)) + 5000) / 10000),
        0
      )::bigint as ticket_commission_minor
    from public.ticket_orders to2
    where to2.status = 'paid'
      and (p_org_id is null or to2.organization_id = p_org_id)
    group by to2.event_id, to2.organization_id
  )
  select
    e.id as event_id,
    e.organization_id,
    coalesce(va.credited_votes, 0)::bigint as credited_votes,
    coalesce(va.gross_vote_minor, 0)::bigint as gross_vote_minor,
    coalesce(va.base_vote_minor, 0)::bigint as base_vote_minor,
    coalesce(va.vote_commission_minor, 0)::bigint as vote_commission_minor,
    coalesce(ta.paid_tickets_qty, 0)::bigint as paid_tickets_qty,
    coalesce(ta.gross_ticket_minor, 0)::bigint as gross_ticket_minor,
    coalesce(ta.ticket_commission_minor, 0)::bigint as ticket_commission_minor
  from public.events e
  left join vote_agg va on va.event_id = e.id
  left join ticket_agg ta on ta.event_id = e.id
  where (p_org_id is null or e.organization_id = p_org_id)
    and (va.event_id is not null or ta.event_id is not null);
$$;

revoke all on function public.app_get_event_revenue_rollups(uuid) from public, anon, authenticated;
grant execute on function public.app_get_event_revenue_rollups(uuid) to service_role;
