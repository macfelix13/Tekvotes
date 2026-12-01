-- TekVotes Phase 28: Super Admin Refund Recording RPC for paid_uncredited Late Orders
-- Atomically marks voting_orders as refunded, inserts a fin.refunds record when payment_txn exists,
-- and appends an immutable entry to public.audit_logs.

create or replace function public.app_record_uncredited_refund(
  p_actor uuid,
  p_order_id uuid,
  p_provider_refund_id text,
  p_reason text default 'Post-close uncredited late payment refund (ND-01)'
)
returns jsonb
language plpgsql
security definer
set search_path = public, fin, pg_temp
as $$
declare
  v_order public.voting_orders%rowtype;
  v_txn_id uuid;
  v_refund_id uuid;
  v_reason text;
begin
  if not private.user_is_platform(p_actor, 'super_admin') then
    raise exception 'FORBIDDEN: Super Admin authority required'
      using errcode = '42501';
  end if;

  select * into v_order
  from public.voting_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_order.status <> 'paid_uncredited' then
    raise exception 'ORDER_NOT_REFUNDABLE: Order status is %', v_order.status
      using errcode = 'P0001';
  end if;

  v_reason := coalesce(nullif(btrim(p_reason), ''), 'Post-close uncredited late payment refund (ND-01)');

  select id into v_txn_id
  from fin.payment_transactions
  where order_id = p_order_id
  order by created_at desc
  limit 1;

  if v_txn_id is not null then
    insert into fin.refunds (
      order_id,
      payment_txn_id,
      organization_id,
      event_id,
      amount_minor,
      reason,
      status,
      approved_by,
      approved_at,
      provider_refund_id
    ) values (
      v_order.id,
      v_txn_id,
      v_order.organization_id,
      v_order.event_id,
      v_order.snapshot_amount_minor,
      v_reason,
      'completed',
      p_actor,
      now(),
      nullif(btrim(p_provider_refund_id), '')
    )
    returning id into v_refund_id;
  end if;

  update public.voting_orders
  set status = 'refunded', updated_at = now()
  where id = v_order.id;

  perform private.write_audit(
    p_actor,
    'refund.executed_paystack',
    'voting_order',
    v_order.id::text,
    v_order.organization_id,
    v_order.event_id,
    jsonb_build_object('status', v_order.status, 'reference', v_order.reference),
    jsonb_build_object(
      'status', 'refunded',
      'amount_minor', v_order.snapshot_amount_minor,
      'currency', v_order.snapshot_currency,
      'provider_refund_id', p_provider_refund_id,
      'refund_id', v_refund_id
    ),
    v_reason
  );

  return jsonb_build_object(
    'refunded', true,
    'orderId', v_order.id,
    'reference', v_order.reference,
    'refundId', v_refund_id,
    'providerRefundId', p_provider_refund_id
  );
end $$;

revoke all on function public.app_record_uncredited_refund(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.app_record_uncredited_refund(uuid, uuid, text, text) to service_role;
