-- v8 · encrypted SOS evidence in Storage, forward-only.
-- Evidence is encrypted ON THE PHONE before upload (packages/core/src/evidence.ts): every file has its own random
-- AES-256-GCM key, the file is split into authenticated chunks, and the file key is wrapped (X25519 + HKDF + AES-GCM)
-- only for the woman's own device key — and for anyone she explicitly shares it with. The server stores
-- ciphertext and wrapped keys it cannot open, so a private bucket is NOT the only protection: a database or storage
-- administrator (or the service role) sees only ciphertext. There is deliberately NO staff / admin read policy.
--   bucket  sos-evidence (private, 9 MB per object, octet-stream only)   path  <owner uuid>/<evidence uuid>/c<000001>
--   tables  evidence_keys · evidence_items · evidence_key_wraps (shares: expiring, revocable) · evidence_access_log

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sos-evidence', 'sos-evidence', false, 9437184, array['application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.evidence_keys (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  public_key text not null check (public_key ~ '^[A-Za-z0-9_-]{43}$'),   -- X25519, base64url
  key_id text not null check (key_id ~ '^[A-Za-z0-9_-]{6,32}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.evidence_items (
  id uuid primary key,                                                  -- made on the phone (resumable)
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  incident_id text references public.incidents on delete set null,
  kind text not null check (kind in ('audio', 'photo', 'video', 'note', 'other')),
  size_bytes bigint not null check (size_bytes between 1 and 524288000),
  chunk_size int not null check (chunk_size between 65536 and 8388608),
  chunk_count int not null check (chunk_count between 1 and 10000),
  chunks_uploaded int not null default 0 check (chunks_uploaded >= 0),
  cipher text not null default 'aes-256-gcm/chunked-v1' check (cipher = 'aes-256-gcm/chunked-v1'),
  manifest_sha256 text not null check (manifest_sha256 ~ '^[0-9a-f]{64}$'), -- over every chunk's ciphertext hash
  content_hmac text not null check (content_hmac ~ '^[0-9a-f]{64}$'),       -- duplicate check that reveals nothing
  key_id text not null check (char_length(key_id) <= 32),
  status text not null default 'uploading' check (status in ('uploading', 'complete', 'failed', 'deleted')),
  captured_at timestamptz,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  retention_until timestamptz,
  deleted_at timestamptz,
  check (chunks_uploaded <= chunk_count)
);
-- the same file twice is refused; after she deletes it she may upload it again
create unique index if not exists evidence_items_dedupe on public.evidence_items (owner_id, content_hmac) where status <> 'deleted';
create index if not exists evidence_items_owner_idx on public.evidence_items (owner_id, created_at desc);

create table if not exists public.evidence_key_wraps (
  id uuid primary key default gen_random_uuid(),
  evidence_id uuid not null references public.evidence_items on delete cascade,
  recipient_id uuid not null references auth.users on delete cascade,
  eph_public text not null check (eph_public ~ '^[A-Za-z0-9_-]{43}$'),
  wrapped_key text not null check (char_length(wrapped_key) between 40 and 200),
  key_id text not null check (char_length(key_id) <= 32),
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz,                                   -- required for every share that is not her own copy
  revoked_at timestamptz,
  unique (evidence_id, recipient_id)
);

create table if not exists public.evidence_access_log (
  id bigint generated always as identity primary key,
  evidence_id uuid not null references public.evidence_items on delete cascade,
  actor_id uuid references auth.users on delete set null,
  action text not null check (action in ('upload_started', 'upload_completed', 'download', 'share', 'revoke', 'delete')),
  detail text check (char_length(detail) <= 120),
  at timestamptz not null default now()
);
create index if not exists evidence_access_log_idx on public.evidence_access_log (evidence_id, at);

/* ───────── who may do what ───────── */
create or replace function private.evidence_owner(p_id uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select owner_id from public.evidence_items where id = p_id and status <> 'deleted'
$$;
/** Owner, or a recipient with a live (unexpired, unrevoked) share. Staff and admins: never by role. */
create or replace function private.can_read_evidence(p_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.evidence_items e where e.id = p_id and e.status <> 'deleted' and (
    e.owner_id = (select auth.uid())
    or exists (select 1 from public.evidence_key_wraps w where w.evidence_id = e.id and w.recipient_id = (select auth.uid())
               and w.revoked_at is null and (w.expires_at is null or w.expires_at > now()))))
$$;
/** Storage path check: "<owner>/<evidence id>/<chunk>". Writes: owner, own folder, item still uploading. */
create or replace function private.evidence_object_ok(p_name text, p_write boolean) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare parts text[] := string_to_array(p_name, '/'); v_id uuid;
begin
  if array_length(parts, 1) <> 3 or parts[3] !~ '^c[0-9]{6}$' or parts[2] !~ '^[0-9a-f-]{36}$' then return false; end if;
  v_id := parts[2]::uuid;
  if p_write then
    return parts[1] = (select auth.uid())::text and exists (select 1 from public.evidence_items e where e.id = v_id and e.owner_id = (select auth.uid()) and e.status = 'uploading');
  end if;
  return parts[1] = (select private.evidence_owner(v_id))::text and private.can_read_evidence(v_id);
end $$;
revoke execute on function private.evidence_owner(uuid), private.can_read_evidence(uuid), private.evidence_object_ok(text, boolean) from public, anon;
grant execute on function private.evidence_owner(uuid), private.can_read_evidence(uuid), private.evidence_object_ok(text, boolean) to authenticated, service_role;

drop policy if exists evidence_insert on storage.objects;
create policy evidence_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'sos-evidence' and (select private.evidence_object_ok(name, true)));
drop policy if exists evidence_read on storage.objects;
create policy evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'sos-evidence' and (select private.evidence_object_ok(name, false)));
drop policy if exists evidence_delete on storage.objects;
create policy evidence_delete on storage.objects for delete to authenticated
  using (bucket_id = 'sos-evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- no UPDATE policy: an uploaded chunk can never be overwritten

alter table public.evidence_keys enable row level security;
alter table public.evidence_items enable row level security;
alter table public.evidence_key_wraps enable row level security;
alter table public.evidence_access_log enable row level security;
revoke all on public.evidence_keys, public.evidence_items, public.evidence_key_wraps, public.evidence_access_log from anon, authenticated;
grant select, insert on public.evidence_keys to authenticated;
grant update (public_key, key_id, updated_at) on public.evidence_keys to authenticated;
grant select, insert on public.evidence_items to authenticated; -- no row delete: "deleted" keeps the audit trail
grant update (chunks_uploaded, status, completed_at, retention_until, deleted_at) on public.evidence_items to authenticated;
grant select, insert on public.evidence_key_wraps to authenticated;
grant update (revoked_at) on public.evidence_key_wraps to authenticated;
grant select on public.evidence_access_log to authenticated;
grant all on public.evidence_keys, public.evidence_items, public.evidence_key_wraps, public.evidence_access_log to service_role;

drop policy if exists ek_read on public.evidence_keys;
create policy ek_read on public.evidence_keys for select to authenticated using (
  user_id = (select auth.uid()) or exists (select 1 from public.trusted_contacts c where c.owner_id = (select auth.uid()) and c.contact_user_id = evidence_keys.user_id and c.status = 'active'));
drop policy if exists ek_own on public.evidence_keys;
create policy ek_own on public.evidence_keys for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists ek_own_update on public.evidence_keys;
create policy ek_own_update on public.evidence_keys for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists ei_read on public.evidence_items;
create policy ei_read on public.evidence_items for select to authenticated using ((select private.can_read_evidence(id)) or owner_id = (select auth.uid()));
drop policy if exists ei_insert on public.evidence_items;
create policy ei_insert on public.evidence_items for insert to authenticated with check (
  owner_id = (select auth.uid()) and status = 'uploading' and chunks_uploaded = 0
  and (incident_id is null or exists (select 1 from public.incidents i where i.id = incident_id and i.user_id = (select auth.uid()))));
drop policy if exists ei_update on public.evidence_items;
create policy ei_update on public.evidence_items for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy if exists ew_read on public.evidence_key_wraps;
create policy ew_read on public.evidence_key_wraps for select to authenticated using (
  recipient_id = (select auth.uid()) or (select private.evidence_owner(evidence_id)) = (select auth.uid()));
drop policy if exists ew_insert on public.evidence_key_wraps;
create policy ew_insert on public.evidence_key_wraps for insert to authenticated with check (
  created_by = (select auth.uid()) and (select private.evidence_owner(evidence_id)) = (select auth.uid()) and revoked_at is null and (
    (recipient_id = (select auth.uid()) and expires_at is null)
    or (expires_at is not null and expires_at <= now() + interval '30 days' and exists (
          select 1 from public.trusted_contacts c where c.owner_id = (select auth.uid()) and c.contact_user_id = recipient_id and c.status = 'active'))));
drop policy if exists ew_revoke on public.evidence_key_wraps;
create policy ew_revoke on public.evidence_key_wraps for update to authenticated
  using ((select private.evidence_owner(evidence_id)) = (select auth.uid())) with check ((select private.evidence_owner(evidence_id)) = (select auth.uid()));

drop policy if exists el_read on public.evidence_access_log;
create policy el_read on public.evidence_access_log for select to authenticated using ((select private.evidence_owner(evidence_id)) = (select auth.uid()));

/* ───────── audit: written by triggers and one RPC, never directly by apps ───────── */
create or replace function private.evidence_audit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'evidence_items' then
    if tg_op = 'INSERT' then insert into public.evidence_access_log (evidence_id, actor_id, action) values (new.id, auth.uid(), 'upload_started');
    elsif new.status = 'complete' and old.status <> 'complete' then insert into public.evidence_access_log (evidence_id, actor_id, action) values (new.id, auth.uid(), 'upload_completed');
    elsif new.status = 'deleted' and old.status <> 'deleted' then insert into public.evidence_access_log (evidence_id, actor_id, action) values (new.id, auth.uid(), 'delete');
    end if;
  elsif tg_op = 'INSERT' and new.recipient_id <> new.created_by then
    insert into public.evidence_access_log (evidence_id, actor_id, action, detail) values (new.evidence_id, auth.uid(), 'share', 'until ' || to_char(new.expires_at, 'YYYY-MM-DD HH24:MI'));
  elsif tg_op = 'UPDATE' and new.revoked_at is not null and old.revoked_at is null then
    insert into public.evidence_access_log (evidence_id, actor_id, action) values (new.evidence_id, auth.uid(), 'revoke');
  end if;
  return new;
end $$;
drop trigger if exists evidence_items_audit on public.evidence_items;
create trigger evidence_items_audit after insert or update on public.evidence_items for each row execute function private.evidence_audit();
drop trigger if exists evidence_wraps_audit on public.evidence_key_wraps;
create trigger evidence_wraps_audit after insert or update on public.evidence_key_wraps for each row execute function private.evidence_audit();

/** Opening evidence goes through here: checks access, logs the download, returns her wrapped key + layout. */
create or replace function public.evidence_open(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare e public.evidence_items; w public.evidence_key_wraps;
begin
  if not private.can_read_evidence(p_id) then raise exception 'no access' using errcode = '42501'; end if;
  select * into e from public.evidence_items where id = p_id;
  select * into w from public.evidence_key_wraps where evidence_id = p_id and recipient_id = (select auth.uid()) and revoked_at is null and (expires_at is null or expires_at > now());
  if not found then raise exception 'no key for this user' using errcode = '42501'; end if;
  insert into public.evidence_access_log (evidence_id, actor_id, action) values (p_id, auth.uid(), 'download');
  return jsonb_build_object('owner', e.owner_id, 'chunkCount', e.chunk_count, 'chunkSize', e.chunk_size, 'size', e.size_bytes,
    'manifest', e.manifest_sha256, 'status', e.status, 'wrap', jsonb_build_object('eph', w.eph_public, 'key', w.wrapped_key, 'keyId', w.key_id));
end $$;
revoke execute on function public.evidence_open(uuid) from public, anon;
grant execute on function public.evidence_open(uuid) to authenticated;
revoke execute on function private.evidence_audit() from public, anon, authenticated;
