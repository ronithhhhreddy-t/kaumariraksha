-- v4 · 3/5 — trips, community place reports, maternal & child care, government schemes.
-- Medical and child data are the most sensitive rows here: owner-only by default; an ASHA worker sees a
-- mother's status only while asha_links.consent is true and only for mothers assigned to her.
-- Provenance is explicit everywhere a place is shown: 'verified' (checked against an official list) ·
-- 'community' (reported by users, moderated) · 'demo' (approximate pins for the demo — never shown as verified).

/* ───────── trips ───────── */
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('walk', 'cab', 'auto', 'bus', 'train', 'other')),
  vehicle_plate text check (char_length(vehicle_plate) <= 16),
  vehicle_desc text check (char_length(vehicle_desc) <= 80),
  origin_label text check (char_length(origin_label) <= 120),
  destination_label text check (char_length(destination_label) <= 120),
  dest_lat double precision check (dest_lat between -90 and 90),
  dest_lng double precision check (dest_lng between -180 and 180),
  expected_arrival_at timestamptz,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  status text not null default 'active' check (status in ('active', 'arrived', 'overdue', 'cancelled', 'escalated')),
  share_with_contacts boolean not null default true,
  incident_id text references public.incidents on delete set null,
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);
create index if not exists trips_user_idx on public.trips (user_id, started_at desc);
alter table public.trips enable row level security;
create policy trips_owner_all on public.trips for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy trips_contact_read on public.trips for select to authenticated using (
  status in ('active', 'overdue', 'escalated') and share_with_contacts and exists (
    select 1 from public.trusted_contacts c where c.owner_id = trips.user_id and c.contact_user_id = (select auth.uid()) and c.status = 'active' and c.share_live_location));

create table if not exists public.trip_locations (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  acc real check (acc >= 0),
  at timestamptz not null default now(),
  unique (trip_id, at)
);
create index if not exists trip_locations_trip_idx on public.trip_locations (trip_id, at desc);
alter table public.trip_locations enable row level security;
create policy trip_loc_owner on public.trip_locations for all to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.user_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.user_id = (select auth.uid()) and t.status in ('active', 'overdue', 'escalated')));
create policy trip_loc_contact on public.trip_locations for select to authenticated using (exists (
  select 1 from public.trips t join public.trusted_contacts c on c.owner_id = t.user_id
  where t.id = trip_id and t.share_with_contacts and t.status in ('active', 'overdue', 'escalated')
    and c.contact_user_id = (select auth.uid()) and c.status = 'active' and c.share_live_location));

/* ───────── community reports and places ───────── */
create table if not exists public.safe_route_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid references auth.users on delete set null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  kind text not null check (kind in ('well_lit', 'poorly_lit', 'crowded', 'isolated', 'police_presence', 'harassment_seen', 'unsafe_road')),
  note text check (char_length(note) <= 280),
  district text references public.districts,
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  created_at timestamptz not null default now()
);
create index if not exists safe_route_reports_geo_idx on public.safe_route_reports (district, status, created_at desc);
alter table public.safe_route_reports enable row level security;
create policy srr_insert_own on public.safe_route_reports for insert to authenticated with check (reporter_id = (select auth.uid()) and status = 'pending');
create policy srr_read_approved on public.safe_route_reports for select to anon, authenticated using (status = 'approved');
create policy srr_moderate on public.safe_route_reports for all to authenticated
  using ((select private.mfa_ok()) and (select private.has_role_in('district_admin', district)))
  with check ((select private.mfa_ok()) and (select private.has_role_in('district_admin', district)));
revoke update, delete on public.safe_route_reports from anon;

alter table public.crowd_reports add column if not exists reporter_id uuid references auth.users on delete set null,
  add column if not exists district text references public.districts;
create policy cr_insert_own on public.crowd_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and status = 'pending' and trust = 0.5);
grant insert (device_hash, lat, lng, category, reporter_id, district) on public.crowd_reports to authenticated;

alter table public.help_points add column if not exists provenance text not null default 'demo';
alter table public.help_points drop constraint if exists help_points_provenance_chk;
alter table public.help_points add constraint help_points_provenance_chk check (provenance in ('verified', 'community', 'demo'));
alter table public.safe_spaces add column if not exists provenance text not null default 'community',
  add column if not exists kind text, add column if not exists hours text, add column if not exists submitted_by uuid references auth.users on delete set null;
alter table public.safe_spaces drop constraint if exists safe_spaces_provenance_chk;
alter table public.safe_spaces add constraint safe_spaces_provenance_chk check (provenance in ('verified', 'community', 'demo'));
create policy ss_submit on public.safe_spaces for insert to authenticated with check (submitted_by = (select auth.uid()) and status = 'pending' and provenance = 'community');

/* ───────── maternal and child care ───────── */
create table if not exists public.maternal_profiles (
  user_id uuid primary key references auth.users on delete cascade,
  pregnant boolean not null default false,
  lmp_date date,
  due_date date,
  high_risk boolean,
  blood_group text check (blood_group is null or blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  share_with_asha boolean not null default false,
  updated_at timestamptz not null default now(),
  check (due_date is null or lmp_date is null or due_date > lmp_date)
);
alter table public.maternal_profiles enable row level security;
create trigger maternal_profiles_touch before update on public.maternal_profiles for each row execute function private.touch_updated_at();
create policy mp_owner_all on public.maternal_profiles for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.medical_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('allergy', 'condition', 'medication', 'emergency_note', 'doctor')),
  value text not null check (char_length(value) between 1 and 280),
  created_at timestamptz not null default now()
);
create index if not exists medical_records_user_idx on public.medical_records (user_id);
alter table public.medical_records enable row level security;
create policy med_owner_all on public.medical_records for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.child_profiles (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  dob date not null check (dob > date '1990-01-01'),
  sex text check (sex in ('female', 'male', 'other')),
  blood_group text check (blood_group is null or blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  allergies text check (char_length(allergies) <= 280),
  qr_token_hash text unique check (qr_token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists child_profiles_guardian_idx on public.child_profiles (guardian_id);
alter table public.child_profiles enable row level security;
create trigger child_profiles_touch before update on public.child_profiles for each row execute function private.touch_updated_at();
create policy child_owner_all on public.child_profiles for all to authenticated using ((select auth.uid()) = guardian_id) with check ((select auth.uid()) = guardian_id);

create table if not exists public.vaccine_schedules (
  code text primary key check (code ~ '^[a-z0-9_]{2,40}$'),
  name jsonb not null,
  due_days int not null check (due_days between 0 and 6000),
  dose text,
  source text not null,
  verified_on date
);
alter table public.vaccine_schedules enable row level security;
create policy vs_read_all on public.vaccine_schedules for select to anon, authenticated using (true);
revoke insert, update, delete on public.vaccine_schedules from anon, authenticated;

create table if not exists public.vaccine_reminders (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles on delete cascade,
  vaccine_code text not null references public.vaccine_schedules,
  due_on date not null,
  given_on date,
  status text not null default 'due' check (status in ('due', 'given', 'overdue', 'skipped')),
  unique (child_id, vaccine_code)
);
create index if not exists vaccine_reminders_due_idx on public.vaccine_reminders (due_on) where status in ('due', 'overdue');
alter table public.vaccine_reminders enable row level security;
create policy vr_owner_all on public.vaccine_reminders for all to authenticated
  using (exists (select 1 from public.child_profiles c where c.id = child_id and c.guardian_id = (select auth.uid())))
  with check (exists (select 1 from public.child_profiles c where c.id = child_id and c.guardian_id = (select auth.uid())));

-- 0001 asha_links (keyed by device) gains an account link, district and consent history.
alter table public.asha_links
  add column if not exists mother_user_id uuid references auth.users on delete cascade,
  add column if not exists district text references public.districts,
  add column if not exists consent_at timestamptz,
  add column if not exists withdrawn_at timestamptz;
create unique index if not exists asha_links_mother_user_uq on public.asha_links (mother_user_id) where mother_user_id is not null;
create policy asha_mother_own on public.asha_links for select to authenticated using (mother_user_id = (select auth.uid()));
create policy asha_mother_withdraw on public.asha_links for update to authenticated using (mother_user_id = (select auth.uid())) with check (mother_user_id = (select auth.uid()));
create policy asha_worker_read on public.asha_links for select to authenticated
  using (consent and withdrawn_at is null and (select private.mfa_ok())
         and (asha_id = (select auth.uid()) or (select private.has_role_in('asha_supervisor', district))));
grant select on public.asha_links to authenticated;
revoke insert, update, delete on public.asha_links from authenticated;
grant update (consent, withdrawn_at) on public.asha_links to authenticated;

/* ───────── government schemes ───────── */
create table if not exists public.schemes (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  name jsonb not null,
  level text not null check (level in ('central', 'state')),
  state text,
  category text,
  summary jsonb,
  eligibility jsonb not null default '{}'::jsonb,
  documents jsonb not null default '[]'::jsonb,
  official_url text check (official_url is null or official_url ~ '^https://'),
  -- 'verified' = checked on the official page on verified_on; 'partial' / 'unverified' are shown as such
  verification text not null default 'unverified' check (verification in ('verified', 'partial', 'unverified')),
  verified_on date,
  source text,
  updated_at timestamptz not null default now()
);
alter table public.schemes enable row level security;
create policy schemes_read_all on public.schemes for select to anon, authenticated using (true);
create policy schemes_edit on public.schemes for all to authenticated
  using ((select private.mfa_ok()) and (select private.has_any_role(array['content_editor', 'super_admin'])))
  with check ((select private.mfa_ok()) and (select private.has_any_role(array['content_editor', 'super_admin'])));
revoke insert, update, delete on public.schemes from anon;

-- Statuses are what SHE reports; the app never claims a benefit was approved.
create table if not exists public.scheme_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  scheme_id text not null references public.schemes,
  status text not null default 'draft' check (status in ('draft', 'documents_ready', 'submitted', 'under_review_reported', 'approved_reported', 'rejected_reported', 'withdrawn')),
  reference_no text check (char_length(reference_no) <= 60),
  submitted_on date,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists scheme_applications_user_idx on public.scheme_applications (user_id, updated_at desc);
alter table public.scheme_applications enable row level security;
create trigger scheme_applications_touch before update on public.scheme_applications for each row execute function private.touch_updated_at();
create policy sa_owner_all on public.scheme_applications for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.scheme_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.scheme_applications on delete cascade,
  doc_type text not null check (char_length(doc_type) between 1 and 60),
  have boolean not null default false,
  storage_path text,
  created_at timestamptz not null default now(),
  unique (application_id, doc_type)
);
alter table public.scheme_documents enable row level security;
create policy sd_owner_all on public.scheme_documents for all to authenticated
  using (exists (select 1 from public.scheme_applications a where a.id = application_id and a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.scheme_applications a where a.id = application_id and a.user_id = (select auth.uid())));

revoke all on public.trips, public.trip_locations, public.maternal_profiles, public.medical_records, public.child_profiles,
  public.vaccine_reminders, public.scheme_applications, public.scheme_documents from anon;
grant select, insert, update, delete on public.trips, public.trip_locations, public.maternal_profiles, public.medical_records,
  public.child_profiles, public.vaccine_reminders, public.scheme_applications, public.scheme_documents to authenticated;
grant select, insert on public.safe_route_reports to authenticated;
grant all on public.trips, public.trip_locations, public.safe_route_reports, public.maternal_profiles, public.medical_records, public.child_profiles,
  public.vaccine_schedules, public.vaccine_reminders, public.schemes, public.scheme_applications, public.scheme_documents to service_role;
