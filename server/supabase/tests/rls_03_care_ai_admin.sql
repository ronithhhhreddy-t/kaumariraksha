-- Care data, ASHA consent, schemes, AI operations privacy, notifications, invitations, retention, audit (pgTAP).
begin;
select plan(30);
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000aa11', 'w@test.invalid'), ('00000000-0000-0000-0000-00000000dd11', 'x@test.invalid'),
  ('00000000-0000-0000-0000-00000000a5a1', 'asha1@test.invalid'), ('00000000-0000-0000-0000-00000000a5a2', 'asha2@test.invalid'),
  ('00000000-0000-0000-0000-00000000f111', 'reviewer@test.invalid'), ('00000000-0000-0000-0000-00000000f222', 'analyst@test.invalid'),
  ('00000000-0000-0000-0000-00000000f333', 'auditor@test.invalid'), ('00000000-0000-0000-0000-00000000f444', 'dadmin@test.invalid');
insert into user_roles values ('00000000-0000-0000-0000-00000000a5a1', 'asha_worker', 'vsp', null), ('00000000-0000-0000-0000-00000000a5a2', 'asha_worker', 'vsp', null),
  ('00000000-0000-0000-0000-00000000f111', 'reviewer', null, 'legal'), ('00000000-0000-0000-0000-00000000f222', 'analyst', null, null),
  ('00000000-0000-0000-0000-00000000f333', 'auditor', null, null), ('00000000-0000-0000-0000-00000000f444', 'district_admin', 'vsp', null);
insert into child_profiles(id, guardian_id, name, dob) values ('00000000-0000-0000-0000-0000000c1d01', '00000000-0000-0000-0000-00000000aa11', 'Chinni', date '2026-03-01');
insert into asha_links(mother_device, mother_user_id, asha_id, consent, district) values ('dev-w', '00000000-0000-0000-0000-00000000aa11', '00000000-0000-0000-0000-00000000a5a1', true, 'vsp');
insert into schemes(id, name, level, verification, official_url) values ('pmmvy', '{"en":"PMMVY"}', 'central', 'verified', 'https://wcd.gov.in/');
insert into ai_model_versions(id, component, version) values ('sakhi-brain@4.0.0', 'sakhi_brain', '4.0.0');
insert into ai_evaluation_runs(model_id, suite, split, total, passed) values ('sakhi-brain@4.0.0', 'holdout1', 'holdout_first_run', 40, 24);
insert into bulletins(district, title, severity, status) values ('vsp', '{"en":"Rain"}', 'orange', 'live'), ('vsp', '{"en":"Draft"}', 'red', 'draft'), ('akp', '{"en":"AKP draft"}', 'yellow', 'draft');
insert into safe_spaces(name, district, status) values ('Pharmacy A', 'vsp', 'approved'), ('Shop B', 'vsp', 'pending');
insert into incidents(id, device_token, district, kind, closed_at) values ('inc_old', 'd', 'vsp', 'safety', now() - interval '40 days');
insert into incident_locations(incident_id, lat, lng) values ('inc_old', 17.7, 83.3);
insert into notifications(user_id, kind, title) values ('00000000-0000-0000-0000-00000000aa11', 'system', 'Welcome');
insert into trusted_contacts(id, owner_id, name, phone_e164, priority) values ('00000000-0000-0000-0000-0000000c0011', '00000000-0000-0000-0000-00000000aa11', 'Didi', '+915555500011', 1);
insert into contact_invitations(contact_id, token_hash, expires_at) values ('00000000-0000-0000-0000-0000000c0011', encode(extensions.digest('invite-token-1', 'sha256'), 'hex'), now() + interval '1 day');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000dd11"}';
select is((select count(*)::int from child_profiles) + (select count(*)::int from maternal_profiles) + (select count(*)::int from medical_records), 0, 'a stranger sees no child, maternal or medical data');
select is((select count(*)::int from scheme_applications), 0, 'nor anyone''s scheme applications');
select isnt(public.accept_contact_invitation('invite-token-1'), null::uuid, 'the invited person accepts with the token');
select throws_ok($$select public.accept_contact_invitation('invite-token-1')$$, '22023', null, 'an invitation works only once');
select throws_ok($$select public.accept_contact_invitation('wrong-token')$$, '22023', null, 'a wrong invitation token fails');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000aa11"}';
select is((select count(*)::int from child_profiles), 1, 'a guardian sees her child');
select is((select status from trusted_contacts where id = '00000000-0000-0000-0000-0000000c0011'), 'active', 'the accepted contact is now active');
select lives_ok($$insert into scheme_applications(user_id, scheme_id) values ('00000000-0000-0000-0000-00000000aa11', 'pmmvy')$$, 'she tracks an application');
select throws_ok($$insert into scheme_applications(user_id, scheme_id, status) values ('00000000-0000-0000-0000-00000000aa11', 'pmmvy', 'approved')$$, '23514', null, 'the app cannot mark an application "approved" — only "approved_reported" by her');
select lives_ok($$insert into ai_flags(reporter_kind, reporter_id, category) values ('user', '00000000-0000-0000-0000-00000000aa11', 'wrong_answer')$$, 'she flags a wrong answer without sharing text');
select throws_ok($$insert into ai_flags(reporter_kind, reporter_id, category, consented_excerpt, excerpt) values ('user', '00000000-0000-0000-0000-00000000aa11', 'unsafe', true, 'my message')$$, '42501', null, 'an excerpt needs her ai_feedback consent first');
insert into user_consents(user_id, purpose, granted, policy_version) values ('00000000-0000-0000-0000-00000000aa11', 'ai_feedback', true, '2026-11');
select lives_ok($$insert into ai_flags(reporter_kind, reporter_id, category, consented_excerpt, excerpt) values ('user', '00000000-0000-0000-0000-00000000aa11', 'unsafe', true, 'my message')$$, 'with consent the excerpt is accepted');
select throws_ok($$insert into ai_tool_calls(tool, event) values ('request_sos', 'proposed')$$, '42501', null, 'tool-call diagnostics need the diagnostics consent');
select throws_ok($$insert into notifications(user_id, kind, title) values ('00000000-0000-0000-0000-00000000aa11', 'system', 'spoof')$$, '42501', null, 'apps cannot create notifications');
select lives_ok($$update notifications set read_at = now()$$, 'she marks her notifications read');
select is((select count(*)::int from audit_log), 0, 'an app user cannot read the audit log');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a5a1","aal":"aal2"}';
select is((select count(*)::int from asha_links), 1, 'her ASHA sees the consented link');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a5a2","aal":"aal2"}';
select is((select count(*)::int from asha_links), 0, 'another ASHA worker does not');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000aa11"}';
select lives_ok($$update asha_links set withdrawn_at = now(), consent = false where mother_user_id = '00000000-0000-0000-0000-00000000aa11'$$, 'she withdraws consent');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a5a1","aal":"aal2"}';
select is((select count(*)::int from asha_links), 0, 'after withdrawal her ASHA sees nothing');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000f111","aal":"aal2"}';
select is((select count(*)::int from ai_flags), 2, 'the AI reviewer sees the flag queue');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000f222","aal":"aal2"}';
select throws_ok($$update ai_evaluation_runs set passed = 40$$, '42501', null, 'evaluation results cannot be edited (first-run scores stay honest)');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000f333","aal":"aal2"}';
select ok((select count(*)::int from audit_log) > 0, 'the auditor reads the audit log');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000f444","aal":"aal2"}';
select is((select count(*)::int from bulletins), 2, 'a district admin sees live + her district''s drafts, not other districts');

set local role anon;
set local request.jwt.claims = '{}';
select is((select count(*)::int from bulletins), 1, 'the public sees only live bulletins');
select is((select count(*)::int from safe_spaces), 1, 'the public sees only approved safe spaces');
select is((select count(*)::int from schemes), 1, 'schemes are public reference data');

reset role;
select throws_ok($$insert into ai_evaluation_runs(model_id, suite, split, total, passed) values ('sakhi-brain@4.0.0', 'holdout1', 'holdout_first_run', 40, 40)$$, '23505', null, 'a second "first run" for the same suite is impossible');
select is((public.run_retention() ->> 'incident_locations')::int, 1, 'retention removes trails of incidents closed > 30 days ago');
select is(public.audit_verify(), null::bigint, 'audit chain is intact');
select * from finish();
rollback;
