-- MOTHER:001 optional backend (Supabase Postgres). The apps work fully WITHOUT it; it adds live tracking
-- for contacts, "I'm on it" acknowledgements, server-side escalation, crowd reports and the admin portal.
-- Supabase installs pgcrypto in the `extensions` schema and migrations run without it on the search path,
-- so every pgcrypto call below is schema-qualified (extensions.gen_random_bytes / extensions.digest).
create extension if not exists pgcrypto with schema extensions;

create table districts (id text primary key, name text not null);
insert into districts values ('vsp','Visakhapatnam'),('akp','Anakapalli'),('asr','Alluri Sitharama Raju');

create table profiles (id uuid primary key references auth.users on delete cascade, name text not null, created_at timestamptz default now());

-- Incidents exist only when the user's SOS shared them with the backend. No vault / journal / recordings.
create table incidents (
  id text primary key, device_token text not null, district text references districts,
  kind text not null check (kind in ('safety','medical','last-gasp')), source text, silent boolean default false, duress boolean default false,
  status text not null default 'new' check (status in ('new','acknowledged','assigned','en_route','resolved','false_alarm','cancelled')),
  battery real, network text, demo boolean not null default true, track_token text unique default encode(extensions.gen_random_bytes(12),'hex'),
  created_at timestamptz default now(), closed_at timestamptz, assigned_to text, outcome text, medical text
);
create table incident_locations (id bigserial primary key, incident_id text references incidents on delete cascade, lat double precision not null, lng double precision not null, acc real, at timestamptz default now());
create table acknowledgements (id bigserial primary key, incident_id text references incidents on delete cascade, by_name text not null, via text not null check (via in ('contact','responder')), at timestamptz default now());
create table crowd_reports (id bigserial primary key, device_hash text not null, lat double precision, lng double precision, category text, trust real default 0.5, status text default 'pending', created_at timestamptz default now());
create table safe_spaces (id bigserial primary key, name text, lat double precision, lng double precision, district text references districts, status text default 'pending', verified_on date, proof_url text);
create table child_qr_scans (id bigserial primary key, token text not null, area text, at timestamptz default now(), parent_notified boolean default false);
create table bulletins (id bigserial primary key, district text references districts, title jsonb not null, severity text check (severity in ('yellow','orange','red')), starts_at timestamptz, ends_at timestamptz, created_by uuid references auth.users, status text default 'draft', source text);
create table help_points (id text primary key, type text not null, name jsonb not null, lat double precision, lng double precision, district text references districts, phone text, staffed_24x7 boolean default false, verified text default 'false', verified_on date, verified_by uuid, method text, next_check date, source text);
create table content_items (id text primary key, type text not null, body jsonb not null, version int default 1, status text default 'draft', specialty text, source text, verified_on date, needs_review boolean default true);
create table content_packs (version text primary key, channel text not null, manifest jsonb not null, signature text not null, key_id text not null, rollout int default 100, created_at timestamptz default now());
create table asha_links (mother_device text primary key, asha_id uuid references auth.users, consent boolean not null default true, status jsonb, updated_at timestamptz default now());

-- retention: location trails go 30 days after the incident closes (pg_cron job, see README)
create or replace function purge_old_trails() returns void language sql as $$
  delete from incident_locations l using incidents i where l.incident_id = i.id and i.closed_at < now() - interval '30 days';
$$;
