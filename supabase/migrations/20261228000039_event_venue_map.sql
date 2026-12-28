-- TekVotes Event Venue Google Maps Pin Support:
-- Optional Google Maps URL or lat,lng coordinates for exact venue pin & directions.

alter table public.events
  add column if not exists venue_map_url text;
