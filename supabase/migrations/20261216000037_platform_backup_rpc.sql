-- TekVotes Platform Backup Export RPC:
-- Strictly allowlisted, service_role-only paginated JSON exporter covering all business,
-- voting, ticketing, judging, nomination, audit, and fin.* financial ledger tables.

create or replace function public.app_export_backup_table(
  p_table text,
  p_offset integer default 0,
  p_limit integer default 5000
) returns jsonb
language plpgsql
stable
security definer
set search_path = public, fin, pg_temp
as $$
declare
  v_allowed constant text[] := array[
    'public.profiles',
    'public.platform_staff',
    'public.platform_settings',
    'public.platform_cms_settings',
    'public.platform_marquee_items',
    'public.organization_applications',
    'public.organizations',
    'public.organization_members',
    'public.role_assignments',
    'public.events',
    'public.branding_settings',
    'public.event_categories',
    'public.vote_packages',
    'public.contestants',
    'public.contestant_media',
    'public.contestant_social_links',
    'public.contestant_entries',
    'public.category_entries',
    'public.category_entry_tallies',
    'public.voters',
    'public.voting_orders',
    'public.vote_ledger',
    'public.event_ticket_tiers',
    'public.ticket_orders',
    'public.issued_tickets',
    'public.event_nominations',
    'public.event_gallery_media',
    'public.judges',
    'public.judging_criteria',
    'public.judging_assignments',
    'public.judging_submissions',
    'public.judging_scores',
    'public.result_calculations',
    'public.results',
    'public.result_publications',
    'public.audit_logs',
    'fin.financial_accounts',
    'fin.commission_rules',
    'fin.commission_entries',
    'fin.payment_transactions',
    'fin.ledger_journals',
    'fin.ledger_entries',
    'fin.settlement_destinations',
    'fin.settlement_requests',
    'fin.settlement_request_items',
    'fin.settlement_approvals',
    'fin.settlements',
    'fin.refunds'
  ];
  v_schema text;
  v_rel text;
  v_safe_offset integer := greatest(0, coalesce(p_offset, 0));
  v_safe_limit integer := least(10000, greatest(1, coalesce(p_limit, 5000)));
  v_sql text;
  v_rows jsonb;
begin
  if not (p_table = any(v_allowed)) then
    raise exception 'DISALLOWED_BACKUP_TABLE: %', p_table using errcode = '42501';
  end if;

  v_schema := split_part(p_table, '.', 1);
  v_rel    := split_part(p_table, '.', 2);

  v_sql := format(
    'select coalesce(jsonb_agg(row_to_json(t)), ''[]''::jsonb) from (select * from %I.%I order by 1 offset %s limit %s) t',
    v_schema,
    v_rel,
    v_safe_offset,
    v_safe_limit
  );

  execute v_sql into v_rows;
  return coalesce(v_rows, '[]'::jsonb);
end;
$$;

revoke all on function public.app_export_backup_table(text, integer, integer) from public, anon, authenticated;
grant execute on function public.app_export_backup_table(text, integer, integer) to service_role;
