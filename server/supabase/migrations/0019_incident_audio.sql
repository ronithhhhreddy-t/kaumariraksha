-- v10 · SOS audio for the control room, forward-only.
-- Different from evidence_items (0014), which is HER vault copy that no staff member can read. A row here exists only
-- when she switched on "Send SOS audio to the support team" on her phone. Each 15-second clip is encrypted on the phone
-- to the `evidence` Edge Function's X25519 public key; storage and database hold ciphertext and a wrapped key only.
--   write   Edge Function only, with the credential of the device that owns the incident
--   listen  Edge Function only: responder role for the incident's district + two-step sign-in + a written reason;
--           incident_audio_open() records the reason in the hash-chained audit log BEFORE the audio is decrypted
--   keep    90 days; the function deletes expired clips (object, then row) whenever a new clip arrives
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('incident-audio', 'incident-audio', false, 3145728, array['application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table public.incident_audio (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{6,64}$'),              -- made on the phone, so a retry is recognised
  incident_id text not null references public.incidents on delete cascade,
  recorded_at timestamptz not null,
  size_bytes int not null check (size_bytes between 1 and 3000000),
  mime text not null default 'audio/mp4' check (mime in ('audio/mp4')),
  plain_sha256 text not null check (plain_sha256 ~ '^[0-9a-f]{64}$'),    -- the hash the phone took when it recorded
  manifest_sha256 text not null check (manifest_sha256 ~ '^[0-9a-f]{64}$'),
  eph_public text not null check (eph_public ~ '^[A-Za-z0-9_-]{43}$'),
  wrapped_key text not null check (char_length(wrapped_key) between 40 and 200),
  received_at timestamptz not null default now(),
  retention_until timestamptz not null default now() + interval '90 days'
);
create index incident_audio_incident_idx on public.incident_audio (incident_id, recorded_at);
create index incident_audio_retention_idx on public.incident_audio (retention_until);
alter table public.incident_audio enable row level security;

/* who may listen: a responder for this district (or one without a district), signed in with two steps */
create or replace function private.can_hear_incident(p_incident text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.mfa_ok() and exists (select 1 from public.incidents i where i.id = p_incident and private.has_role_in('responder', i.district))
$$;
revoke execute on function private.can_hear_incident(text) from public, anon;
grant execute on function private.can_hear_incident(text) to authenticated, service_role;

-- staff see THAT clips exist (time, size), never the key material; she sees the same about her own SOS
revoke all on public.incident_audio from anon, authenticated;
grant select (id, incident_id, recorded_at, size_bytes, mime, plain_sha256, received_at, retention_until) on public.incident_audio to authenticated;
create policy audio_view on public.incident_audio for select to authenticated using (
  (select private.can_hear_incident(incident_id))
  or exists (select 1 from public.incidents i where i.id = incident_id and i.user_id is not null and i.user_id = (select auth.uid())));

/* step 1 of an upload: does this device own this incident? Returns 'new', 'stored' (a retry) or 'unknown' (SOS not here yet) */
create or replace function public.incident_audio_check(p_device_token text, p_incident text, p_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare dev_id uuid; inc public.incidents; n int;
begin
  begin dev_id := split_part(p_device_token, '.', 1)::uuid; exception when others then raise exception 'device token malformed' using errcode = '22023'; end;
  perform 1 from public.devices where id = dev_id and revoked_at is null
    and secret_hash = encode(extensions.digest(split_part(p_device_token, '.', 2), 'sha256'), 'hex');
  if not found then
    perform 1 from public.devices where id = dev_id;
    if found then raise exception 'device not authorised' using errcode = '42501'; end if;
    return 'unknown';
  end if;
  select * into inc from public.incidents where id = p_incident;
  if not found then return 'unknown'; end if;
  if inc.device_id is distinct from dev_id then raise exception 'incident belongs to another device' using errcode = '42501'; end if;
  perform 1 from public.incident_audio where id = p_id and incident_id = p_incident;
  if found then return 'stored'; end if;
  perform 1 from public.incident_audio where id = p_id;
  if found then raise exception 'clip id already used' using errcode = '42501'; end if;
  select count(*) into n from public.incident_audio where incident_id = p_incident;
  if n >= 1500 then raise exception 'too many clips' using errcode = '54000'; end if; -- about 6 hours
  return 'new';
end $$;

/* step 2, after the ciphertext is in storage */
create or replace function public.incident_audio_add(p jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.incident_audio (id, incident_id, recorded_at, size_bytes, mime, plain_sha256, manifest_sha256, eph_public, wrapped_key)
  values (p ->> 'id', p ->> 'incidentId', to_timestamp((p ->> 'at')::double precision / 1000), (p ->> 'size')::int, p ->> 'mime', p ->> 'sha256', p ->> 'manifest', p ->> 'eph', p ->> 'key')
  on conflict (id) do nothing;
  insert into public.incident_events (incident_id, client_event_id, at, kind, origin, text)
  values (p ->> 'incidentId', 'srv-audio-' || (p ->> 'id'), now(), 'ok', 'system', 'Audio clip received')
  on conflict do nothing;
$$;

/* a responder presses play: checks the role AS THE CALLER, writes the audit row, returns what the function needs */
create or replace function public.incident_audio_open(p_id text, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.incident_audio;
begin
  if (select auth.uid()) is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 8 then raise exception 'a reason is required' using errcode = '22023'; end if;
  select * into a from public.incident_audio where id = p_id and retention_until > now();
  if not found or not private.can_hear_incident(a.incident_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.audit_log (actor, role, action, target, reason)
    values ((select auth.uid()), 'responder', 'incident.audio_play', a.incident_id || '/' || a.id, left(btrim(p_reason), 300));
  return jsonb_build_object('id', a.id, 'incidentId', a.incident_id, 'mime', a.mime, 'manifest', a.manifest_sha256, 'sha256', a.plain_sha256);
end $$;
revoke execute on function public.incident_audio_check(text, text, text), public.incident_audio_add(jsonb), public.incident_audio_open(text, text) from public, anon, authenticated;
grant execute on function public.incident_audio_check(text, text, text), public.incident_audio_add(jsonb) to service_role;
grant execute on function public.incident_audio_open(text, text) to authenticated;

/* expired clips: the Edge Function deletes the objects first, then the rows (a row is the only pointer to an object) */
create or replace function public.incident_audio_expired(p_limit int default 100) returns table (id text, incident_id text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.incident_id from public.incident_audio a where a.retention_until < now() order by a.retention_until limit least(p_limit, 500)
$$;
revoke execute on function public.incident_audio_expired(int) from public, anon, authenticated;
grant execute on function public.incident_audio_expired(int) to service_role;
