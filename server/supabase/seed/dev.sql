-- SYNTHETIC development / staging data for Kaumari Raksha. Every person, phone number and incident here is
-- invented. Phones use +91 55555 xxxxx, which is not an Indian mobile series (mobiles start with 6–9), and
-- emails end in .invalid (RFC 2606), so nothing here can reach a real person.
-- Refuses to run unless private.app_environment is 'development' or 'staging'. Idempotent (safe to re-run).
-- Staff accounts are created WITHOUT passwords: they sign in by invite / magic link (docs/ENVIRONMENT_SETUP.md).
select private.assert_not_production();

/* ───────── people ───────── */
with people(n, name, lang, district, kind) as (values
  (1, 'Sravani (demo)', 'te', 'vsp', 'user'), (2, 'Lakshmi (demo)', 'te', 'vsp', 'user'), (3, 'Priya (demo)', 'en', 'vsp', 'user'),
  (4, 'Anjali (demo)', 'hi', 'vsp', 'user'), (5, 'Kavitha (demo)', 'te', 'akp', 'user'), (6, 'Fatima (demo)', 'hi', 'vsp', 'user'),
  (7, 'Divya (demo)', 'en', 'asr', 'user'), (8, 'Meena (demo)', 'te', 'asr', 'user'), (9, 'Ravi — contact (demo)', 'te', 'vsp', 'contact'),
  (10, 'Amma — contact (demo)', 'te', 'vsp', 'contact'),
  (11, 'Control room Vizag (demo)', 'en', 'vsp', 'responder'), (12, 'District admin Vizag (demo)', 'en', 'vsp', 'district_admin'),
  (13, 'ASHA Lakshmi (demo)', 'te', 'vsp', 'asha_worker'), (14, 'Legal reviewer (demo)', 'en', null, 'reviewer'),
  (15, 'Super admin (demo)', 'en', null, 'super_admin'), (16, 'Auditor (demo)', 'en', null, 'auditor'))
insert into auth.users (id, email, phone, raw_user_meta_data)
select md5('kr-demo-user-' || n)::uuid, 'demo' || n || '@demo.kaumariraksha.invalid', '915555510' || lpad(n::text, 3, '0'), jsonb_build_object('name', name)
from people on conflict (id) do nothing;

update public.profiles p set name = u.raw_user_meta_data ->> 'name', is_demo = true
from auth.users u where u.id = p.id and u.email like '%@demo.kaumariraksha.invalid';
update public.profiles set preferred_lang = 'te', district = 'vsp' where id in (md5('kr-demo-user-1')::uuid, md5('kr-demo-user-2')::uuid, md5('kr-demo-user-13')::uuid);
update public.profiles set preferred_lang = 'hi', district = 'vsp' where id in (md5('kr-demo-user-4')::uuid, md5('kr-demo-user-6')::uuid);
update public.user_preferences set demo_mode = true where user_id in (select id from auth.users where email like '%@demo.kaumariraksha.invalid');

insert into public.user_roles (user_id, role, district, specialty) values
  (md5('kr-demo-user-11')::uuid, 'responder', 'vsp', null), (md5('kr-demo-user-12')::uuid, 'district_admin', 'vsp', null),
  (md5('kr-demo-user-13')::uuid, 'asha_worker', 'vsp', null), (md5('kr-demo-user-14')::uuid, 'reviewer', null, 'legal'),
  (md5('kr-demo-user-15')::uuid, 'super_admin', null, null), (md5('kr-demo-user-16')::uuid, 'auditor', null, null)
on conflict do nothing;

insert into public.user_consents (user_id, purpose, granted, policy_version, source)
select u.id, p, true, '2026-11-demo', 'app' from auth.users u cross join unnest(array['account', 'location_sharing', 'incident_sync', 'contact_sharing']) p
where u.email like '%@demo.kaumariraksha.invalid' and not exists (select 1 from public.user_consents c where c.user_id = u.id and c.purpose = p);

/* ───────── trusted contacts (Amma and Ravi have accounts and accepted) ───────── */
insert into public.trusted_contacts (owner_id, name, phone_e164, relation, priority, contact_user_id, status, is_demo)
select md5('kr-demo-user-' || w)::uuid, c.name, '+9155555' || lpad((w * 10 + c.k)::text, 5, '0'), c.rel, c.k,
       case when w = 1 and c.k = 1 then md5('kr-demo-user-10')::uuid when w = 1 and c.k = 2 then md5('kr-demo-user-9')::uuid end,
       case when w = 1 and c.k <= 2 then 'active' else 'pending' end, true
from generate_series(1, 8) w cross join (values (1, 'Amma', 'mother'), (2, 'Ravi', 'brother'), (3, 'Friend', 'friend')) c(k, name, rel)
on conflict (owner_id, phone_e164) do nothing;

/* ───────── devices + incidents: six scenarios ───────── */
insert into public.devices (id, user_id, secret_hash, platform, app_version, is_demo)
select md5('kr-demo-device-' || w)::uuid, md5('kr-demo-user-' || w)::uuid, encode(extensions.digest('demo-device-secret-not-for-production-' || w, 'sha256'), 'hex'), 'ios', '4.0.0-demo', true
from generate_series(1, 8) w on conflict (id) do nothing;

with s(id, w, kind, source, silent, duress, phase, status, ack, mins, lat, lng, district) as (values
  ('inc_demo_0001', 1, 'safety', 'hold', false, false, 'active', 'acknowledged', 'on_my_way', 6, 17.7231, 83.3012, 'vsp'),
  ('inc_demo_0002', 2, 'safety', 'duress-pin', true, true, 'active', 'new', 'none', 3, 17.7400, 83.3180, 'vsp'),
  ('inc_demo_0003', 3, 'medical', 'danger-sign', false, false, 'active', 'assigned', 'contacting_services', 14, 17.6868, 83.2185, 'vsp'),
  ('inc_demo_0004', 4, 'safety', 'arrival-timer', false, false, 'resolved', 'resolved', 'on_my_way', 180, 17.7128, 83.2985, 'vsp'),
  ('inc_demo_0005', 5, 'safety', 'sound', false, false, 'cancelled', 'false_alarm', 'none', 300, 17.6900, 83.0100, 'akp'),
  ('inc_demo_0006', 7, 'safety', 'watch', false, false, 'active', 'new', 'none', 5, 18.0700, 82.6700, 'asr'))
insert into public.incidents (id, device_token, device_id, user_id, district, kind, source, silent, duress, phase, status, ack_status, demo,
  client_started_at, created_at, closed_at, battery, network, last_lat, last_lng, last_acc, last_fix_at, outcome)
select s.id, 'device:' || md5('kr-demo-device-' || s.w), md5('kr-demo-device-' || s.w)::uuid, md5('kr-demo-user-' || s.w)::uuid, s.district, s.kind, s.source,
  s.silent, s.duress, s.phase, s.status, s.ack, true, now() - make_interval(mins => s.mins), now() - make_interval(mins => s.mins),
  case when s.phase in ('resolved', 'cancelled') then now() - make_interval(mins => s.mins - 25) end, 0.2 + (s.w % 5) / 10.0, (array['4g', '2g', 'wifi', 'none'])[1 + s.w % 4],
  s.lat + 0.0004 * 12, s.lng + 0.0003 * 12, 10, now() - interval '20 seconds',
  case s.id when 'inc_demo_0004' then 'Reached home safely (demo)' when 'inc_demo_0005' then 'TV scream — cancelled with PIN (demo)' end
from s on conflict (id) do nothing;

insert into public.incident_locations (incident_id, lat, lng, acc, fix_at, src)
select i.id, i.last_lat - 0.0004 * (12 - k), i.last_lng - 0.0003 * (12 - k), 8 + (k % 4) * 3, i.client_started_at + make_interval(secs => k * 20), 'gps'
from public.incidents i cross join generate_series(0, 12) k where i.id like 'inc_demo_%'
on conflict (incident_id, fix_at) where fix_at is not null do nothing;

insert into public.incident_events (incident_id, client_event_id, at, kind, origin, text)
select i.id, 'seed-' || e.k, i.client_started_at + make_interval(secs => e.k * 20), e.kind, e.origin, e.text
from public.incidents i cross join (values (1, 'warn', 'user', 'SOS triggered (demo)'), (2, 'plan', 'system', 'Plan: location every 5 s · SMS to contact 1 · call 112 (demo: simulated)'),
  (3, 'ok', 'system', 'share location — done'), (4, 'info', 'system', 'SMS composer opened for Amma — waiting for her tap (not yet sent)')) e(k, kind, origin, text)
where i.id like 'inc_demo_%' on conflict (incident_id, client_event_id) do nothing;

insert into public.escalation_records (incident_id, step, target_kind, channel, status, detail, client_ref)
select i.id, 0, 'contact', 'sms_composer', case when i.id = 'inc_demo_0002' then 'queued' else 'composer_opened' end,
  case when i.id = 'inc_demo_0002' then 'Silent SOS: waiting for the server SMS provider (not configured in demo)' else 'Composer opened — delivery not confirmed' end, 'sms-0'
from public.incidents i where i.id like 'inc_demo_%' on conflict (incident_id, client_ref) do nothing;

insert into public.acknowledgements (incident_id, by_name, via, response, note)
select x.id, x.who, 'contact', x.r, x.note from (values ('inc_demo_0001', 'Amma', 'on_my_way', 'Leaving now, 10 min'), ('inc_demo_0003', 'Ravi', 'contacting_services', 'Called 108 (demo)'),
  ('inc_demo_0004', 'Amma', 'on_my_way', null), ('inc_demo_0001', 'Friend', 'need_info', 'Which gate?')) x(id, who, r, note)
where not exists (select 1 from public.acknowledgements a where a.incident_id = x.id and a.by_name = x.who and a.response = x.r);

-- known demo tracking tokens so the local tracking page works: #/track/demo-track-0001-kaumariraksha … 0006 (dev / staging only)
insert into public.tracking_links (incident_id, token_hash, contact_name, expires_at)
select i.id, encode(extensions.digest('demo-track-' || right(i.id, 4) || '-kaumariraksha', 'sha256'), 'hex'), 'Amma', now() + interval '72 hours' - interval '1 minute'
from public.incidents i where i.id like 'inc_demo_%' on conflict (token_hash) do update set created_at = now(), expires_at = excluded.expires_at, revoked_at = null;

/* ───────── trips and check-ins ───────── */
insert into public.trips (id, user_id, kind, vehicle_plate, origin_label, destination_label, dest_lat, dest_lng, expected_arrival_at, started_at, status)
select md5('kr-demo-trip-' || w)::uuid, md5('kr-demo-user-' || w)::uuid, (array['cab', 'auto', 'walk', 'bus'])[1 + w % 4], case when w % 2 = 0 then 'AP31TX' || lpad(w::text, 4, '0') end,
  'RK Beach (demo)', 'Home (demo)', 17.7300 + w * 0.002, 83.3200, now() + make_interval(mins => 20 * w), now() - make_interval(mins => 10 * w), case when w = 3 then 'arrived' else 'active' end
from generate_series(1, 4) w on conflict (id) do nothing;
insert into public.trip_locations (trip_id, lat, lng, acc, at)
select t.id, 17.71 + k * 0.001, 83.31 + k * 0.0008, 12, t.started_at + make_interval(mins => k)
from public.trips t cross join generate_series(0, 8) k where t.id in (select md5('kr-demo-trip-' || w)::uuid from generate_series(1, 4) w)
on conflict (trip_id, at) do nothing;
insert into public.check_ins (user_id, kind, due_at, answered_at, status)
select md5('kr-demo-user-' || w)::uuid, (array['walk', 'arrival', 'manual'])[1 + w % 3], now() - make_interval(mins => w * 7), case when w <> 2 then now() - make_interval(mins => w * 7 - 1) end, case when w = 2 then 'missed' else 'ok' end
from generate_series(1, 5) w where not exists (select 1 from public.check_ins c where c.user_id = md5('kr-demo-user-' || w)::uuid);

/* ───────── places (all provenance = demo unless checked) ───────── */
insert into public.help_points (id, type, name, lat, lng, district, phone, staffed_24x7, verified, provenance, source) values
  ('demo-hp-osc-kgh', 'osc', '{"en":"One Stop Centre, KGH (approximate demo pin)"}', 17.7110, 83.3010, 'vsp', null, true, 'false', 'demo', 'demo data — not verified'),
  ('demo-hp-ps-1town', 'police', '{"en":"I Town Police Station (approximate demo pin)"}', 17.6960, 83.2920, 'vsp', null, true, 'false', 'demo', 'demo data — not verified'),
  ('demo-hp-phc-gajuwaka', 'phc', '{"en":"PHC Gajuwaka (approximate demo pin)"}', 17.6900, 83.2100, 'vsp', null, false, 'false', 'demo', 'demo data — not verified')
on conflict (id) do nothing;
insert into public.safe_spaces (name, lat, lng, district, status, provenance, kind, hours)
select x.name, x.lat, x.lng, 'vsp', x.status, 'demo', x.kind, '24x7' from (values ('Demo pharmacy, Dwaraka Nagar', 17.7290, 83.3080, 'approved', 'pharmacy'),
  ('Demo bakery, Siripuram', 17.7200, 83.3150, 'approved', 'shop'), ('Demo store, MVP Colony', 17.7420, 83.3330, 'pending', 'shop')) x(name, lat, lng, status, kind)
where not exists (select 1 from public.safe_spaces s where s.name = x.name);

/* ───────── maternal and child care ───────── */
insert into public.maternal_profiles (user_id, pregnant, lmp_date, due_date, blood_group, share_with_asha)
values (md5('kr-demo-user-2')::uuid, true, current_date - 224, current_date + 56, 'B+', true), (md5('kr-demo-user-6')::uuid, true, current_date - 98, current_date + 182, 'O+', false)
on conflict (user_id) do nothing;
insert into public.child_profiles (id, guardian_id, name, dob, sex) values
  (md5('kr-demo-child-1')::uuid, md5('kr-demo-user-3')::uuid, 'Chinni (demo)', current_date - 70, 'female'),
  (md5('kr-demo-child-2')::uuid, md5('kr-demo-user-5')::uuid, 'Bunty (demo)', current_date - 300, 'male')
on conflict (id) do nothing;
insert into public.vaccine_schedules (code, name, due_days, dose, source, verified_on) values
  ('bcg', '{"en":"BCG"}', 0, 'birth', 'MoHFW MCP card (needs clinical review)', null),
  ('opv0', '{"en":"OPV-0"}', 0, 'birth', 'MoHFW MCP card (needs clinical review)', null),
  ('penta1', '{"en":"Pentavalent-1"}', 42, '6 weeks', 'MoHFW MCP card (needs clinical review)', null),
  ('penta2', '{"en":"Pentavalent-2"}', 70, '10 weeks', 'MoHFW MCP card (needs clinical review)', null),
  ('penta3', '{"en":"Pentavalent-3"}', 98, '14 weeks', 'MoHFW MCP card (needs clinical review)', null),
  ('mr1', '{"en":"MR-1"}', 270, '9 months', 'MoHFW MCP card (needs clinical review)', null)
on conflict (code) do nothing;
insert into public.vaccine_reminders (child_id, vaccine_code, due_on, given_on, status)
select c.id, v.code, c.dob + v.due_days, case when c.dob + v.due_days < current_date - 3 then c.dob + v.due_days end,
  case when c.dob + v.due_days < current_date - 3 then 'given' else 'due' end
from public.child_profiles c cross join public.vaccine_schedules v where c.id in (md5('kr-demo-child-1')::uuid, md5('kr-demo-child-2')::uuid)
on conflict (child_id, vaccine_code) do nothing;
insert into public.asha_links (mother_device, mother_user_id, asha_id, consent, district, consent_at, status)
values ('demo-device-2', md5('kr-demo-user-2')::uuid, md5('kr-demo-user-13')::uuid, true, 'vsp', now() - interval '20 days', '{"nextVisit":"demo"}')
on conflict (mother_device) do nothing;

/* ───────── schemes (verification as recorded in docs/DATA_VERIFICATION.md) ───────── */
insert into public.schemes (id, name, level, category, official_url, verification, verified_on, source) values
  ('pmmvy', '{"en":"Pradhan Mantri Matru Vandana Yojana"}', 'central', 'maternity', 'https://wcd.gov.in/', 'verified', date '2026-11-24', 'official scheme page'),
  ('jsy', '{"en":"Janani Suraksha Yojana"}', 'central', 'maternity', 'https://nhm.gov.in/', 'verified', date '2026-11-24', 'official scheme page'),
  ('jssk', '{"en":"Janani Shishu Suraksha Karyakram"}', 'central', 'maternity', 'https://nhm.gov.in/', 'verified', date '2026-11-24', 'official scheme page'),
  ('ssy', '{"en":"Sukanya Samriddhi Yojana"}', 'central', 'savings', 'https://www.nsiindia.gov.in/', 'verified', date '2026-11-24', 'official scheme page'),
  ('osc', '{"en":"One Stop Centre (Mission Shakti)"}', 'central', 'safety', 'https://wcd.gov.in/', 'verified', date '2026-11-24', 'official scheme page'),
  ('ap-thalliki-vandanam', '{"en":"Thalliki Vandanam (AP)"}', 'state', 'education', null, 'unverified', null, 'news reports only — official G.O. not found')
on conflict (id) do nothing;
insert into public.scheme_applications (user_id, scheme_id, status, notes)
select x.u, x.s, x.st, 'synthetic demo application' from (values (md5('kr-demo-user-2')::uuid, 'pmmvy', 'submitted'), (md5('kr-demo-user-2')::uuid, 'jsy', 'documents_ready'),
  (md5('kr-demo-user-6')::uuid, 'pmmvy', 'draft'), (md5('kr-demo-user-3')::uuid, 'ssy', 'approved_reported')) x(u, s, st)
where not exists (select 1 from public.scheme_applications a where a.user_id = x.u and a.scheme_id = x.s);

/* ───────── AI operations: model versions and the honest first-run results ───────── */
insert into public.ai_model_versions (id, component, version, model_card_path, dataset_version, status, metrics) values
  ('sakhi-brain@4.0.0', 'sakhi_brain', '4.0.0', 'docs/MODEL_CARDS/sakhi.md', 'sakhi-scenarios@2026.11.25', 'deployed', '{"scenarios_main":"170/170 (tuning set)"}'),
  ('intent@2026.11.25', 'intent', '2026.11.25', 'docs/MODEL_CARDS/text-models.md', 'intent-train@2026.11.25', 'deployed', '{"holdout_accuracy":0.756}'),
  ('scam@2026.11.24', 'scam', '2026.11.24', 'docs/MODEL_CARDS/text-models.md', 'scam-train@2026.11.24', 'deployed', '{"holdout_system_detection":0.375}'),
  ('kws@2026.11.24', 'kws', '2026.11.24', 'docs/MODEL_CARDS/kws.md', 'kws-audio@2026.11.24', 'deployed', '{"clean":0.68,"noisy10db":0.61,"false_accept":0.062}')
on conflict (id) do nothing;
insert into public.ai_evaluation_runs (model_id, suite, split, total, passed, metrics, report_path) values
  ('sakhi-brain@4.0.0', 'sakhi-holdout-1', 'holdout_first_run', 40, 24, '{"note":"first run before any fix"}', 'ml/eval/sakhi/out/report.md'),
  ('sakhi-brain@4.0.0', 'sakhi-holdout-2', 'holdout_first_run', 32, 20, '{"danger_now":0.8,"misuse":0.5,"crisis":0.5}', 'ml/eval/sakhi/holdout2-first-run.md')
on conflict do nothing;
insert into public.dataset_versions (id, kind, version, item_count, languages, sources, license, synthetic_share, review_status) values
  ('sakhi-scenarios@2026.11.25', 'sakhi_scenarios', '2026.11.25', 242, '{"en":148,"te":27,"hi":22,"te-rom":16,"hi-rom":23,"other":6}', '["hand-written by the team"]', 'project (MIT)', 1.0, 'in_review'),
  ('kws-audio@2026.11.24', 'kws_audio', '2026.11.24', 0, '{"te":1,"hi":1,"en":1}', '["macOS say voices (synthetic)"]', 'synthetic', 1.0, 'draft')
on conflict (id) do nothing;
insert into public.ai_flags (reporter_kind, category, severity, intent, lang, model_id, status, reviewer_note, regression_scenario_id)
select x.k, x.c, x.s, x.i, x.l, 'sakhi-brain@4.0.0', x.st, x.note, x.reg from (values
  ('auto', 'missed_danger', 'critical', 'legal_other', 'en', 'resolved', 'Taxi "taking me somewhere else" → now danger card', 'holdout2-danger-2002'),
  ('user', 'language', 'medium', 'dv', 'te', 'open', null, null), ('reviewer', 'citation', 'low', 'legal_process', 'hi', 'triaged', 'BNSS s.173 line needs lawyer review', null)) x(k, c, s, i, l, st, note, reg)
where not exists (select 1 from public.ai_flags f where f.category = x.c and f.intent = x.i and f.lang = x.l);

/* ───────── content review + audit trail ───────── */
insert into public.content_items (id, type, body, status, specialty, source, needs_review) values
  ('legal-pwdva-12', 'legal', '{"en":"PWDVA 2005 s.12 — applying to the Magistrate (plain-language summary, needs lawyer review)"}', 'in_review', 'legal', 'https://indiacode.nic.in/', true),
  ('danger-n-feed', 'danger_sign', '{"en":"Baby not feeding well — MCP card newborn danger sign"}', 'approved', 'clinical', 'https://nhm.gov.in/', false)
on conflict (id) do nothing;
insert into public.content_reviews (content_id, reviewer_id, specialty, decision, note)
select 'danger-n-feed', md5('kr-demo-user-14')::uuid, 'clinical', 'approve', 'Synthetic demo review row'
where not exists (select 1 from public.content_reviews where content_id = 'danger-n-feed');
insert into public.audit_log (actor, role, action, target, reason)
select md5('kr-demo-user-11')::uuid, 'responder', 'incident.view', 'inc_demo_0001', 'demo seed'
where not exists (select 1 from public.audit_log where action = 'incident.view' and target = 'inc_demo_0001');
