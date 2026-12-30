-- 000043: First-party privacy-safe traffic analytics for Super Admin dashboard

create table if not exists public.analytics_page_views (
  id              bigserial primary key,
  path            text not null,
  visitor_hash    text not null,
  referrer_source text not null default 'Direct',
  device_type     text not null default 'desktop' check (device_type in ('mobile', 'tablet', 'desktop')),
  country         text,
  created_at      timestamptz not null default now()
);

create index if not exists idx_analytics_page_views_created
  on public.analytics_page_views (created_at desc);

create index if not exists idx_analytics_page_views_path_created
  on public.analytics_page_views (path, created_at desc);

alter table public.analytics_page_views enable row level security;

revoke all on public.analytics_page_views from public, anon, authenticated;
grant all on public.analytics_page_views to service_role;
grant usage, select on sequence public.analytics_page_views_id_seq to service_role;
