-- Super Admin RPC: returns per-payment commission percentages, Paystack fees, and net revenue records
create or replace function public.app_list_payment_commission_records(
  p_limit integer default 200
)
returns table (
  id uuid,
  kind text,
  reference text,
  event_id uuid,
  event_name text,
  organization_id uuid,
  organization_name text,
  channel text,
  currency char(3),
  gross_charged_minor bigint,
  base_amount_minor bigint,
  surcharge_minor bigint,
  commission_bps integer,
  commission_minor bigint,
  provider_fee_minor bigint,
  net_platform_minor bigint,
  organizer_net_minor bigint,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, fin, pg_temp
as $$
begin
  return query
  with combined as (
    select
      ce.id,
      'vote'::text as kind,
      vo.reference::text as reference,
      vo.event_id,
      e.name::text as event_name,
      vo.organization_id,
      o.name::text as organization_name,
      coalesce(pt.channel, 'mobile_money')::text as channel,
      vo.snapshot_currency as currency,
      ce.gross_charged_minor,
      ce.base_vote_minor as base_amount_minor,
      ce.voter_surcharge_minor as surcharge_minor,
      ce.rate_bps as commission_bps,
      ce.commission_minor,
      ce.provider_fee_minor,
      (ce.commission_minor - ce.provider_fee_minor)::bigint as net_platform_minor,
      ce.organizer_net_minor,
      ce.created_at
    from fin.commission_entries ce
    join public.voting_orders vo on vo.id = ce.order_id
    left join fin.payment_transactions pt on pt.id = ce.payment_txn_id
    left join public.events e on e.id = vo.event_id
    left join public.organizations o on o.id = vo.organization_id

    union all

    select
      t.id,
      'ticket'::text as kind,
      t.reference::text as reference,
      t.event_id,
      e.name::text as event_name,
      t.organization_id,
      o.name::text as organization_name,
      coalesce(t.channel, 'mobile_money')::text as channel,
      t.currency,
      t.total_amount_minor as gross_charged_minor,
      t.base_amount_minor,
      t.surcharge_minor,
      coalesce(t.commission_bps, 1000) as commission_bps,
      ((t.base_amount_minor * coalesce(t.commission_bps, 1000) + 5000) / 10000)::bigint as commission_minor,
      ((t.total_amount_minor * 195 + 5000) / 10000)::bigint as provider_fee_minor,
      (((t.base_amount_minor * coalesce(t.commission_bps, 1000) + 5000) / 10000) - ((t.total_amount_minor * 195 + 5000) / 10000))::bigint as net_platform_minor,
      (t.base_amount_minor - ((t.base_amount_minor * coalesce(t.commission_bps, 1000) + 5000) / 10000))::bigint as organizer_net_minor,
      coalesce(t.paid_at, t.created_at) as created_at
    from public.ticket_orders t
    left join public.events e on e.id = t.event_id
    left join public.organizations o on o.id = t.organization_id
    where t.status = 'paid'
  )
  select *
  from combined
  order by combined.created_at desc
  limit greatest(1, least(coalesce(p_limit, 200), 1000));
end $$;

revoke all on function public.app_list_payment_commission_records(integer) from public, anon, authenticated;
grant execute on function public.app_list_payment_commission_records(integer) to service_role;
