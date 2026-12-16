-- Nominations channel: per-event toggle + public nominations queue
alter table public.events
  add column if not exists nominations_enabled boolean not null default false;

create table if not exists public.event_nominations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  category_id uuid not null references public.event_categories (id) on delete cascade,
  nominee_name text not null,
  nominee_bio text,
  nominee_photo_url text,
  nominee_phone text,
  nominee_social_url text,
  nominator_name text not null,
  nominator_email citext not null,
  nominator_phone text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  approved_category_entry_id uuid references public.category_entries (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_event_nominations_event_status
  on public.event_nominations (event_id, status, created_at desc);

create index if not exists idx_event_nominations_org_status
  on public.event_nominations (organization_id, status, created_at desc);

alter table public.event_nominations enable row level security;
