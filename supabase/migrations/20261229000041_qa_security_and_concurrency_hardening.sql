-- 000041: Adversarial QA Security, Privilege & Peak-Hour Concurrency Hardening
-- 1. Lock down SECURITY DEFINER RPC privileges (prevent anon/authenticated direct invocation of service-only RPCs)
-- 2. Enforce auth.uid() match in app_super_admin_delete_event when called outside service_role
-- 3. Harden app_process_ticket_payment_success against concurrent flash-sale overselling, 100%-promo max_uses races, and high-fee ledger check crashes
-- 4. Add atomic gate scanner counter RPC (app_increment_gate_scanner_count)
-- 5. Tighten public RLS policies on event_ticket_tiers, event_gallery_media, and branding_settings so unpublished/revoked events never leak

-- ---------------------------------------------------------------- 0. Allow Email-Only Card Ticket Purchases (phone optional on Card checkout)
alter table public.ticket_orders
  alter column buyer_phone_e164 drop not null;

alter table public.ticket_orders
  drop constraint if exists ticket_orders_contact_required,
  add constraint ticket_orders_contact_required
    check (buyer_phone_e164 is not null or buyer_email is not null);

alter table public.issued_tickets
  alter column holder_phone_e164 drop not null;

-- ---------------------------------------------------------------- 1. Harden app_super_admin_delete_event & lock down privileges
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
  -- Defense-in-depth: if invoked with a JWT (non-service-role), caller must match p_actor
  if auth.uid() is not null and auth.uid() <> p_actor then
    raise exception 'FORBIDDEN: Actor mismatch'
      using errcode = '42501';
  end if;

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

-- ---------------------------------------------------------------- 2. Harden app_process_ticket_payment_success (atomic promo & capacity locks)
create or replace function public.app_process_ticket_payment_success(
  p_ticket_order_id uuid,
  p_provider_txn_id text,
  p_provider_fee_minor bigint,
  p_channel text default 'mobile_money',
  p_raw_verification jsonb default '{}'::jsonb
) returns boolean language plpgsql security definer set search_path = public, fin, pg_temp as $$
declare
  v_order public.ticket_orders%rowtype;
  v_tier public.event_ticket_tiers%rowtype;
  v_promo public.event_promo_codes%rowtype;
  v_journal_id uuid;
  v_rate_bps integer;
  v_commission bigint;
  v_org_net bigint;
  v_fee bigint;
  v_clearing_acc uuid;
  v_fees_acc uuid;
  v_org_pend_acc uuid;
  v_comm_acc uuid;
  v_recovery_acc uuid;
  v_idx integer;
  v_code text;
begin
  v_fee := greatest(0, coalesce(p_provider_fee_minor, 0));

  select * into v_order from public.ticket_orders where id = p_ticket_order_id for update;
  if not found then
    raise exception 'TICKET_ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_order.status = 'paid' then
    return true;
  end if;

  if v_order.status in ('cancelled', 'refunded') then
    return false;
  end if;

  -- Lock ticket tier row to serialize concurrent flash-sale capacity checks & increments
  select * into v_tier from public.event_ticket_tiers where id = v_order.tier_id for update;
  if not found then
    raise exception 'TICKET_TIER_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Lock promo row (if used) to serialize concurrent promo max_uses checks & increments
  if v_order.promo_code_id is not null then
    select * into v_promo from public.event_promo_codes where id = v_order.promo_code_id for update;
  end if;

  -- Enforce strict atomic caps before minting passes on 0-minor complimentary promo orders
  -- (and prevent overselling if capacity was exhausted concurrently before fulfillment)
  if v_order.total_amount_minor = 0 then
    if not v_tier.active or (v_tier.capacity is not null and v_tier.sold_count + v_order.quantity > v_tier.capacity) then
      raise exception 'SOLD_OUT: Ticket tier capacity reached' using errcode = 'P0001';
    end if;
    if v_order.promo_code_id is not null then
      if not coalesce(v_promo.active, false)
         or (v_promo.expires_at is not null and v_promo.expires_at <= now())
         or (v_promo.max_uses is not null and v_promo.used_count >= v_promo.max_uses)
      then
        raise exception 'PROMO_EXHAUSTED: Promo code usage limit reached' using errcode = 'P0001';
      end if;
    end if;
  end if;

  v_rate_bps := coalesce(v_order.commission_bps, 1000);
  v_commission := ((v_order.base_amount_minor * v_rate_bps) + 5000) / 10000;
  v_org_net := v_order.base_amount_minor - v_commission;

  if v_order.total_amount_minor > 0 then
    v_clearing_acc := fin.get_or_create_account('A-PROV-CLEAR', 'asset', 'platform', 'Paystack Clearing Account');
    v_fees_acc     := fin.get_or_create_account('X-PROV-FEES', 'expense', 'platform', 'Payment Processing Fees');
    v_comm_acc     := fin.get_or_create_account('R-COMMISSION', 'revenue', 'platform', 'Platform Commission Revenue');
    v_recovery_acc := fin.get_or_create_account('R-FEE-RECOVERY', 'revenue', 'platform', 'Voter Surcharge Fee Recovery');
    v_org_pend_acc := fin.get_or_create_account(
      'L-ORG-PEND:' || v_order.organization_id::text, 'liability', 'organization',
      'Organizer Pending Share', v_order.organization_id
    );

    insert into fin.ledger_journals (
      journal_type, source_type, source_id, currency, description, idempotency_key
    ) values (
      'ticket_payment', 'ticket_orders', v_order.id, v_order.currency,
      'Ticket payment for ' || v_order.reference, 'journal:ticket_order:' || v_order.id::text
    )
    on conflict (idempotency_key) do nothing
    returning id into v_journal_id;

    if v_journal_id is not null then
      -- Guard clearing debit > 0 so high flat provider fees on small tickets never violate amount_minor > 0
      if v_order.total_amount_minor > v_fee then
        insert into fin.ledger_entries (journal_id, account_id, direction, amount_minor, currency)
        values (v_journal_id, v_clearing_acc, 'debit', v_order.total_amount_minor - v_fee, v_order.currency);

        if v_fee > 0 then
          insert into fin.ledger_entries (journal_id, account_id, direction, amount_minor, currency)
          values (v_journal_id, v_fees_acc, 'debit', v_fee, v_order.currency);
        end if;
      else
        insert into fin.ledger_entries (journal_id, account_id, direction, amount_minor, currency)
        values (v_journal_id, v_fees_acc, 'debit', v_order.total_amount_minor, v_order.currency);
      end if;

      if v_org_net > 0 then
        insert into fin.ledger_entries (journal_id, account_id, organization_id, event_id, direction, amount_minor, currency)
        values (v_journal_id, v_org_pend_acc, v_order.organization_id, v_order.event_id, 'credit', v_org_net, v_order.currency);
      end if;

      if v_commission > 0 then
        insert into fin.ledger_entries (journal_id, account_id, direction, amount_minor, currency)
        values (v_journal_id, v_comm_acc, 'credit', v_commission, v_order.currency);
      end if;

      if v_order.surcharge_minor > 0 then
        insert into fin.ledger_entries (journal_id, account_id, direction, amount_minor, currency)
        values (v_journal_id, v_recovery_acc, 'credit', v_order.surcharge_minor, v_order.currency);
      end if;
    end if;
  end if;

  if v_order.promo_code_id is not null then
    update public.event_promo_codes
    set used_count = used_count + 1
    where id = v_order.promo_code_id;
  end if;

  update public.ticket_orders
  set status = 'paid',
      provider_txn_id = p_provider_txn_id,
      provider_fee_minor = v_fee,
      channel = p_channel,
      paid_at = now(),
      journal_id = coalesce(v_journal_id, journal_id),
      raw_verification = p_raw_verification,
      updated_at = now()
  where id = v_order.id;

  update public.event_ticket_tiers
  set sold_count = sold_count + v_order.quantity,
      updated_at = now()
  where id = v_order.tier_id;

  for v_idx in 1..v_order.quantity loop
    v_code := v_order.reference || '-' || lpad(v_idx::text, 2, '0');
    insert into public.issued_tickets (
      ticket_code, order_id, organization_id, event_id, tier_id,
      holder_name, holder_phone_e164, holder_email, status
    ) values (
      v_code, v_order.id, v_order.organization_id, v_order.event_id, v_order.tier_id,
      v_order.buyer_name, v_order.buyer_phone_e164, v_order.buyer_email, 'valid'
    )
    on conflict (ticket_code) do nothing;
  end loop;

  return true;
end $$;

-- ---------------------------------------------------------------- 3. Atomic Gate Scanner Counter RPC
create or replace function public.app_increment_gate_scanner_count(
  p_scanner_id uuid,
  p_delta integer default 1
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.event_gate_scanners
  set scans_count = coalesce(scans_count, 0) + greatest(0, coalesce(p_delta, 0)),
      last_used_at = now()
  where id = p_scanner_id;
end $$;

-- ---------------------------------------------------------------- 4. Revoke Excess SECURITY DEFINER Privileges
revoke all on function fin.get_or_create_account(text, fin.account_type, text, text, uuid, character) from public, anon, authenticated;
grant execute on function fin.get_or_create_account(text, fin.account_type, text, text, uuid, character) to service_role;

revoke all on function public.app_process_ticket_payment_success(uuid, text, bigint, text, jsonb) from public, anon, authenticated;
grant execute on function public.app_process_ticket_payment_success(uuid, text, bigint, text, jsonb) to service_role;

revoke all on function public.app_super_admin_delete_event(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.app_super_admin_delete_event(uuid, uuid, text) to service_role;

revoke all on function public.app_increment_gate_scanner_count(uuid, integer) from public, anon, authenticated;
grant execute on function public.app_increment_gate_scanner_count(uuid, integer) to service_role;

-- Judging & result publication RPCs invoke auth.uid() internally; revoke anonymous access
revoke all on function public.app_calculate_category_results(uuid, uuid) from public, anon;
grant execute on function public.app_calculate_category_results(uuid, uuid) to authenticated, service_role;

revoke all on function public.app_publish_category_results(uuid) from public, anon;
grant execute on function public.app_publish_category_results(uuid) to authenticated, service_role;

revoke all on function public.app_request_final_result_correction(uuid, uuid, text) from public, anon;
grant execute on function public.app_request_final_result_correction(uuid, uuid, text) to authenticated, service_role;

revoke all on function public.app_submit_judging_scores(uuid, uuid, jsonb) from public, anon;
grant execute on function public.app_submit_judging_scores(uuid, uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------- 5. Tighten Public RLS Policies on Event Assets & Tiers
drop policy if exists event_ticket_tiers_public_read on public.event_ticket_tiers;
create policy event_ticket_tiers_public_read on public.event_ticket_tiers
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_ticket_tiers.event_id
        and e.publication_status = 'published'::public.event_publication_status
        and e.approval_status <> all (array['rejected'::public.event_approval_status, 'revoked'::public.event_approval_status])
    )
    or private.is_platform()
    or private.is_org_member(organization_id)
  );

drop policy if exists event_gallery_media_public_read on public.event_gallery_media;
create policy event_gallery_media_public_read on public.event_gallery_media
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_gallery_media.event_id
        and e.publication_status = 'published'::public.event_publication_status
        and e.approval_status <> all (array['rejected'::public.event_approval_status, 'revoked'::public.event_approval_status])
    )
    or private.is_platform()
    or private.is_org_member(organization_id)
  );

drop policy if exists branding_public on public.branding_settings;
create policy branding_public on public.branding_settings
  for select to anon, authenticated
  using (
    event_id is null
    or exists (
      select 1 from public.events e
      where e.id = branding_settings.event_id
        and e.publication_status = 'published'::public.event_publication_status
        and e.approval_status <> all (array['rejected'::public.event_approval_status, 'revoked'::public.event_approval_status])
    )
    or private.is_platform()
    or private.is_org_member(organization_id)
  );
