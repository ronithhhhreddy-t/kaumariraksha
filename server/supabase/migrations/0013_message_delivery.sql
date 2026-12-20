-- v8 · server message delivery (SMS provider + WhatsApp Cloud API), forward-only.
-- 1. message_deliveries: one row per (channel, purpose, scope, recipient) — the idempotency key — so a retried
--    sync never messages anyone twice. Stores a masked number and a hash, never the full number.
-- 2. message_delivery_events: append-only audit of every status we were told (send result, provider callbacks);
--    a duplicate callback (same provider event id) is ignored.
-- 3. private.delivery_rank / public.record_delivery_status: callbacks arrive late, twice or out of order — the
--    state never moves backwards and never leaves a final state. Service role only (webhooks).
-- 4. escalation_records.status learns the same honest vocabulary (accepted_by_provider is NOT delivered).
-- 5. trusted_contacts.whatsapp_opt_in_at: WhatsApp business-initiated messages need the RECIPIENT's opt-in; a
--    signed-in trusted contact records it for her own row only.

create table if not exists public.message_deliveries (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique check (char_length(idempotency_key) = 64),
  channel text not null check (channel in ('sms', 'whatsapp')),
  purpose text not null check (purpose in ('emergency', 'otp', 'invitation', 'journey_checkin', 'location_link')),
  provider text not null check (char_length(provider) <= 40),
  user_id uuid references auth.users on delete set null,
  incident_id text references public.incidents on delete set null,
  contact_id uuid references public.trusted_contacts on delete set null,
  recipient_masked text not null check (char_length(recipient_masked) <= 24),
  recipient_hash text not null check (char_length(recipient_hash) = 64),
  state text not null check (state in ('queued_local', 'queued_server', 'submitted', 'accepted_by_provider', 'delivered', 'failed', 'composer_opened', 'user_cancelled', 'unavailable')),
  provider_ref text check (char_length(provider_ref) <= 120),
  provider_status text check (char_length(provider_status) <= 40),
  attempts smallint not null default 0 check (attempts between 0 and 10),
  last_error text check (char_length(last_error) <= 200),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  delivered_at timestamptz,
  unique (provider, provider_ref)
);
create index if not exists message_deliveries_user_idx on public.message_deliveries (user_id, created_at desc);
create index if not exists message_deliveries_incident_idx on public.message_deliveries (incident_id);

create table if not exists public.message_delivery_events (
  id bigint generated always as identity primary key,
  delivery_id uuid not null references public.message_deliveries on delete cascade,
  state text not null,
  provider_status text check (char_length(provider_status) <= 40),
  error_code text check (char_length(error_code) <= 40),
  provider_event_id text check (char_length(provider_event_id) <= 160),
  at timestamptz not null default now(),
  unique (delivery_id, provider_event_id)
);
create index if not exists message_delivery_events_delivery_idx on public.message_delivery_events (delivery_id, at);

alter table public.message_deliveries enable row level security;
alter table public.message_delivery_events enable row level security;
revoke all on public.message_deliveries, public.message_delivery_events from anon, authenticated;
grant select on public.message_deliveries, public.message_delivery_events to authenticated;
grant all on public.message_deliveries, public.message_delivery_events to service_role;
drop policy if exists md_own on public.message_deliveries;
create policy md_own on public.message_deliveries for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists mde_own on public.message_delivery_events;
create policy mde_own on public.message_delivery_events for select to authenticated
  using (exists (select 1 from public.message_deliveries d where d.id = delivery_id and d.user_id = (select auth.uid())));

create or replace function private.delivery_rank(s text) returns int language sql immutable set search_path = '' as $$
  select case s when 'queued_local' then 0 when 'queued_server' then 1 when 'composer_opened' then 1 when 'submitted' then 2
    when 'accepted_by_provider' then 3 when 'failed' then 4 when 'user_cancelled' then 4 when 'unavailable' then 4 when 'delivered' then 5 else -1 end
$$;

/** A provider told us something about a message. Returns {ok, duplicate, state}. Unknown refs are refused. */
create or replace function public.record_delivery_status(p_provider text, p_ref text, p_state text, p_provider_status text default null,
  p_error text default null, p_event_id text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.message_deliveries; n int; nxt text;
begin
  if private.delivery_rank(p_state) < 0 then raise exception 'unknown state' using errcode = '22023'; end if;
  select * into d from public.message_deliveries where provider = p_provider and provider_ref = p_ref for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown message'); end if;
  insert into public.message_delivery_events (delivery_id, state, provider_status, error_code, provider_event_id)
    values (d.id, p_state, left(p_provider_status, 40), left(p_error, 40), left(coalesce(p_event_id, p_state || ':' || coalesce(p_provider_status, '')), 160))
    on conflict (delivery_id, provider_event_id) do nothing;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', true, 'duplicate', true, 'state', d.state); end if;
  nxt := case when d.state in ('delivered', 'failed', 'user_cancelled', 'unavailable') then d.state
              when private.delivery_rank(p_state) > private.delivery_rank(d.state) then p_state else d.state end;
  update public.message_deliveries set state = nxt, provider_status = coalesce(left(p_provider_status, 40), provider_status),
    last_error = case when nxt = 'failed' then coalesce(left(p_error, 200), last_error) else last_error end,
    delivered_at = case when nxt = 'delivered' and delivered_at is null then now() else delivered_at end, updated_at = now()
    where id = d.id;
  -- the SOS record shows the same honest state
  if d.incident_id is not null and nxt <> d.state then
    update public.escalation_records set status = nxt where incident_id = d.incident_id and provider_ref = p_ref;
  end if;
  return jsonb_build_object('ok', true, 'duplicate', false, 'state', nxt);
end $$;
revoke execute on function public.record_delivery_status(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.record_delivery_status(text, text, text, text, text, text) to service_role;
revoke execute on function private.delivery_rank(text) from public, anon;
grant execute on function private.delivery_rank(text) to authenticated, service_role;

alter table public.escalation_records drop constraint if exists escalation_records_status_check;
alter table public.escalation_records add constraint escalation_records_status_check check (status in (
  'prepared', 'queued', 'composer_opened', 'sent', 'delivered', 'failed', 'simulated',
  'queued_local', 'queued_server', 'submitted', 'accepted_by_provider', 'user_cancelled', 'unavailable'));

alter table public.trusted_contacts add column if not exists whatsapp_opt_in_at timestamptz;
/** The signed-in trusted contact says yes / no to WhatsApp alerts from this woman. Her own row only. */
create or replace function public.set_whatsapp_opt_in(p_owner uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.trusted_contacts set whatsapp_opt_in_at = case when p_on then now() else null end
    where owner_id = p_owner and contact_user_id = (select auth.uid()) and status = 'active';
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke execute on function public.set_whatsapp_opt_in(uuid, boolean) from public, anon;
grant execute on function public.set_whatsapp_opt_in(uuid, boolean) to authenticated;
