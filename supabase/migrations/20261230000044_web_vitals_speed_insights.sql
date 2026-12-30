-- 000044: First-party Core Web Vitals storage for Super Admin Speed Insights

create table if not exists public.analytics_web_vitals (
  id          bigserial primary key,
  path        text not null,
  device_type text not null default 'desktop' check (device_type in ('mobile', 'tablet', 'desktop')),
  lcp_ms      integer check (lcp_ms is null or (lcp_ms >= 0 and lcp_ms <= 120000)),
  fcp_ms      integer check (fcp_ms is null or (fcp_ms >= 0 and fcp_ms <= 120000)),
  ttfb_ms     integer check (ttfb_ms is null or (ttfb_ms >= 0 and ttfb_ms <= 60000)),
  cls         numeric(6,4) check (cls is null or (cls >= 0 and cls <= 20)),
  created_at  timestamptz not null default now()
);

create index if not exists idx_analytics_web_vitals_created
  on public.analytics_web_vitals (created_at desc);

create index if not exists idx_analytics_web_vitals_path_created
  on public.analytics_web_vitals (path, created_at desc);

alter table public.analytics_web_vitals enable row level security;

revoke all on public.analytics_web_vitals from public, anon, authenticated;
grant all on public.analytics_web_vitals to service_role;
grant usage, select on sequence public.analytics_web_vitals_id_seq to service_role;
