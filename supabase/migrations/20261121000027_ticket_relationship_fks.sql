-- TekVotes Phase 27: Add Direct Foreign Keys on ticket_orders & issued_tickets
-- Fixes PostgREST relationship resolution (PGRST200) when joining ticket_orders/issued_tickets
-- with events, event_ticket_tiers, and organizations across /verify, PDF receipts, emails, /org, /gate, and /admin.

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'ticket_orders_event_fk'
  ) then
    alter table public.ticket_orders
      add constraint ticket_orders_event_fk
      foreign key (event_id) references public.events (id) on delete restrict;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'ticket_orders_org_fk'
  ) then
    alter table public.ticket_orders
      add constraint ticket_orders_org_fk
      foreign key (organization_id) references public.organizations (id) on delete restrict;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'issued_tickets_event_fk'
  ) then
    alter table public.issued_tickets
      add constraint issued_tickets_event_fk
      foreign key (event_id) references public.events (id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'issued_tickets_tier_fk'
  ) then
    alter table public.issued_tickets
      add constraint issued_tickets_tier_fk
      foreign key (tier_id) references public.event_ticket_tiers (id) on delete restrict;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'issued_tickets_org_fk'
  ) then
    alter table public.issued_tickets
      add constraint issued_tickets_org_fk
      foreign key (organization_id) references public.organizations (id) on delete restrict;
  end if;
end $$;

notify pgrst, 'reload schema';
