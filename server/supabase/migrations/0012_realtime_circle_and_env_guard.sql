-- v6 · Realtime for the phone and web apps, and an environment guard the demo-user seed script can read.
-- 1. trusted_contacts joins the supabase_realtime publication, so the owner sees an invitation accepted and a
--    contact sees her access granted or removed, live. postgres_changes honours RLS (tc_owner_all,
--    tc_contact_read): nobody receives a row they could not SELECT.
-- 2. Private "circle:<owner uuid>" channels for a woman and her ACTIVE trusted contacts only, authorised by RLS on
--    realtime.messages. Presence only (online / offline) — no Broadcast, so no member can inject messages, and
--    location never travels over Presence (live location stays in incident_locations / trip_locations).
-- 3. public.app_environment_name(): service_role only, so scripts/seed-demo-users.ts can refuse anything that is
--    not the staging project. Forward-only; changes no existing data.

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trusted_contacts') then
    alter publication supabase_realtime add table public.trusted_contacts;
  end if;
end $$;

create or replace function private.can_join_circle(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_topic like 'circle:%', false) and (select auth.uid()) is not null and (
    substr(p_topic, 8) = (select auth.uid())::text
    or exists (select 1 from public.trusted_contacts c
               where c.owner_id::text = substr(p_topic, 8) and c.contact_user_id = (select auth.uid()) and c.status = 'active'))
$$;
revoke execute on function private.can_join_circle(text) from public, anon;
grant execute on function private.can_join_circle(text) to authenticated, service_role;

drop policy if exists circle_presence_read on realtime.messages;
create policy circle_presence_read on realtime.messages for select to authenticated
  using (extension = 'presence' and (select private.can_join_circle(realtime.topic())));
drop policy if exists circle_presence_write on realtime.messages;
create policy circle_presence_write on realtime.messages for insert to authenticated
  with check (extension = 'presence' and (select private.can_join_circle(realtime.topic())));

create or replace function public.app_environment_name() returns text
language sql stable security definer set search_path = '' as $$
  select name from private.app_environment
$$;
revoke execute on function public.app_environment_name() from public, anon, authenticated;
grant execute on function public.app_environment_name() to service_role;
