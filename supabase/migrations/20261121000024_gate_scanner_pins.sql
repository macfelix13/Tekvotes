-- TekVotes Phase 24: Restricted Gate Usher / Bouncer Scanner PINs & Links
-- Allows event organisers to issue revocable, event-scoped Gate PINs & Usher Links (/gate)
-- so entrance staff can scan & check in tickets on their phones without seeing financial balances or editing events.

create table if not exists public.event_gate_scanners (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  event_id          uuid not null references public.events (id) on delete cascade,
  label             text not null check (length(btrim(label)) between 2 and 120),
  pin_code          text not null check (pin_code ~ '^[0-9]{6}$'),
  access_token      text not null unique,
  active            boolean not null default true,
  scans_count       integer not null default 0 check (scans_count >= 0),
  last_used_at      timestamptz,
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint event_gate_scanners_event_pin_uniq unique (event_id, pin_code)
);

create index if not exists event_gate_scanners_org_idx
  on public.event_gate_scanners (organization_id, active, created_at desc);

create index if not exists event_gate_scanners_event_idx
  on public.event_gate_scanners (event_id, active);

drop trigger if exists event_gate_scanners_updated_at on public.event_gate_scanners;
create trigger event_gate_scanners_updated_at before update on public.event_gate_scanners
  for each row execute function private.set_updated_at();

alter table public.issued_tickets
  add column if not exists checked_in_scanner_id uuid references public.event_gate_scanners (id) on delete set null,
  add column if not exists checked_in_gate_label text;

alter table public.event_gate_scanners enable row level security;

grant all on public.event_gate_scanners to service_role;
