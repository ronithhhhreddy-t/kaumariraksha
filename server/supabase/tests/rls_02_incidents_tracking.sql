-- SOS ingest ownership, incident visibility per role and district, tracking links, contact responses,
-- invitations (pgTAP). W = woman, C1 = trusted contact with an account, X = stranger,
-- RV / RA = responders in Visakhapatnam / Anakapalli, SA = super admin, AN = analyst.
begin;
select plan(38);
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000aa01', 'w@test.invalid'), ('00000000-0000-0000-0000-00000000cc01', 'c1@test.invalid'),
  ('00000000-0000-0000-0000-00000000dd01', 'x@test.invalid'), ('00000000-0000-0000-0000-00000000ee01', 'rv@test.invalid'),
  ('00000000-0000-0000-0000-00000000ee02', 'ra@test.invalid'), ('00000000-0000-0000-0000-00000000ff01', 'sa@test.invalid'),
  ('00000000-0000-0000-0000-00000000ff02', 'an@test.invalid');
update profiles set name = 'Sravani Devi' where id = '00000000-0000-0000-0000-00000000aa01';
insert into user_roles values ('00000000-0000-0000-0000-00000000ee01', 'responder', 'vsp', null), ('00000000-0000-0000-0000-00000000ee02', 'responder', 'akp', null),
  ('00000000-0000-0000-0000-00000000ff01', 'super_admin', null, null), ('00000000-0000-0000-0000-00000000ff02', 'analyst', null, null);
insert into trusted_contacts(id, owner_id, name, phone_e164, priority, contact_user_id, status) values
  ('00000000-0000-0000-0000-0000000c0001', '00000000-0000-0000-0000-00000000aa01', 'Amma', '+915555500001', 1, '00000000-0000-0000-0000-00000000cc01', 'active'),
  ('00000000-0000-0000-0000-0000000c0002', '00000000-0000-0000-0000-00000000aa01', 'Ravi', '+915555500002', 2, null, 'pending');

/* ── ingest (as the sos Edge Function would) ── */
set local role service_role;
select is((public.sos_ingest(jsonb_build_object(
  'deviceToken', '11111111-1111-1111-1111-111111111111.' || repeat('s', 40), 'incidentId', 'inc_test_0001', 'userId', '00000000-0000-0000-0000-00000000aa01',
  'kind', 'safety', 'source', 'hold', 'phase', 'active', 'demo', true, 'startedAt', 1764000000000, 'battery', 0.42, 'network', '4g',
  'location', jsonb_build_object('lat', 17.7231, 'lng', 83.3012, 'acc', 12, 't', 1764000000000),
  'trail', jsonb_build_array(jsonb_build_object('lat', 17.7231, 'lng', 83.3012, 'acc', 12, 't', 1764000000000), jsonb_build_object('lat', 17.7236, 'lng', 83.3016, 'acc', 9, 't', 1764000005000)),
  'events', jsonb_build_array(jsonb_build_object('id', 'e1', 't', 1764000000000, 'kind', 'warn', 'origin', 'user', 'text', 'SOS triggered by hold')),
  'escalations', jsonb_build_array(jsonb_build_object('id', 'sms-0', 'step', 0, 'channel', 'sms_composer', 'status', 'composer_opened', 'target', 'contact'))
)) ->> 'created')::boolean, true, 'a new device can create its first incident');
select is((select district from incidents where id = 'inc_test_0001'), 'vsp', 'district comes from the coordinates');
select is((public.sos_ingest(jsonb_build_object('deviceToken', '11111111-1111-1111-1111-111111111111.' || repeat('s', 40), 'incidentId', 'inc_test_0001', 'phase', 'active', 'demo', false,
  'events', jsonb_build_array(jsonb_build_object('id', 'e1', 't', 1764000000000, 'kind', 'warn', 'origin', 'user', 'text', 'SOS triggered by hold'))
)) ->> 'created')::boolean, false, 'the same device updates its incident');
select is((select count(*)::int from incident_events where incident_id = 'inc_test_0001'), 1, 'a resent event is not duplicated');
select is((select demo from incidents where id = 'inc_test_0001'), true, 'a demo incident can never be switched to real');
select is((select status from escalation_records where incident_id = 'inc_test_0001'), 'composer_opened', 'an opened composer is recorded as composer_opened, not sent');
select throws_ok($$select public.sos_ingest(jsonb_build_object('deviceToken', '11111111-1111-1111-1111-111111111111.' || repeat('x', 40), 'incidentId', 'inc_test_0001'))$$, '42501', null, 'a wrong device secret is refused');
select throws_ok($$select public.sos_ingest(jsonb_build_object('deviceToken', '22222222-2222-2222-2222-222222222222.' || repeat('t', 40), 'incidentId', 'inc_test_0001'))$$, '42501', null, 'another device cannot overwrite the incident');
select throws_ok($$select public.sos_ingest(jsonb_build_object('deviceToken', 'not-a-token', 'incidentId', 'inc_test_0002'))$$, '22023', null, 'a malformed device token is refused');
select throws_ok($$select public.sos_ingest(jsonb_build_object('deviceToken', '33333333-3333-3333-3333-333333333333.short', 'incidentId', 'inc_test_0003'))$$, '22023', null, 'a short device secret is refused');

/* ── who sees it ── */
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000aa01"}';
select is((select count(*)::int from incidents), 1, 'she sees her incident');
update incidents set status = 'resolved' where id = 'inc_test_0001';
reset role;
select is((select status from incidents where id = 'inc_test_0001'), 'new', 'she cannot edit it through the API (only via the sos function)');
set local role authenticated;
select is((select count(*)::int from incident_locations), 2, 'she sees her trail');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000cc01"}';
select is((select count(*)::int from incidents), 1, 'her active trusted contact sees the open incident');
select is((select count(*)::int from incident_locations), 2, 'and its trail');
select is((select count(*)::int from trusted_contacts), 1, 'the contact sees only the row that names him, not her whole list');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000dd01"}';
select is((select count(*)::int from incidents) + (select count(*)::int from incident_locations) + (select count(*)::int from incident_events), 0, 'a stranger sees nothing');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000ee01","aal":"aal2"}';
select is((select count(*)::int from incidents), 1, 'responder of that district with MFA sees it');
update incidents set status = 'acknowledged' where id = 'inc_test_0001';
reset role;
select is((select status from incidents where id = 'inc_test_0001'), 'acknowledged', 'responder updates the workflow status');
set local role authenticated;
select throws_ok($$update incidents set duress = false where id = 'inc_test_0001'$$, '42501', null, 'responder cannot change the duress flag or any device field');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000ee01","aal":"aal1"}';
select is((select count(*)::int from incidents), 0, 'without MFA the responder sees nothing');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000ee02","aal":"aal2"}';
select is((select count(*)::int from incidents), 0, 'a responder of another district sees nothing');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000ff02","aal":"aal2"}';
select is((select count(*)::int from incidents), 0, 'an analyst never sees incident rows');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000ff01","aal":"aal2"}';
select is((select count(*)::int from incidents), 1, 'super admin with MFA sees it');
reset role;
select is((select count(*)::int from audit_log where action = 'incident.update' and target = 'inc_test_0001'), 1, 'the responder''s status change is in the audit log');

/* ── tracking links and contact responses ── */
set local role service_role;
select lives_ok($$select public.tracking_link_create('inc_test_0001', encode(extensions.digest('tok-amma-000000000000000000000000', 'sha256'), 'hex'), '00000000-0000-0000-0000-0000000c0001', 'Amma', 60)$$, 'server creates a link for contact 1');
select is((public.tracking_payload(encode(extensions.digest('tok-amma-000000000000000000000000', 'sha256'), 'hex')) ->> 'name'), 'Sravani', 'the link shows her first name only');
select ok(not (public.tracking_payload(encode(extensions.digest('tok-amma-000000000000000000000000', 'sha256'), 'hex')) ? 'duress'), 'the link never reveals the duress flag');
select is(jsonb_array_length(public.tracking_payload(encode(extensions.digest('tok-amma-000000000000000000000000', 'sha256'), 'hex')) -> 'trail'), 2, 'the link shows the movement history');
insert into tracking_links (incident_id, token_hash, created_at, expires_at) values ('inc_test_0001', encode(extensions.digest('tok-old', 'sha256'), 'hex'), now() - interval '3 hours', now() - interval '1 hour');
select is(public.tracking_payload(encode(extensions.digest('tok-old', 'sha256'), 'hex')) ->> 'reason', 'expired', 'an expired link shows nothing');
select is(public.tracking_payload(encode(extensions.digest('guess', 'sha256'), 'hex')) ->> 'reason', 'invalid', 'a guessed token shows nothing');
select is((public.contact_respond(encode(extensions.digest('tok-amma-000000000000000000000000', 'sha256'), 'hex'), 'cannot_help') ->> 'stopsEscalation')::boolean, false, '"I cannot help" does not stop escalation');
select is((public.contact_respond(encode(extensions.digest('tok-amma-000000000000000000000000', 'sha256'), 'hex'), 'on_my_way') ->> 'stopsEscalation')::boolean, true, '"I am on my way" stops escalation');
select is((select ack_status from incidents where id = 'inc_test_0001'), 'on_my_way', 'incident shows the acknowledgement');
select throws_ok($$select public.contact_respond(encode(extensions.digest('tok-old', 'sha256'), 'hex'), 'on_my_way')$$, '42501', null, 'an expired link cannot acknowledge');

/* ── after the incident closes, contacts lose access after 1 h ── */
reset role;
update incidents set closed_at = now() - interval '2 hours', phase = 'resolved' where id = 'inc_test_0001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000cc01"}';
select is((select count(*)::int from incidents), 0, 'a contact cannot see an incident closed more than 1 h ago');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000aa01"}';
select throws_ok($$update trusted_contacts set contact_user_id = '00000000-0000-0000-0000-00000000dd01'$$, '42501', null, 'she cannot link an account to a contact without his acceptance');
reset role;
select public.sos_ingest(jsonb_build_object('deviceToken', '11111111-1111-1111-1111-111111111111.' || repeat('s', 40), 'incidentId', 'inc_test_0001', 'phase', 'active'));
select is((select phase from incidents where id = 'inc_test_0001'), 'resolved', 'a late "active" retry cannot reopen a closed incident');
select * from finish();
rollback;
