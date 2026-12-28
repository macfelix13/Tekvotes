-- TekVotes Ticket Promo Codes & Processing Fee Support:
-- 1. Create public.event_promo_codes for ticketed events (percent or fixed GHS discount, max uses, expiry)
-- 2. Add promo_code_id, promo_code, discount_minor to public.ticket_orders and allow 0-minor comp tickets
-- 3. Update app_process_ticket_payment_success to atomically increment promo used_count

create table if not exists public.event_promo_codes (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id        uuid not null references public.events (id) on delete cascade,
  code            text not null,
  discount_type   text not null check (discount_type in ('percent', 'fixed_minor')),
  discount_value  integer not null check (discount_value > 0),
  max_uses        integer check (max_uses is null or max_uses > 0),
  used_count      integer not null default 0 check (used_count >= 0),
  starts_at       timestamptz,
  expires_at      timestamptz,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  constraint event_promo_codes_code_format check (code ~ '^[A-Z0-9_-]{2,32}$'),
  constraint event_promo_codes_percent_cap check (
    discount_type <> 'percent' or (discount_value >= 1 and discount_value <= 100)
  ),
  unique (event_id, code)
);

create index if not exists idx_event_promo_codes_org_event
  on public.event_promo_codes (organization_id, event_id, active);

alter table public.event_promo_codes enable row level security;
grant select on public.event_promo_codes to authenticated;
grant all on public.event_promo_codes to service_role;

create policy event_promo_codes_staff_read on public.event_promo_codes
  for select to authenticated using (
    private.is_platform() or private.is_org_member(organization_id)
  );

alter table public.ticket_orders
  add column if not exists promo_code_id uuid references public.event_promo_codes (id) on delete set null,
  add column if not exists promo_code text,
  add column if not exists discount_minor bigint not null default 0 check (discount_minor >= 0);

do $$
declare
  v_con text;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.ticket_orders'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) ilike '%base_amount_minor%'
        or pg_get_constraintdef(oid) ilike '%total_amount_minor%'
      )
  loop
    execute format('alter table public.ticket_orders drop constraint %I', v_con);
  end loop;

  alter table public.ticket_orders
    add constraint ticket_orders_base_amount_check check (base_amount_minor >= 0),
    add constraint ticket_orders_total_amount_check check (total_amount_minor >= 0);
end $$;

create or replace function public.app_process_ticket_payment_success(
  p_ticket_order_id uuid,
  p_provider_txn_id text,
  p_provider_fee_minor bigint,
  p_channel text default 'mobile_money',
  p_raw_verification jsonb default '{}'::jsonb
) returns boolean language plpgsql security definer set search_path = public, fin, pg_temp as $$
declare
  v_order public.ticket_orders%rowtype;
  v_journal_id uuid;
  v_rate_bps integer;
  v_commission bigint;
  v_org_net bigint;
  v_clearing_acc uuid;
  v_fees_acc uuid;
  v_org_pend_acc uuid;
  v_comm_acc uuid;
  v_recovery_acc uuid;
  v_idx integer;
  v_code text;
begin
  select * into v_order from public.ticket_orders where id = p_ticket_order_id for update;
  if not found then
    raise exception 'TICKET_ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_order.status = 'paid' then
    return true;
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
      insert into fin.ledger_entries (journal_id, account_id, direction, amount_minor, currency)
      values (v_journal_id, v_clearing_acc, 'debit', v_order.total_amount_minor - p_provider_fee_minor, v_order.currency);

      if p_provider_fee_minor > 0 then
        insert into fin.ledger_entries (journal_id, account_id, direction, amount_minor, currency)
        values (v_journal_id, v_fees_acc, 'debit', p_provider_fee_minor, v_order.currency);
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
      provider_fee_minor = p_provider_fee_minor,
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
