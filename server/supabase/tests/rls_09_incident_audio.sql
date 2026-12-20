-- SOS audio for the control room (0019): only the device that owns the SOS can add clips; key material is never
-- readable; only a responder of that district with two-step sign-in and a reason can open one, and that is audited.
begin;
select plan(19);
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'resp@x.test'), ('00000000-0000-0000-0000-0000000000a2', 'other@x.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'editor@x.test'), ('00000000-0000-0000-0000-0000000000a4', 'owner@x.test');
insert into user_roles(user_id, role, district) values
  ('00000000-0000-0000-0000-0000000000a1', 'responder', 'vsp'), ('00000000-0000-0000-0000-0000000000a2', 'responder', 'asr'),
  ('00000000-0000-0000-0000-0000000000a3', 'content_editor', null);
insert into devices(id, secret_hash, platform) values
  ('00000000-0000-0000-0000-00000000e001', encode(extensions.digest(repeat('s', 40), 'sha256'), 'hex'), 'android'),
  ('00000000-0000-0000-0000-00000000e002', encode(extensions.digest(repeat('t', 40), 'sha256'), 'hex'), 'android');
insert into incidents(id, device_token, kind, device_id, user_id, district, phase, demo) values ('inc_audio_1', 'h', 'safety', '00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-0000000000a4', 'vsp', 'active', false);

set local role service_role;
select is(public.incident_audio_check('00000000-0000-0000-0000-00000000e001.' || repeat('s', 40), 'inc_audio_1', 'clip_0001'), 'new', 'the phone that made the SOS may add a clip');
select is(public.incident_audio_check('00000000-0000-0000-0000-00000000e001.' || repeat('s', 40), 'inc_nope', 'clip_0001'), 'unknown', 'an SOS the server does not have yet: try again later');
select throws_ok($$ select public.incident_audio_check('00000000-0000-0000-0000-00000000e001.' || repeat('x', 40), 'inc_audio_1', 'clip_0001') $$, '42501', null, 'a wrong device secret is refused');
select throws_ok($$ select public.incident_audio_check('00000000-0000-0000-0000-00000000e002.' || repeat('t', 40), 'inc_audio_1', 'clip_0001') $$, '42501', null, 'another phone cannot add audio to her SOS');
select public.incident_audio_add(jsonb_build_object('id', 'clip_0001', 'incidentId', 'inc_audio_1', 'at', 1797400000000, 'size', 90000, 'mime', 'audio/mp4', 'sha256', repeat('a', 64), 'manifest', repeat('b', 64), 'eph', repeat('E', 43), 'key', repeat('K', 80)));
select is((select count(*)::int from incident_audio), 1, 'the clip is stored');
select is(public.incident_audio_check('00000000-0000-0000-0000-00000000e001.' || repeat('s', 40), 'inc_audio_1', 'clip_0001'), 'stored', 'a retry of the same clip is recognised');
select is((select count(*)::int from incident_events where incident_id = 'inc_audio_1' and text = 'Audio clip received'), 1, 'the timeline shows that audio arrived');
reset role;

set local role anon;
select throws_ok($$ select id from incident_audio $$, '42501', null, 'nobody without an account can list clips');
select throws_ok($$ select public.incident_audio_check('a.b', 'inc_audio_1', 'x') $$, '42501', null, 'apps cannot call the upload check directly');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","aal":"aal1","role":"authenticated"}', true);
select is((select count(*)::int from incident_audio), 0, 'a responder without two-step sign-in sees no clips');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","aal":"aal2","role":"authenticated"}', true);
select is((select count(id)::int from incident_audio), 1, 'the district responder sees that a clip exists');
select throws_ok($$ select wrapped_key from incident_audio $$, '42501', null, 'the wrapped key is not readable, even for a responder');
select throws_ok($$ select public.incident_audio_open('clip_0001', 'x') $$, '22023', null, 'playing needs a written reason');
select is(public.incident_audio_open('clip_0001', 'Locating caller, active SOS') ->> 'incidentId', 'inc_audio_1', 'with a reason the clip opens');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","aal":"aal2","role":"authenticated"}', true);
select throws_ok($$ select public.incident_audio_open('clip_0001', 'Just checking this one') $$, '42501', null, 'a responder of another district cannot play it');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","aal":"aal2","role":"authenticated"}', true);
select throws_ok($$ select public.incident_audio_open('clip_0001', 'Just checking this one') $$, '42501', null, 'other staff cannot play it');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4","aal":"aal1","role":"authenticated"}', true);
select is((select count(id)::int from incident_audio), 1, 'she can see what was sent from her own SOS');
reset role;
select is((select count(*)::int from audit_log where action = 'incident.audio_play' and target = 'inc_audio_1/clip_0001' and reason = 'Locating caller, active SOS'), 1, 'exactly one play is in the audit log, with the reason');
update incident_audio set retention_until = now() - interval '1 day';
set local role service_role;
select is((select count(*)::int from public.incident_audio_expired()), 1, 'an expired clip is listed for deletion');
reset role;
select * from finish();
rollback;
