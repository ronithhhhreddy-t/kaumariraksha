-- v4 · 1/5 — accounts (profiles, preferences, consents, devices, push tokens) and hardening of 0001–0003.
-- Additive only: no table is dropped and no row is deleted. Policies from 0002 are replaced by stricter ones.
--
-- Why the hardening:
--  * in_district() returned true for ANY role with that district (or a NULL district), so e.g. a statewide
--    reviewer could read pending safe spaces of every district. private.has_role_in(role, district) checks the
--    role AND its district together.
--  * approve_change() was SECURITY DEFINER in public with no caller check: an anonymous caller could approve a
--    helpline change. It now needs a signed-in approver with MFA and an approving role.
--  * policies now say TO anon / TO authenticated, so staff branches never run for anonymous callers.
-- Never stored on the server: PINs, the code word, Sakhi conversations, raw audio, vault contents.

create schema if not exists private;
grant usage on schema private to authenticated, service_role;

/* ───────── helpers ───────── */
create or replace function private.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create or replace function private.mfa_ok() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
$$;

-- The caller holds role r, and that role's district is statewide (NULL) or equals d.
create or replace function private.has_role_in(r text, d text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles ur
                 where ur.user_id = (select auth.uid()) and ur.role = r and (ur.district is null or ur.district = d))
$$;
create or replace function private.has_any_role(rs text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid()) and ur.role = any (rs))
$$;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- The 0002 helpers stay for compatibility but are no longer callable by anonymous clients.
revoke execute on function public.has_role(text), public.in_district(text), public.mfa_ok() from public, anon;
grant execute on function public.has_role(text), public.in_district(text), public.mfa_ok() to authenticated, service_role;
revoke execute on function public.purge_old_trails() from public, anon, authenticated;
grant execute on function public.purge_old_trails() to service_role;

/* ───────── environment marker (guards seed scripts) ───────── */
create table if not exists private.app_environment (
  id boolean primary key default true check (id),
  name text not null default 'production' check (name in ('development', 'staging', 'production')),
  set_at timestamptz not null default now()
);
insert into private.app_environment (id) values (true) on conflict (id) do nothing;
alter table private.app_environment enable row level security;
create or replace function private.assert_not_production() returns void language plpgsql set search_path = '' as $$
begin
  if (select name from private.app_environment) = 'production' then
    raise exception 'refusing to seed: private.app_environment is production (set it to development or staging first)';
  end if;
end $$;
revoke execute on function private.assert_not_production() from public, anon, authenticated;

/* ───────── profiles (existing table, extended) ───────── */
alter table public.profiles alter column name set default '';
alter table public.profiles
  add column if not exists phone text,
  add column if not exists preferred_lang text not null default 'en',
  add column if not exists district text references public.districts,
  add column if not exists state text,
  add column if not exists age_group text,
  add column if not exists avatar_path text,
  add column if not exists onboarding jsonb not null default '{}'::jsonb,
  add column if not exists is_demo boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();
alter table public.profiles drop constraint if exists profiles_lang_chk;
alter table public.profiles add constraint profiles_lang_chk check (preferred_lang in ('en', 'te', 'hi'));
alter table public.profiles drop constraint if exists profiles_age_chk;
alter table public.profiles add constraint profiles_age_chk check (age_group is null or age_group in ('under18', '18-25', '26-35', '36-50', '50+'));
alter table public.profiles drop constraint if exists profiles_name_len;
alter table public.profiles add constraint profiles_name_len check (char_length(name) <= 80);
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function private.touch_updated_at();

drop policy if exists p_self on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy profiles_insert_own on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

/* ───────── preferences ───────── */
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users on delete cascade,
  lang text not null default 'en' check (lang in ('en', 'te', 'hi')),
  sos_lang text not null default 'en' check (sos_lang in ('en', 'te', 'hi')),
  theme text not null default 'auto' check (theme in ('auto', 'light', 'dark')),
  text_scale text not null default 'normal' check (text_scale in ('normal', 'large', 'xlarge')),
  reduce_motion boolean not null default false,
  demo_mode boolean not null default true,
  voice_sos boolean not null default false,
  code_word_enabled boolean not null default false,   -- the code word itself never leaves the device
  sound_detection boolean not null default false,
  shake_detection boolean not null default false,
  fall_detection boolean not null default false,
  arrival_timer boolean not null default true,
  countdown_seconds smallint not null default 10 check (countdown_seconds between 5 and 30),
  updated_at timestamptz not null default now()
);
alter table public.user_preferences enable row level security;
create trigger user_preferences_touch before update on public.user_preferences for each row execute function private.touch_updated_at();
create policy prefs_own_select on public.user_preferences for select to authenticated using ((select auth.uid()) = user_id);
create policy prefs_own_insert on public.user_preferences for insert to authenticated with check ((select auth.uid()) = user_id);
create policy prefs_own_update on public.user_preferences for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

/* ───────── consents: append-only, latest row per purpose wins ───────── */
create table if not exists public.user_consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  purpose text not null check (purpose in ('account', 'location_sharing', 'incident_sync', 'contact_sharing', 'medical_sharing', 'asha_sharing', 'ai_feedback', 'diagnostics', 'research')),
  granted boolean not null,
  policy_version text not null,
  source text not null default 'app' check (source in ('app', 'web', 'admin', 'support')),
  at timestamptz not null default now()
);
create index if not exists user_consents_user_purpose_idx on public.user_consents (user_id, purpose, at desc);
alter table public.user_consents enable row level security;
create policy consents_own_select on public.user_consents for select to authenticated using ((select auth.uid()) = user_id);
create policy consents_own_insert on public.user_consents for insert to authenticated with check ((select auth.uid()) = user_id);
revoke update, delete on public.user_consents from anon, authenticated;

create or replace function private.has_consent(p_user uuid, p_purpose text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.granted from public.user_consents c where c.user_id = p_user and c.purpose = p_purpose order by c.at desc, c.id desc limit 1), false)
$$;
revoke execute on function private.has_consent(uuid, text) from public, anon;
grant execute on function private.has_consent(uuid, text) to authenticated, service_role;

/* ───────── devices: a guest phone can sync an SOS without an account ───────── */
-- The phone makes a random device id + 32-byte secret once (Keychain) and sends "<id>.<secret>" as deviceToken.
-- The server keeps only sha256(secret). The first SOS from an unknown id registers it (trust on first use);
-- after that only the holder of the secret can write that device's incidents.
create table if not exists public.devices (
  id uuid primary key,
  user_id uuid references auth.users on delete set null,
  secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$'),
  platform text not null check (platform in ('ios', 'android', 'web', 'watch')),
  app_version text check (char_length(app_version) <= 32),
  is_demo boolean not null default true,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists devices_user_idx on public.devices (user_id);
alter table public.devices enable row level security;
create policy devices_own_select on public.devices for select to authenticated using ((select auth.uid()) = user_id);
-- revoking a device is the only client-side change (column privilege below)
create policy devices_own_update on public.devices for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke insert, update, delete on public.devices from anon, authenticated;
grant update (revoked_at) on public.devices to authenticated;
revoke all on public.devices from anon;

create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  device_id uuid references public.devices on delete cascade,
  provider text not null check (provider in ('expo', 'apns', 'fcm', 'webpush')),
  token text not null unique check (char_length(token) <= 512),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
create policy push_own_all on public.push_tokens for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.push_tokens from anon;

/* ───────── new account → profile + preferences ───────── */
create or replace function private.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, phone) values (new.id, left(coalesce(new.raw_user_meta_data ->> 'name', ''), 80), new.phone)
    on conflict (id) do nothing;
  insert into public.user_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;
revoke execute on function private.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();

/* ───────── 0002 policies replaced: district-exact roles, explicit TO roles ───────── */
drop policy if exists inc_read on public.incidents;
drop policy if exists inc_update on public.incidents;
drop policy if exists hp_write on public.help_points;
drop policy if exists hp_read on public.help_points;
drop policy if exists ss_read on public.safe_spaces;
drop policy if exists ss_write on public.safe_spaces;
drop policy if exists ci_read on public.content_items;
drop policy if exists ci_edit on public.content_items;
drop policy if exists b_read on public.bulletins;
drop policy if exists b_write on public.bulletins;
drop policy if exists asha_read on public.asha_links;
drop policy if exists cr_read on public.crowd_reports;
drop policy if exists qr_read on public.child_qr_scans;
drop policy if exists ur_read on public.user_roles;

create policy hp_read_all on public.help_points for select to anon, authenticated using (true);
create policy hp_staff_write on public.help_points for all to authenticated
  using ((select private.mfa_ok()) and ((select private.has_role_in('district_admin', district)) or (select private.has_role_in('verifier', district))))
  with check ((select private.mfa_ok()) and ((select private.has_role_in('district_admin', district)) or (select private.has_role_in('verifier', district))));
create policy ss_read_public on public.safe_spaces for select to anon, authenticated using (status = 'approved');
create policy ss_read_staff on public.safe_spaces for select to authenticated
  using ((select private.mfa_ok()) and ((select private.has_role_in('district_admin', district)) or (select private.has_role_in('verifier', district))));
create policy ss_staff_update on public.safe_spaces for update to authenticated
  using ((select private.mfa_ok()) and ((select private.has_role_in('district_admin', district)) or (select private.has_role_in('verifier', district))))
  with check ((select private.mfa_ok()) and ((select private.has_role_in('district_admin', district)) or (select private.has_role_in('verifier', district))));
create policy ci_read_staff on public.content_items for select to authenticated
  using ((select private.mfa_ok()) and (select private.has_any_role(array['content_editor', 'reviewer', 'publisher', 'super_admin'])));
create policy ci_edit_editor on public.content_items for all to authenticated
  using ((select private.mfa_ok()) and (select private.has_any_role(array['content_editor'])) and status in ('draft', 'in_review'))
  with check ((select private.mfa_ok()) and (select private.has_any_role(array['content_editor'])) and status in ('draft', 'in_review'));
create policy b_read_live on public.bulletins for select to anon, authenticated using (status = 'live');
create policy b_read_staff on public.bulletins for select to authenticated using ((select private.mfa_ok()) and (select private.has_role_in('district_admin', district)));
create policy b_write_staff on public.bulletins for all to authenticated
  using ((select private.mfa_ok()) and (select private.has_role_in('district_admin', district)))
  with check ((select private.mfa_ok()) and (select private.has_role_in('district_admin', district)));
create policy cr_read_moderator on public.crowd_reports for select to authenticated using ((select private.mfa_ok()) and (select private.has_any_role(array['district_admin', 'super_admin'])));
create policy qr_read_staff on public.child_qr_scans for select to authenticated using ((select private.mfa_ok()) and (select private.has_any_role(array['responder', 'super_admin'])));
create policy ur_read_own on public.user_roles for select to authenticated using (user_id = (select auth.uid()));
create policy ur_read_admin on public.user_roles for select to authenticated using ((select private.mfa_ok()) and (select private.has_role_in('super_admin', null)));
-- role grants only through the trusted server (service role) or a super admin with MFA
create policy ur_write_admin on public.user_roles for all to authenticated
  using ((select private.mfa_ok()) and (select private.has_role_in('super_admin', null)))
  with check ((select private.mfa_ok()) and (select private.has_role_in('super_admin', null)) and user_id <> (select auth.uid()));
revoke all on public.user_roles, public.crowd_reports, public.child_qr_scans, public.content_items, public.asha_links from anon;
revoke insert, update, delete on public.roles, public.districts, public.content_packs from anon, authenticated;

/* ───────── approvals: two-person rule that actually holds ───────── */
alter table public.approvals add column if not exists status text not null default 'pending';
alter table public.approvals drop constraint if exists approvals_status_chk;
alter table public.approvals add constraint approvals_status_chk check (status in ('pending', 'approved', 'rejected', 'withdrawn'));
drop policy if exists appr_read on public.approvals;
create policy appr_read_staff on public.approvals for select to authenticated using ((select private.mfa_ok()) and (select private.has_any_role(array['content_editor', 'reviewer', 'publisher', 'district_admin', 'super_admin', 'auditor'])));
create policy appr_request on public.approvals for insert to authenticated
  with check ((select private.mfa_ok()) and requested_by = (select auth.uid()) and approvers = '{}' and status = 'pending'
              and (select private.has_any_role(array['content_editor', 'district_admin', 'super_admin'])));
revoke update, delete on public.approvals from anon, authenticated;
revoke all on public.approvals from anon;

create or replace function public.approve_change(id bigint) returns int
language plpgsql security definer set search_path = '' as $$
declare a public.approvals; me uuid := (select auth.uid()); n int;
begin
  if me is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if not private.mfa_ok() then raise exception 'MFA (aal2) required' using errcode = '42501'; end if;
  if not private.has_any_role(array['reviewer', 'publisher', 'super_admin']) then raise exception 'approver role required' using errcode = '42501'; end if;
  select * into a from public.approvals where approvals.id = approve_change.id for update;
  if not found then raise exception 'no such change'; end if;
  if a.status <> 'pending' then raise exception 'change is %', a.status; end if;
  if a.requested_by = me then raise exception 'cannot approve your own change' using errcode = '42501'; end if;
  if me = any (a.approvers) then raise exception 'already approved'; end if;
  n := coalesce(array_length(a.approvers, 1), 0) + 1;
  update public.approvals set approvers = approvers || me,
    status = case when n >= public.approvals_needed(a.kind) then 'approved' else 'pending' end
  where approvals.id = approve_change.id;
  insert into public.audit_log (actor, action, target) values (me, 'change.approve', a.target);
  return n;
end $$;
revoke execute on function public.approve_change(bigint) from public, anon;
grant execute on function public.approve_change(bigint) to authenticated;

/* ───────── grants for the new tables ───────── */
grant select, insert, update on public.profiles, public.user_preferences to authenticated;
grant select, insert on public.user_consents to authenticated;
grant select on public.devices to authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;
revoke all on public.profiles, public.user_preferences, public.user_consents from anon;
grant all on public.profiles, public.user_preferences, public.user_consents, public.devices, public.push_tokens to service_role;
