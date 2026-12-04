-- v4 · 5/5 — Realtime, retention and audit triggers.
-- Realtime: postgres_changes honours RLS, so a subscriber only receives rows its SELECT policies allow
-- (her own incident, her active contacts, staff of that district with MFA). Nothing is broadcast publicly.
-- Retention: location trails 30 days after the incident / trip ends; expired tracking links after 7 days;
-- rate-limit windows after 1 day. Schedule public.run_retention() daily with pg_cron (docs/DATABASE_MIGRATIONS.md).

do $$
declare t text;
begin
  foreach t in array array['incidents', 'incident_events', 'incident_locations', 'acknowledgements', 'notifications', 'trips', 'trip_locations']
  loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

create or replace function public.run_retention() returns jsonb language plpgsql security definer set search_path = '' as $$
declare a int; b int; c int; d int;
begin
  delete from public.incident_locations l using public.incidents i where l.incident_id = i.id and i.closed_at < now() - interval '30 days';
  get diagnostics a = row_count;
  delete from public.trip_locations l using public.trips t where l.trip_id = t.id and t.ended_at < now() - interval '30 days';
  get diagnostics b = row_count;
  delete from public.tracking_links where expires_at < now() - interval '7 days';
  get diagnostics c = row_count;
  delete from public.rate_limits where window_start < now() - interval '1 day';
  get diagnostics d = row_count;
  return jsonb_build_object('incident_locations', a, 'trip_locations', b, 'tracking_links', c, 'rate_limits', d);
end $$;
revoke execute on function public.run_retention() from public, anon, authenticated;
grant execute on function public.run_retention() to service_role;

-- Role changes and incident workflow changes always land in the hash-chained audit log.
create or replace function private.audit_user_roles() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor, action, target, reason)
  values ((select auth.uid()), 'role.' || lower(tg_op), coalesce(new.user_id, old.user_id)::text, coalesce(new.role, old.role) || coalesce(' @' || coalesce(new.district, old.district), ''));
  return coalesce(new, old);
end $$;
drop trigger if exists user_roles_audit on public.user_roles;
create trigger user_roles_audit after insert or update or delete on public.user_roles for each row execute function private.audit_user_roles();

create or replace function private.audit_incident_workflow() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and (new.status is distinct from old.status or new.assigned_to is distinct from old.assigned_to) then
    insert into public.audit_log (actor, action, target, reason) values ((select auth.uid()), 'incident.update', new.id, old.status || ' → ' || new.status);
  end if;
  return new;
end $$;
drop trigger if exists incidents_workflow_audit on public.incidents;
create trigger incidents_workflow_audit after update on public.incidents for each row execute function private.audit_incident_workflow();
revoke execute on function private.audit_user_roles(), private.audit_incident_workflow() from public, anon, authenticated;

-- audit_chain (0003) must read the latest hash even when the inserting user cannot SELECT the audit log.
create or replace function public.audit_chain() returns trigger language plpgsql security definer set search_path = '' as $$
declare p text;
begin
  perform pg_advisory_xact_lock(4242001);
  select hash into p from public.audit_log order by seq desc limit 1;
  new.prev := coalesce(p, repeat('0', 64));
  new.hash := encode(extensions.digest(new.prev || coalesce(new.actor::text, '') || new.action || coalesce(new.target, '') || coalesce(new.reason, '') || new.at::text, 'sha256'), 'hex');
  return new;
end $$;
revoke execute on function public.audit_chain() from public, anon, authenticated;
