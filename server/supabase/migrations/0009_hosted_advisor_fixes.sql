-- Fixes from Supabase's security advisor after the first hosted push (26 Nov 2026, staging project).
--   1. hotspot_cells was a SECURITY DEFINER view (advisor ERROR): it ran as its owner, so it could bypass RLS.
--      It must still show only k-anonymous aggregates (≥ 5 approved reports per ~1 km cell, counts rounded to 5)
--      and never individual crowd reports, so the aggregation moves into a SECURITY DEFINER function in the
--      `private` schema (not exposed by the Data API) and the public view becomes security_invoker.
--   2. Functions with a role-mutable search_path get a fixed one.
--   3. Supabase's own rls_auto_enable() event-trigger helper is not callable over the API by anon / authenticated.
-- Safe to re-run; changes no data.

create schema if not exists private;

create or replace function private.hotspot_cells()
returns table (lat numeric, lng numeric, n int)
language sql stable security definer set search_path = '' as $$
  select round((c.lat / 0.01)::numeric) * 0.01, round((c.lng / 0.01)::numeric) * 0.01, (round(count(*) / 5.0) * 5)::int
  from public.crowd_reports c
  where c.status = 'approved'
  group by 1, 2
  having count(*) >= 5
$$;
revoke all on function private.hotspot_cells() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.hotspot_cells() to authenticated;

drop view if exists public.hotspot_cells;
create view public.hotspot_cells with (security_invoker = true) as
  select lat, lng, n from private.hotspot_cells();
revoke all on public.hotspot_cells from public, anon;
grant select on public.hotspot_cells to authenticated;

alter function public.audit_verify() set search_path = public;
alter function public.approvals_needed(text) set search_path = public;
alter function public.mfa_ok() set search_path = public;
alter function public.purge_old_trails() set search_path = public;

do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'rls_auto_enable') then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;
