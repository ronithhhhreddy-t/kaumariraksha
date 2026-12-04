-- LOCAL TEST ONLY. The subset of pgTAP our tests use, so the SAME test files run here (PGlite, no Docker)
-- and on a real stack with `supabase test db` (which has the real pgTAP). Results go to tap.results and the
-- runner (run.ts) prints them as TAP. Assertions run with the caller's role, so RLS applies to them; only the
-- tiny _record() helper is SECURITY DEFINER so a test running as `authenticated` can still write a result.
create schema if not exists tap;
create table if not exists tap.results (n serial primary key, ok boolean not null, description text, diag text);
create table if not exists tap.state (k text primary key, v int);
grant usage on schema tap to anon, authenticated, service_role;

create or replace function tap._record(p_ok boolean, p_desc text, p_diag text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into tap.results(ok, description, diag) values (coalesce(p_ok, false), p_desc, p_diag) returning tap.results.n into n;
  return (case when coalesce(p_ok, false) then 'ok ' else 'not ok ' end) || n || ' - ' || coalesce(p_desc, '');
end $$;

create or replace function public.plan(int) returns text language sql security definer set search_path = '' as $$
  insert into tap.state values ('plan', $1) on conflict (k) do update set v = excluded.v; select '1..' || $1;
$$;
create or replace function public.ok(boolean, text default null) returns text language sql as $$ select tap._record($1, $2) $$;
create or replace function public.is(anyelement, anyelement, text default null) returns text language sql as $$
  select tap._record($1 is not distinct from $2, $3, case when $1 is distinct from $2 then 'have: ' || coalesce($1::text, 'NULL') || ' want: ' || coalesce($2::text, 'NULL') end)
$$;
create or replace function public.isnt(anyelement, anyelement, text default null) returns text language sql as $$
  select tap._record($1 is distinct from $2, $3)
$$;

-- throws_ok(sql, errcode, errmsg, description): NULL errcode / errmsg = "any".
create or replace function public.throws_ok(p_sql text, p_code text, p_msg text, p_desc text) returns text language plpgsql as $$
begin
  execute p_sql;
  return tap._record(false, p_desc, 'no exception was raised');
exception when others then
  if (p_code is null or p_code = sqlstate) and (p_msg is null or p_msg = sqlerrm) then return tap._record(true, p_desc); end if;
  return tap._record(false, p_desc, 'got ' || sqlstate || ': ' || sqlerrm);
end $$;
create or replace function public.lives_ok(p_sql text, p_desc text default null) returns text language plpgsql as $$
begin
  execute p_sql;
  return tap._record(true, p_desc);
exception when others then
  return tap._record(false, p_desc, 'died: ' || sqlstate || ': ' || sqlerrm);
end $$;

-- results_eq(sql, sql, description): same rows in the same order (compared as text).
create or replace function public.results_eq(p_have text, p_want text, p_desc text default null) returns text language plpgsql as $$
declare h text[]; w text[];
begin
  execute format('select coalesce(array_agg(x::text), ''{}'') from (%s) x', p_have) into h;
  execute format('select coalesce(array_agg(x::text), ''{}'') from (%s) x', p_want) into w;
  return tap._record(h = w, p_desc, case when h <> w then 'have: ' || h::text || ' want: ' || w::text end);
end $$;

create or replace function public.finish() returns setof text language plpgsql security definer set search_path = '' as $$
declare planned int; ran int; failed int;
begin
  select v into planned from tap.state where k = 'plan';
  select count(*), count(*) filter (where not ok) into ran, failed from tap.results;
  if planned is not null and planned <> ran then return next '# Looks like you planned ' || planned || ' tests but ran ' || ran; end if;
  if failed > 0 then return next '# Looks like you failed ' || failed || ' test(s) of ' || ran; end if;
  return;
end $$;

-- Only the test helpers: a blanket "grant on all functions in public" would undo the migrations' revokes.
grant execute on function public.plan(int), public.ok(boolean, text), public.is(anyelement, anyelement, text),
  public.isnt(anyelement, anyelement, text), public.throws_ok(text, text, text, text), public.lives_ok(text, text),
  public.results_eq(text, text, text), public.finish(), tap._record(boolean, text, text) to anon, authenticated, service_role;
