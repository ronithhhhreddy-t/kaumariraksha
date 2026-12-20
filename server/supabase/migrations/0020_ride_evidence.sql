-- v11 · Cab Safety / Ride Evidence, forward-only. Extends 0006 trips; nothing existing is dropped or rewritten.
-- What she records when she boards a cab: plate (confirmed by her, OCR only suggests), model, colour, optional driver,
-- destination, boarding place, a photo of the vehicle, and who she shared it with.
-- Who can read it:
--   her                       always (owner policy from 0006)
--   her trusted contacts      while the ride is active / overdue / escalated and she shares it (0006 policy)
--   support staff (responder / osc_worker / super_admin, two-step sign-in) ONLY when she ticked "share with the support
--                             team" for this ride, or the ride is linked to an SOS they can already see
-- Nothing here tracks the driver or the cab: these are details she recorded.

alter table public.trips
  add column if not exists vehicle_model text check (char_length(vehicle_model) <= 60),
  add column if not exists vehicle_colour text check (char_length(vehicle_colour) <= 30),
  add column if not exists driver_name text check (char_length(driver_name) <= 60),
  add column if not exists notes text check (char_length(notes) <= 280),
  add column if not exists plate_source text check (plate_source in ('typed', 'ocr_confirmed', 'ocr_corrected')),
  add column if not exists ocr_confidence real check (ocr_confidence between 0 and 1),
  add column if not exists boarding_lat double precision check (boarding_lat between -90 and 90),
  add column if not exists boarding_lng double precision check (boarding_lng between -180 and 180),
  add column if not exists boarding_acc real check (boarding_acc >= 0),
  add column if not exists photo_path text check (photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'),
  add column if not exists photo_sha256 text check (photo_sha256 ~ '^[0-9a-f]{64}$'),
  add column if not exists client_id text check (client_id ~ '^[A-Za-z0-9_-]{4,64}$'),
  add column if not exists district text references public.districts,
  add column if not exists share_with_support boolean not null default false;
create unique index if not exists trips_client_uq on public.trips (user_id, client_id) where client_id is not null;
create index if not exists trips_support_idx on public.trips (district, started_at desc) where share_with_support;
create index if not exists trips_incident_idx on public.trips (incident_id) where incident_id is not null;

create or replace function private.can_staff_see_trip(p_trip uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip and (
      (t.share_with_support and private.is_incident_staff(t.district))
      or (t.incident_id is not null and private.is_incident_staff((select i.district from public.incidents i where i.id = t.incident_id)))
    ))
$$;
revoke execute on function private.can_staff_see_trip(uuid) from public, anon;
grant execute on function private.can_staff_see_trip(uuid) to authenticated, service_role;

drop policy if exists trips_staff_read on public.trips;
create policy trips_staff_read on public.trips for select to authenticated using ((select private.can_staff_see_trip(id)));

/* who she shared the ride with, and what the phone network said (never "delivered" without a carrier report) */
create table if not exists public.trip_share_events (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips on delete cascade,
  contact_id uuid references public.trusted_contacts on delete set null,
  contact_label text check (char_length(contact_label) <= 60),
  channel text not null check (channel in ('sms', 'share_sheet', 'whatsapp', 'server')),
  status text not null check (status in ('queued', 'sent_to_carrier', 'delivered', 'failed', 'not_sent')),
  detail text check (char_length(detail) <= 200),
  at timestamptz not null default now()
);
create index if not exists trip_share_events_trip_idx on public.trip_share_events (trip_id, at desc);
alter table public.trip_share_events enable row level security;
create policy tse_owner on public.trip_share_events for all to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.user_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.user_id = (select auth.uid())));
create policy tse_staff_read on public.trip_share_events for select to authenticated using ((select private.can_staff_see_trip(trip_id)));
revoke all on public.trip_share_events from anon;

/* vehicle photos: private bucket, one folder per user, JPEG only, 4 MB */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ride-evidence', 'ride-evidence', false, 4194304, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists ride_photo_owner_write on storage.objects;
create policy ride_photo_owner_write on storage.objects for insert to authenticated
  with check (bucket_id = 'ride-evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists ride_photo_owner_read on storage.objects;
create policy ride_photo_owner_read on storage.objects for select to authenticated
  using (bucket_id = 'ride-evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists ride_photo_owner_delete on storage.objects;
create policy ride_photo_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'ride-evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists ride_photo_staff_read on storage.objects;
create policy ride_photo_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'ride-evidence' and exists (
    select 1 from public.trips t where t.photo_path = storage.objects.name and (select private.can_staff_see_trip(t.id))));

/* metadata-only audit (0018 trigger: table, operation, row id — no plate, no place) */
drop trigger if exists trg_audit_trips on public.trips;
create trigger trg_audit_trips after insert or update or delete on public.trips
  for each row execute function private.audit_sensitive_row();

/* retention: ride records older than 180 days are removed with their photos by the retention job (0008) unless
   linked to an incident; recorded here so the job and this table agree */
comment on table public.trips is 'Rides and walks she recorded. Retention: 180 days unless linked to an incident (0020).';
