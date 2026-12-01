-- TekVotes Phase 29: Public Organiser Profile (bio + logo_public_id public read grant)

alter table public.organizations
  add column if not exists bio text;

update public.organizations o
set bio = a.description
from public.organization_applications a
where o.application_id = a.id
  and (o.bio is null or btrim(o.bio) = '')
  and a.description is not null
  and btrim(a.description) <> '';

grant select (bio) on public.organizations to anon, authenticated;
