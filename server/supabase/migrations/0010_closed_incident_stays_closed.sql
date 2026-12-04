-- A closed incident stays closed. Found by the live staging tests (26 Nov 2026): a delayed offline retry that
-- arrives AFTER she resolved or cancelled her SOS still carries phase 'active', and sos_ingest copied it, so a
-- closed incident looked active again (closed_at stayed set). The phone keeps retrying queued syncs after a
-- network outage, so this can happen for real. Once closed_at is set, the phase can only move between the
-- closing phases; contacts and responders keep seeing the true final state. Safe to re-run; changes no data.
create or replace function private.keep_closed_incident_closed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.closed_at is not null and new.phase is distinct from old.phase
     and coalesce(new.phase, 'active') not in ('resolved', 'cancelled', 'dismissed') then
    new.phase := old.phase;
  end if;
  return new;
end $$;
revoke execute on function private.keep_closed_incident_closed() from public, anon, authenticated;

drop trigger if exists incidents_keep_closed on public.incidents;
create trigger incidents_keep_closed before update of phase on public.incidents
  for each row execute function private.keep_closed_incident_closed();
