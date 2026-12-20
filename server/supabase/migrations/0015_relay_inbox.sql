-- v8 · offline SOS relay inbox (Bluetooth relay, packages/core/src/relay.ts), forward-only.
-- 1. devices.relay_public_key: the phone registers its Ed25519 relay signing key WHILE ONLINE, proving it holds the
--    device credential (same "<uuid>.<secret>" check as sos_ingest). The server trusts only this registered key,
--    never the key inside a relayed packet.
-- 2. relay_packets: replay list + audit (packet id, device, incident, hops, when). No location stored here.
-- 3. relay_ingest (service role only, called by the relay-inbox Edge Function after signature + decryption):
--    creates or updates THAT device's incident (source 'ble_relay'); a packet can never touch another device's SOS.

alter table public.devices add column if not exists relay_public_key text check (relay_public_key ~ '^[A-Za-z0-9_-]{43}$');

create table if not exists public.relay_packets (
  packet_id text primary key check (char_length(packet_id) between 8 and 64),
  device_id uuid not null references public.devices on delete cascade,
  incident_id text references public.incidents on delete set null,
  hops smallint not null check (hops between 0 and 10),
  received_at timestamptz not null default now()
);
create index if not exists relay_packets_device_idx on public.relay_packets (device_id, received_at desc);
alter table public.relay_packets enable row level security;
revoke all on public.relay_packets from anon, authenticated;
grant all on public.relay_packets to service_role;

/** The phone, online, registers (or rotates) its relay signing key. Auth = its device credential. */
create or replace function public.register_relay_key(p_device_token text, p_public_key text, p_platform text default 'ios') returns boolean
language plpgsql security definer set search_path = '' as $$
declare dev_id uuid; dev public.devices; h text;
begin
  begin dev_id := split_part(p_device_token, '.', 1)::uuid; exception when others then raise exception 'device token malformed' using errcode = '22023'; end;
  if char_length(split_part(p_device_token, '.', 2)) < 32 then raise exception 'device token malformed' using errcode = '22023'; end if;
  if p_public_key !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'bad key' using errcode = '22023'; end if;
  -- callable without an account, so it is rate limited per caller address and per device
  if not public.rate_limit_hit('relaykey:ip:' || coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), 'none'), 20, 3600)
     or not public.rate_limit_hit('relaykey:dev:' || dev_id::text, 6, 3600) then
    raise exception 'rate limited' using errcode = '54000';
  end if;
  h := encode(extensions.digest(split_part(p_device_token, '.', 2), 'sha256'), 'hex');
  select * into dev from public.devices where id = dev_id;
  if not found then
    insert into public.devices (id, user_id, secret_hash, platform, is_demo, relay_public_key)
      values (dev_id, auth.uid(), h, case when p_platform in ('ios', 'android') then p_platform else 'ios' end, true, p_public_key);
  elsif dev.secret_hash <> h or dev.revoked_at is not null then
    raise exception 'device not authorised' using errcode = '42501';
  else
    update public.devices set relay_public_key = p_public_key, last_seen_at = now(), user_id = coalesce(user_id, auth.uid()) where id = dev_id;
  end if;
  return true;
end $$;
revoke execute on function public.register_relay_key(text, text, text) from public;
grant execute on function public.register_relay_key(text, text, text) to anon, authenticated, service_role;

/** Server side of the relay inbox: the Edge Function only calls this after it verified the signature with
 *  relay_key_for() and decrypted the packet. Returns {ok, duplicate, incidentId, created}. */
create or replace function public.relay_key_for(p_device uuid) returns text language sql stable security definer set search_path = '' as $$
  select relay_public_key from public.devices where id = p_device and revoked_at is null
$$;
create or replace function public.relay_ingest(p_packet_id text, p_device uuid, p_hops int, p_sos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare dev public.devices; inc public.incidents; created boolean := false; n int; at timestamptz;
begin
  select * into dev from public.devices where id = p_device and revoked_at is null;
  if not found then raise exception 'unknown device' using errcode = '42501'; end if;
  insert into public.relay_packets (packet_id, device_id, hops) values (p_packet_id, p_device, least(greatest(p_hops, 0), 10)) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', true, 'duplicate', true); end if;
  if char_length(coalesce(p_sos ->> 'incidentId', '')) not between 6 and 64 then raise exception 'incident id missing' using errcode = '22023'; end if;
  at := to_timestamp(nullif(p_sos ->> 't', '')::double precision / 1000);
  select * into inc from public.incidents where id = p_sos ->> 'incidentId' for update;
  if not found then
    insert into public.incidents (id, device_token, device_id, user_id, district, kind, source, silent, phase, battery, network, demo, client_started_at, status)
    values (p_sos ->> 'incidentId', 'device:' || p_device::text, p_device, dev.user_id,
            private.district_for((p_sos ->> 'lat')::double precision, (p_sos ->> 'lng')::double precision),
            case when p_sos ->> 'kind' = 'medical' then 'medical' else 'safety' end, 'ble_relay',
            coalesce((p_sos ->> 'silent')::boolean, false), 'active', (p_sos ->> 'battery')::real, 'ble_relay', dev.is_demo, at, 'new')
    returning * into inc;
    created := true;
  elsif inc.device_id is distinct from p_device then
    raise exception 'incident belongs to another device' using errcode = '42501';
  end if;
  update public.relay_packets set incident_id = inc.id where packet_id = p_packet_id;
  if (p_sos ->> 'lat') is not null and (p_sos ->> 'lng') is not null then
    insert into public.incident_locations (incident_id, lat, lng, acc, fix_at, src)
      values (inc.id, (p_sos ->> 'lat')::double precision, (p_sos ->> 'lng')::double precision, (p_sos ->> 'acc')::real, coalesce(at, now()), 'ble_relay')
      on conflict (incident_id, fix_at) where fix_at is not null do nothing;
    update public.incidents i set last_lat = l.lat, last_lng = l.lng, last_acc = l.acc, last_fix_at = l.fix_at
      from (select lat, lng, acc, fix_at from public.incident_locations where incident_id = inc.id order by fix_at desc nulls last limit 1) l
      where i.id = inc.id;
  end if;
  insert into public.incident_events (incident_id, client_event_id, at, kind, origin, text)
    values (inc.id, 'relay:' || p_packet_id, now(), 'info', 'backend', 'SOS received through the Bluetooth relay (' || p_hops || ' hop' || case when p_hops = 1 then '' else 's' end || ')')
    on conflict (incident_id, client_event_id) do nothing;
  return jsonb_build_object('ok', true, 'duplicate', false, 'incidentId', inc.id, 'created', created, 'demo', inc.demo);
end $$;
revoke execute on function public.relay_key_for(uuid), public.relay_ingest(text, uuid, int, jsonb) from public, anon, authenticated;
grant execute on function public.relay_key_for(uuid), public.relay_ingest(text, uuid, int, jsonb) to service_role;
