-- 0018_phase2_care_security.sql
-- Forward-only migration for Phase-2 hackathon Phase-2 (R2 + R4):
--   1. Fixes audit_log client-insert forgery flaw (only service_role / SECURITY DEFINER triggers write audit entries).
--   2. Adds result & request_id columns to audit_log (no passwords, tokens, medical details, or coords logged).
--   3. Adds ANC visits, maternal TT/Td vaccination schedules, and child vaccine event tables with strict owner-only RLS.
--   4. Adds metadata-only audit triggers on maternal, medical, child, and trusted contact tables.
-- Safe to run on top of 0001..0017 without dropping or modifying existing user data.

-- 1. Harden audit_log (drop wide-open authenticated insert policy from 0003)
drop policy if exists audit_insert on public.audit_log;
alter table public.audit_log add column if not exists result text not null default 'ok';
alter table public.audit_log add column if not exists request_id text;

create or replace function private.write_audit(
  p_actor uuid,
  p_role text,
  p_action text,
  p_target text,
  p_result text default 'ok',
  p_request_id text default null
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.audit_log (actor, role, action, target, result, request_id)
  values (p_actor, p_role, p_action, p_target, coalesce(p_result, 'ok'), p_request_id);
end;
$$;
revoke all on function private.write_audit(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function private.write_audit(uuid, text, text, text, text, text) to service_role;

-- 2. R2 tables: ANC visits, maternal TT/Td schedules, child vaccine events (strict owner-only RLS)
create table if not exists public.anc_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  visit_code text not null check (visit_code in ('anc-1', 'anc-2', 'anc-3', 'anc-4')),
  due_date date not null,
  completed_on date,
  source_version text not null default 'MCP-Card-2018-NHM',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, visit_code)
);
alter table public.anc_visits enable row level security;
drop policy if exists anc_visits_owner on public.anc_visits;
create policy anc_visits_owner on public.anc_visits
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.maternal_vaccine_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  vaccine_code text not null check (vaccine_code in ('td-1', 'td-2', 'td-booster')),
  due_date date not null,
  completed_on date,
  source_version text not null default 'MCP-Card-2018-NHM',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, vaccine_code)
);
alter table public.maternal_vaccine_schedules enable row level security;
drop policy if exists maternal_vaccine_owner on public.maternal_vaccine_schedules;
create policy maternal_vaccine_owner on public.maternal_vaccine_schedules
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.child_vaccine_events (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references auth.users on delete cascade,
  child_id uuid not null references public.child_profiles on delete cascade,
  visit_code text not null,
  due_date date not null,
  reminder_at timestamptz not null,
  completed_on date,
  created_at timestamptz not null default now(),
  unique (child_id, visit_code)
);
alter table public.child_vaccine_events enable row level security;
drop policy if exists child_vaccine_events_owner on public.child_vaccine_events;
create policy child_vaccine_events_owner on public.child_vaccine_events
  for all to authenticated
  using (auth.uid() = guardian_id)
  with check (auth.uid() = guardian_id);

-- 3. Metadata-only audit trigger for sensitive care & contact tables (NO medical values, NO phone numbers, NO coords)
create or replace function private.audit_sensitive_row() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_id text;
  v_actor uuid := auth.uid();
begin
  v_id := coalesce(v_row->>'id', v_row->>'user_id', v_row->>'guardian_id', 'unknown');
  perform private.write_audit(
    v_actor,
    case when v_actor is null then 'service' else 'woman_user' end,
    tg_table_name || '.' || lower(tg_op),
    tg_table_name || ':' || v_id,
    'ok',
    null
  );
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_audit_maternal_profiles on public.maternal_profiles;
create trigger trg_audit_maternal_profiles after insert or update or delete on public.maternal_profiles
  for each row execute function private.audit_sensitive_row();

drop trigger if exists trg_audit_medical_records on public.medical_records;
create trigger trg_audit_medical_records after insert or update or delete on public.medical_records
  for each row execute function private.audit_sensitive_row();

drop trigger if exists trg_audit_child_profiles on public.child_profiles;
create trigger trg_audit_child_profiles after insert or update or delete on public.child_profiles
  for each row execute function private.audit_sensitive_row();

drop trigger if exists trg_audit_trusted_contacts on public.trusted_contacts;
create trigger trg_audit_trusted_contacts after insert or update or delete on public.trusted_contacts
  for each row execute function private.audit_sensitive_row();

drop trigger if exists trg_audit_anc_visits on public.anc_visits;
create trigger trg_audit_anc_visits after insert or update or delete on public.anc_visits
  for each row execute function private.audit_sensitive_row();

drop trigger if exists trg_audit_maternal_vaccines on public.maternal_vaccine_schedules;
create trigger trg_audit_maternal_vaccines after insert or update or delete on public.maternal_vaccine_schedules
  for each row execute function private.audit_sensitive_row();
