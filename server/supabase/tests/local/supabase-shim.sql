-- LOCAL TEST ONLY. A minimal stand-in for what a Supabase project already has before our migrations run, so
-- the migrations and RLS tests can run in PGlite (Postgres compiled to WebAssembly) on a machine without
-- Docker. It is never applied to a real project: hosted Supabase provides all of this itself.
--   roles anon / authenticated / service_role · auth.users · auth.uid() / auth.jwt() / auth.role()
--   pgcrypto in the `extensions` schema · the supabase_realtime publication · Supabase's default grants
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
-- no `extensions` on the search path: hosted Supabase runs migrations without it, so unqualified pgcrypto
-- calls must fail here too (they did on the first hosted push).

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
end $$;

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key, email text, phone text, raw_app_meta_data jsonb default '{}'::jsonb,
  raw_user_meta_data jsonb default '{}'::jsonb, is_anonymous boolean default false, created_at timestamptz default now()
);
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid
$$;
create or replace function auth.role() returns text language sql stable as $$
  select coalesce(auth.jwt() ->> 'role', current_user)
$$;

grant usage on schema public, auth, extensions to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
grant select on auth.users to service_role;

-- Supabase grants table privileges to the API roles by default; RLS then decides which rows they see.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

do $$ begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
end $$;
