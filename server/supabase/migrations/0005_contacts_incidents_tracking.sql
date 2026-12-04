-- v4 · 2/5 — trusted contacts, incident ownership + event timeline, tracking links, contact responses,
-- check-ins and escalation records. Reconciles with 0001: `incidents`, `incident_locations` and
-- `acknowledgements` are extended (no duplicate incident_acknowledgements table — see docs/DATABASE_SCHEMA.md).
--
-- Who can see an incident:
--   the woman who raised it (user_id) · her ACTIVE trusted contacts who have an account, while it is open and
--   for 1 h after it closes · responders / OSC workers of that district and super admins, with MFA ·
--   anyone holding an unexpired tracking link, but only through the `track` Edge Function (no direct reads).
-- Writes from phones go through the `sos` Edge Function, which calls public.sos_ingest() as service_role.

/* ───────── trusted contacts ───────── */
create table if not exists public.trusted_contacts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  relation text check (char_length(relation) <= 40),
  priority smallint not null check (priority between 1 and 10),
  share_live_location boolean not null default true,
  contact_user_id uuid references auth.users on delete set null,
  status text not null default 'pending' check (status in ('pending', 'active', 'declined', 'removed')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, phone_e164)
);
create index if not exists trusted_contacts_owner_idx on public.trusted_contacts (owner_id, priority);
create index if not exists trusted_contacts_contact_user_idx on public.trusted_contacts (contact_user_id) where contact_user_id is not null;
alter table public.trusted_contacts enable row level security;
create trigger trusted_contacts_touch before update on public.trusted_contacts for each row execute function private.touch_updated_at();
create policy tc_owner_all on public.trusted_contacts for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
-- a contact sees that someone added them (to accept or decline), nothing else of the owner's list
create policy tc_contact_read on public.trusted_contacts for select to authenticated using ((select auth.uid()) = contact_user_id);
-- the owner may not link an arbitrary account: contact_user_id is set only by accept_contact_invitation()
revoke insert, update on public.trusted_contacts from authenticated;
grant insert (owner_id, name, phone_e164, relation, priority, share_live_location, is_demo) on public.trusted_contacts to authenticated;
grant update (name, phone_e164, relation, priority, share_live_location) on public.trusted_contacts to authenticated;

create table if not exists public.contact_invitations (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.trusted_contacts on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create index if not exists contact_invitations_contact_idx on public.contact_invitations (contact_id);
alter table public.contact_invitations enable row level security;
create policy ci_owner_read on public.contact_invitations for select to authenticated
  using (exists (select 1 from public.trusted_contacts c where c.id = contact_id and c.owner_id = (select auth.uid())));
create policy ci_owner_insert on public.contact_invitations for insert to authenticated
  with check (accepted_at is null and accepted_by is null and expires_at <= now() + interval '14 days'
              and exists (select 1 from public.trusted_contacts c where c.id = contact_id and c.owner_id = (select auth.uid())));

-- The invited person, signed in, redeems the token from the invite link.
create or replace function public.accept_contact_invitation(p_token text, p_accept boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); inv public.contact_invitations; c public.trusted_contacts;
begin
  if me is null then raise exception 'sign in required' using errcode = '42501'; end if;
  select * into inv from public.contact_invitations
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update;
  if not found or inv.accepted_at is not null or inv.expires_at < now() then raise exception 'invitation invalid or expired' using errcode = '22023'; end if;
  select * into c from public.trusted_contacts where id = inv.contact_id;
  if c.owner_id = me then raise exception 'cannot accept your own invitation' using errcode = '42501'; end if;
  update public.contact_invitations set accepted_at = now(), accepted_by = me where id = inv.id;
  update public.trusted_contacts set contact_user_id = case when p_accept then me end, status = case when p_accept then 'active' else 'declined' end where id = c.id;
  return c.id;
end $$;
revoke execute on function public.accept_contact_invitation(text, boolean) from public, anon;
grant execute on function public.accept_contact_invitation(text, boolean) to authenticated;

/* ───────── incidents (0001 table, extended) ───────── */
alter table public.incidents
  add column if not exists user_id uuid references auth.users on delete set null,
  add column if not exists device_id uuid references public.devices on delete set null,
  add column if not exists phase text,
  add column if not exists client_started_at timestamptz,
  add column if not exists last_lat double precision,
  add column if not exists last_lng double precision,
  add column if not exists last_acc real,
  add column if not exists last_fix_at timestamptz,
  add column if not exists ack_status text not null default 'none',
  add column if not exists updated_at timestamptz not null default now();
alter table public.incidents drop constraint if exists incidents_phase_chk;
alter table public.incidents add constraint incidents_phase_chk check (phase is null or phase in ('countdown', 'checkin', 'active', 'resolved', 'cancelled', 'dismissed'));
alter table public.incidents drop constraint if exists incidents_ack_chk;
alter table public.incidents add constraint incidents_ack_chk check (ack_status in ('none', 'acknowledged', 'on_my_way', 'contacting_services'));
alter table public.incidents drop constraint if exists incidents_lat_chk;
alter table public.incidents add constraint incidents_lat_chk check ((last_lat is null or last_lat between -90 and 90) and (last_lng is null or last_lng between -180 and 180));
create index if not exists incidents_user_idx on public.incidents (user_id) where user_id is not null;
create index if not exists incidents_device_idx on public.incidents (device_id);
create index if not exists incidents_district_status_idx on public.incidents (district, status, created_at desc);
drop trigger if exists incidents_touch on public.incidents;
create trigger incidents_touch before update on public.incidents for each row execute function private.touch_updated_at();

alter table public.incident_locations add column if not exists fix_at timestamptz, add column if not exists src text;
alter table public.incident_locations alter column incident_id set not null;
alter table public.incident_locations drop constraint if exists incident_locations_range_chk;
alter table public.incident_locations add constraint incident_locations_range_chk check (lat between -90 and 90 and lng between -180 and 180);
create unique index if not exists incident_locations_dedup on public.incident_locations (incident_id, fix_at) where fix_at is not null;
create index if not exists incident_locations_incident_at_idx on public.incident_locations (incident_id, at desc);

create table if not exists public.incident_events (
  id bigint generated always as identity primary key,
  incident_id text not null references public.incidents on delete cascade,
  client_event_id text not null check (char_length(client_event_id) <= 80),
  at timestamptz not null,
  kind text not null check (kind in ('info', 'ok', 'warn', 'bad', 'plan')),
  origin text not null check (origin in ('user', 'sensor', 'system', 'contact', 'watch', 'backend', 'llm')),
  text text not null check (char_length(text) <= 500),
  created_at timestamptz not null default now(),
  unique (incident_id, client_event_id)
);
create index if not exists incident_events_incident_at_idx on public.incident_events (incident_id, at);
alter table public.incident_events enable row level security;

/* ───────── contact responses (0001 `acknowledgements`, extended) ───────── */
alter table public.acknowledgements
  add column if not exists response text not null default 'acknowledged',
  add column if not exists contact_id uuid references public.trusted_contacts on delete set null,
  add column if not exists responder_id uuid references auth.users on delete set null,
  add column if not exists note text;
alter table public.acknowledgements alter column incident_id set not null;
alter table public.acknowledgements drop constraint if exists acknowledgements_response_chk;
alter table public.acknowledgements add constraint acknowledgements_response_chk check (response in ('acknowledged', 'on_my_way', 'contacting_services', 'cannot_help', 'need_info'));
alter table public.acknowledgements drop constraint if exists acknowledgements_note_len;
alter table public.acknowledgements add constraint acknowledgements_note_len check (note is null or char_length(note) <= 280);
create index if not exists acknowledgements_incident_idx on public.acknowledgements (incident_id, at);

/* ───────── tracking links: unguessable, hashed, expiring, revocable ───────── */
create table if not exists public.tracking_links (
  id uuid primary key default gen_random_uuid(),
  incident_id text not null references public.incidents on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  contact_id uuid references public.trusted_contacts on delete set null,
  contact_name text check (char_length(contact_name) <= 80),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  view_count int not null default 0,
  last_viewed_at timestamptz,
  check (expires_at > created_at and expires_at <= created_at + interval '72 hours')
);
create index if not exists tracking_links_incident_idx on public.tracking_links (incident_id);
alter table public.tracking_links enable row level security;

/* ───────── check-ins and escalation records ───────── */
create table if not exists public.check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  incident_id text references public.incidents on delete set null,
  kind text not null check (kind in ('walk', 'arrival', 'manual', 'sound', 'fall')),
  due_at timestamptz not null,
  answered_at timestamptz,
  status text not null default 'scheduled' check (status in ('scheduled', 'ok', 'missed', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists check_ins_user_idx on public.check_ins (user_id, due_at desc);
alter table public.check_ins enable row level security;
create policy checkins_own_all on public.check_ins for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.escalation_records (
  id bigint generated always as identity primary key,
  incident_id text not null references public.incidents on delete cascade,
  step smallint not null check (step between 0 and 20),
  target_kind text not null check (target_kind in ('contact', 'emergency')),
  contact_id uuid references public.trusted_contacts on delete set null,
  channel text not null check (channel in ('sms_composer', 'server_sms', 'push', 'call', 'whatsapp')),
  -- honest delivery states: "composer_opened" is NOT "sent"; "delivered" only on a provider receipt
  status text not null check (status in ('prepared', 'queued', 'composer_opened', 'sent', 'delivered', 'failed', 'simulated')),
  provider_ref text check (char_length(provider_ref) <= 120),
  detail text check (char_length(detail) <= 280),
  client_ref text check (char_length(client_ref) <= 80),
  at timestamptz not null default now(),
  unique (incident_id, client_ref)
);
create index if not exists escalation_records_incident_idx on public.escalation_records (incident_id, at);
alter table public.escalation_records enable row level security;

/* ───────── who may see an incident ───────── */
create or replace function private.can_view_incident(p_incident text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.incidents i
    where i.id = p_incident and (
      (i.user_id is not null and i.user_id = (select auth.uid()))
      or (i.user_id is not null and (i.closed_at is null or i.closed_at > now() - interval '1 hour') and exists (
            select 1 from public.trusted_contacts c
            where c.owner_id = i.user_id and c.contact_user_id = (select auth.uid()) and c.status = 'active' and c.share_live_location))
      or (private.mfa_ok() and (private.has_role_in('responder', i.district) or private.has_role_in('osc_worker', i.district) or private.has_role_in('super_admin', null)))
    ))
$$;
create or replace function private.is_incident_staff(p_district text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.mfa_ok() and (private.has_role_in('responder', p_district) or private.has_role_in('osc_worker', p_district) or private.has_role_in('super_admin', null))
$$;
revoke execute on function private.can_view_incident(text), private.is_incident_staff(text) from public, anon;
grant execute on function private.can_view_incident(text), private.is_incident_staff(text) to authenticated, service_role;

create policy inc_view on public.incidents for select to authenticated using ((select private.can_view_incident(id)));
-- staff change only the workflow columns (column privileges below); the woman changes her incident via `sos`
create policy inc_staff_update on public.incidents for update to authenticated
  using ((select private.is_incident_staff(district))) with check ((select private.is_incident_staff(district)));
revoke insert, update, delete on public.incidents from anon, authenticated;
grant update (status, assigned_to, outcome) on public.incidents to authenticated;
revoke all on public.incidents, public.incident_locations, public.acknowledgements, public.incident_events, public.tracking_links, public.escalation_records, public.check_ins, public.trusted_contacts, public.contact_invitations from anon;

drop policy if exists loc_read on public.incident_locations;
drop policy if exists ack_read on public.acknowledgements;
create policy loc_view on public.incident_locations for select to authenticated using ((select private.can_view_incident(incident_id)));
create policy ack_view on public.acknowledgements for select to authenticated using ((select private.can_view_incident(incident_id)));
create policy events_view on public.incident_events for select to authenticated using ((select private.can_view_incident(incident_id)));
create policy esc_view on public.escalation_records for select to authenticated using ((select private.can_view_incident(incident_id)));
create policy links_owner on public.tracking_links for select to authenticated
  using (exists (select 1 from public.incidents i where i.id = incident_id and i.user_id = (select auth.uid())));
create policy links_owner_revoke on public.tracking_links for update to authenticated
  using (exists (select 1 from public.incidents i where i.id = incident_id and i.user_id = (select auth.uid())))
  with check (exists (select 1 from public.incidents i where i.id = incident_id and i.user_id = (select auth.uid())));
revoke insert, update, delete on public.incident_locations, public.acknowledgements, public.incident_events, public.escalation_records, public.tracking_links from authenticated;
grant select on public.incident_locations, public.acknowledgements, public.incident_events, public.escalation_records, public.tracking_links, public.incidents to authenticated;
grant update (revoked_at) on public.tracking_links to authenticated;
grant select, delete on public.trusted_contacts to authenticated;
grant select, insert on public.contact_invitations to authenticated;
grant select, insert, update, delete on public.check_ins to authenticated;

/* ───────── server-side SOS ingest (called only by the `sos` Edge Function as service_role) ───────── */
-- Rough district from coordinates (pilot districts only); NULL elsewhere so no district sees it by mistake.
create or replace function private.district_for(lat double precision, lng double precision) returns text
language sql immutable set search_path = '' as $$
  select case
    when lat is null or lng is null then null
    when lat between 17.60 and 17.95 and lng between 83.05 and 83.45 then 'vsp'
    when lat between 17.30 and 17.75 and lng between 82.55 and 83.05 then 'akp'
    when lat between 17.80 and 18.60 and lng between 81.90 and 83.05 then 'asr'
    else null end
$$;

create or replace function public.sos_ingest(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  dev_id uuid; dev public.devices; secret_hash text; inc public.incidents; created boolean := false;
  fix jsonb; ev jsonb; uid uuid := nullif(p ->> 'userId', '')::uuid; d text;
begin
  -- 1. device credential: "<uuid>.<secret>"; the secret must be at least 32 characters
  begin dev_id := split_part(p ->> 'deviceToken', '.', 1)::uuid; exception when others then raise exception 'device token malformed' using errcode = '22023'; end;
  if char_length(split_part(p ->> 'deviceToken', '.', 2)) < 32 then raise exception 'device token malformed' using errcode = '22023'; end if;
  secret_hash := encode(extensions.digest(split_part(p ->> 'deviceToken', '.', 2), 'sha256'), 'hex');
  select * into dev from public.devices where id = dev_id;
  if not found then
    insert into public.devices (id, user_id, secret_hash, platform, app_version, is_demo)
      values (dev_id, uid, secret_hash, coalesce(nullif(p ->> 'platform', ''), 'ios'), left(p ->> 'appVersion', 32), coalesce((p ->> 'demo')::boolean, true))
      returning * into dev;
  elsif dev.secret_hash <> secret_hash or dev.revoked_at is not null then
    raise exception 'device not authorised' using errcode = '42501';
  else
    update public.devices set last_seen_at = now(), user_id = coalesce(dev.user_id, uid) where id = dev_id;
  end if;

  -- 2. incident: created by this device, or refused
  if char_length(coalesce(p ->> 'incidentId', '')) not between 6 and 64 then raise exception 'incident id missing' using errcode = '22023'; end if;
  select * into inc from public.incidents where id = p ->> 'incidentId' for update;
  fix := p -> 'location';
  d := private.district_for((fix ->> 'lat')::double precision, (fix ->> 'lng')::double precision);
  if not found then
    insert into public.incidents (id, device_token, device_id, user_id, district, kind, source, silent, duress, phase, battery, network, demo, client_started_at, status)
    values (p ->> 'incidentId', 'device:' || dev_id::text, dev_id, coalesce(uid, dev.user_id), d,
            case when p ->> 'kind' = 'medical' then 'medical' else 'safety' end, left(p ->> 'source', 32),
            coalesce((p ->> 'silent')::boolean, false), coalesce((p ->> 'duress')::boolean, false), coalesce(nullif(p ->> 'phase', ''), 'active'),
            (p ->> 'battery')::real, left(p ->> 'network', 16),
            -- demo can never be switched off later: a demo SOS stays a demo SOS
            coalesce((p ->> 'demo')::boolean, true) or dev.is_demo,
            to_timestamp(nullif(p ->> 'startedAt', '')::double precision / 1000), 'new')
    returning * into inc;
    created := true;
  elsif inc.device_id is distinct from dev_id then
    raise exception 'incident belongs to another device' using errcode = '42501';
  else
    update public.incidents set
      phase = coalesce(nullif(p ->> 'phase', ''), phase),
      silent = silent or coalesce((p ->> 'silent')::boolean, false),
      duress = duress or coalesce((p ->> 'duress')::boolean, false),
      battery = coalesce((p ->> 'battery')::real, battery),
      network = coalesce(left(p ->> 'network', 16), network),
      district = coalesce(district, d),
      closed_at = case when p ->> 'phase' in ('resolved', 'cancelled', 'dismissed') then coalesce(closed_at, now()) else closed_at end,
      status = case when p ->> 'phase' = 'resolved' and status not in ('resolved', 'false_alarm') then 'resolved'
                    when p ->> 'phase' = 'cancelled' and status = 'new' then 'cancelled' else status end
    where id = inc.id returning * into inc;
  end if;

  -- 3. locations (deduplicated by the fix time) and timeline events (deduplicated by the client event id)
  for fix in select * from jsonb_array_elements(coalesce(p -> 'trail', case when p ? 'location' then jsonb_build_array(p -> 'location') else '[]'::jsonb end)) loop
    continue when (fix ->> 'lat') is null or (fix ->> 'lng') is null;
    insert into public.incident_locations (incident_id, lat, lng, acc, fix_at, src)
      values (inc.id, (fix ->> 'lat')::double precision, (fix ->> 'lng')::double precision, (fix ->> 'acc')::real,
              coalesce(to_timestamp(nullif(fix ->> 't', '')::double precision / 1000), now()), left(fix ->> 'src', 16))
      on conflict (incident_id, fix_at) where fix_at is not null do nothing;
  end loop;
  update public.incidents i set last_lat = l.lat, last_lng = l.lng, last_acc = l.acc, last_fix_at = l.fix_at
    from (select lat, lng, acc, fix_at from public.incident_locations where incident_id = inc.id order by fix_at desc nulls last limit 1) l
    where i.id = inc.id;
  for ev in select * from jsonb_array_elements(coalesce(p -> 'events', '[]'::jsonb)) loop
    insert into public.incident_events (incident_id, client_event_id, at, kind, origin, text)
      values (inc.id, left(ev ->> 'id', 80), coalesce(to_timestamp(nullif(ev ->> 't', '')::double precision / 1000), now()),
              case when ev ->> 'kind' in ('info', 'ok', 'warn', 'bad', 'plan') then ev ->> 'kind' else 'info' end,
              case when ev ->> 'origin' in ('user', 'sensor', 'system', 'contact', 'watch', 'backend', 'llm') then ev ->> 'origin' else 'system' end,
              left(coalesce(ev ->> 'text', ''), 500))
      on conflict (incident_id, client_event_id) do nothing;
  end loop;
  -- 4. what the phone did per escalation step (honest states, e.g. composer_opened ≠ sent)
  for ev in select * from jsonb_array_elements(coalesce(p -> 'escalations', '[]'::jsonb)) loop
    continue when ev ->> 'status' not in ('prepared', 'queued', 'composer_opened', 'sent', 'delivered', 'failed', 'simulated')
               or ev ->> 'channel' not in ('sms_composer', 'server_sms', 'push', 'call', 'whatsapp');
    insert into public.escalation_records (incident_id, step, target_kind, channel, status, detail, client_ref, at)
      values (inc.id, least(greatest(coalesce((ev ->> 'step')::int, 0), 0), 20), case when ev ->> 'target' = 'emergency' then 'emergency' else 'contact' end,
              ev ->> 'channel', ev ->> 'status', left(ev ->> 'detail', 280), left(ev ->> 'id', 80),
              coalesce(to_timestamp(nullif(ev ->> 't', '')::double precision / 1000), now()))
      on conflict (incident_id, client_ref) do update set status = excluded.status, detail = excluded.detail, at = excluded.at;
  end loop;
  return jsonb_build_object('incidentId', inc.id, 'created', created, 'district', inc.district, 'demo', inc.demo, 'deviceId', dev_id, 'ackStatus', inc.ack_status);
end $$;
revoke execute on function public.sos_ingest(jsonb) from public, anon, authenticated;
grant execute on function public.sos_ingest(jsonb) to service_role;

-- A link for one contact (or a general one). The Edge Function makes the random token; only its hash is kept.
create or replace function public.tracking_link_create(p_incident text, p_token_hash text, p_contact uuid, p_contact_name text, p_ttl_minutes int default 720) returns uuid
language sql security definer set search_path = '' as $$
  insert into public.tracking_links (incident_id, token_hash, contact_id, contact_name, expires_at)
  values (p_incident, p_token_hash, p_contact, left(p_contact_name, 80), now() + make_interval(mins => least(greatest(p_ttl_minutes, 5), 4320)))
  returning id
$$;
revoke execute on function public.tracking_link_create(text, text, uuid, text, int) from public, anon, authenticated;
grant execute on function public.tracking_link_create(text, text, uuid, text, int) to service_role;

-- What a tracking link may show. Never: duress flag, device, phone numbers, medical line unless she consented.
create or replace function public.tracking_payload(p_token_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.tracking_links; i public.incidents; first_name text; med text;
begin
  select * into l from public.tracking_links where token_hash = p_token_hash;
  if not found or l.revoked_at is not null then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if l.expires_at < now() then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;
  update public.tracking_links set view_count = view_count + 1, last_viewed_at = now() where id = l.id;
  select * into i from public.incidents where id = l.incident_id;
  select split_part(nullif(pr.name, ''), ' ', 1) into first_name from public.profiles pr where pr.id = i.user_id;
  if i.user_id is not null and private.has_consent(i.user_id, 'medical_sharing') then med := i.medical; end if;
  return jsonb_build_object(
    'ok', true, 'incidentId', i.id, 'name', coalesce(first_name, 'Your contact'), 'kind', i.kind, 'demo', i.demo,
    -- a duress "cancel" is reported by the phone as still active, so this never reveals it
    'phase', coalesce(i.phase, 'active'), 'status', i.status, 'ackStatus', i.ack_status,
    'startedAt', coalesce(i.client_started_at, i.created_at), 'closedAt', i.closed_at, 'expiresAt', l.expires_at,
    'forContact', l.contact_name, 'medical', med,
    'last', case when i.last_lat is null then null else jsonb_build_object('lat', i.last_lat, 'lng', i.last_lng, 'acc', i.last_acc, 'at', i.last_fix_at) end,
    'trail', coalesce((select jsonb_agg(jsonb_build_object('lat', t.lat, 'lng', t.lng, 'acc', t.acc, 'at', t.fix_at) order by t.fix_at)
                       from (select lat, lng, acc, fix_at from public.incident_locations where incident_id = i.id order by fix_at desc nulls last limit 120) t), '[]'::jsonb),
    'responses', coalesce((select jsonb_agg(jsonb_build_object('by', a.by_name, 'response', a.response, 'at', a.at) order by a.at)
                           from public.acknowledgements a where a.incident_id = i.id), '[]'::jsonb));
end $$;
revoke execute on function public.tracking_payload(text) from public, anon, authenticated;
grant execute on function public.tracking_payload(text) to service_role;

-- A contact answers from the tracking page. Stops escalation only for "on my way" / "contacting services".
create or replace function public.contact_respond(p_token_hash text, p_response text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.tracking_links; i public.incidents; who text;
begin
  if p_response not in ('on_my_way', 'contacting_services', 'cannot_help', 'need_info') then raise exception 'unknown response' using errcode = '22023'; end if;
  select * into l from public.tracking_links where token_hash = p_token_hash;
  if not found or l.revoked_at is not null or l.expires_at < now() then raise exception 'link invalid or expired' using errcode = '42501'; end if;
  select * into i from public.incidents where id = l.incident_id for update;
  if i.closed_at is not null then raise exception 'incident already closed' using errcode = '22023'; end if;
  who := coalesce(l.contact_name, 'A trusted contact');
  insert into public.acknowledgements (incident_id, by_name, via, response, contact_id, note) values (i.id, who, 'contact', p_response, l.contact_id, left(p_note, 280));
  if p_response in ('on_my_way', 'contacting_services') then
    update public.incidents set ack_status = p_response, status = case when status = 'new' then 'acknowledged' else status end where id = i.id;
  end if;
  insert into public.incident_events (incident_id, client_event_id, at, kind, origin, text)
    values (i.id, 'srv-ack-' || gen_random_uuid()::text, now(), case when p_response in ('on_my_way', 'contacting_services') then 'ok' else 'warn' end, 'contact',
            who || ': ' || case p_response when 'on_my_way' then 'I am on my way' when 'contacting_services' then 'I am contacting emergency services'
                                           when 'cannot_help' then 'I cannot help right now' else 'I need more information' end);
  return jsonb_build_object('ok', true, 'stopsEscalation', p_response in ('on_my_way', 'contacting_services'));
end $$;
revoke execute on function public.contact_respond(text, text, text) from public, anon, authenticated;
grant execute on function public.contact_respond(text, text, text) to service_role;

grant all on public.trusted_contacts, public.contact_invitations, public.incident_events, public.tracking_links, public.check_ins, public.escalation_records to service_role;
