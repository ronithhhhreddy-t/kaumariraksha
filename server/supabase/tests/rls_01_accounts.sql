-- Accounts, consents, devices, role escalation, exposed functions, two-person approvals (pgTAP).
begin;
select plan(24);
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'asha@test.invalid'),
  ('00000000-0000-0000-0000-0000000000b1', 'bindu@test.invalid'),
  ('00000000-0000-0000-0000-0000000000e1', 'editor@test.invalid'),
  ('00000000-0000-0000-0000-0000000000f1', 'reviewer1@test.invalid'),
  ('00000000-0000-0000-0000-0000000000f2', 'reviewer2@test.invalid');
insert into user_roles values ('00000000-0000-0000-0000-0000000000e1', 'content_editor', null, null),
  ('00000000-0000-0000-0000-0000000000f1', 'reviewer', null, 'legal'), ('00000000-0000-0000-0000-0000000000f2', 'reviewer', null, 'clinical');
insert into approvals(kind, target, after, requested_by) values ('helpline', 'helpline:181', '{"number":"181"}', '00000000-0000-0000-0000-0000000000e1');

select is((select count(*)::int from profiles where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1')), 2, 'sign-up creates a profile');
select is((select count(*)::int from user_preferences where user_id = '00000000-0000-0000-0000-0000000000a1'), 1, 'sign-up creates preferences (demo mode on by default)');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select is((select count(*)::int from profiles), 1, 'a user sees only her own profile');
select lives_ok($$update profiles set name = 'Asha', preferred_lang = 'te' where id = '00000000-0000-0000-0000-0000000000a1'$$, 'she can edit her profile');
update profiles set name = 'x' where id = '00000000-0000-0000-0000-0000000000b1';
reset role;
select is((select name from profiles where id = '00000000-0000-0000-0000-0000000000b1'), '', 'she cannot edit another profile');
set local role authenticated;
select throws_ok($$update profiles set preferred_lang = 'fr' where id = '00000000-0000-0000-0000-0000000000a1'$$, '23514', null, 'language must be en / te / hi');
select lives_ok($$insert into user_consents(user_id, purpose, granted, policy_version) values ('00000000-0000-0000-0000-0000000000a1', 'location_sharing', true, '2026-11')$$, 'she records a consent');
select throws_ok($$update user_consents set granted = false$$, '42501', null, 'consents cannot be rewritten');
select throws_ok($$delete from user_consents$$, '42501', null, 'consents cannot be deleted');
select throws_ok($$insert into user_consents(user_id, purpose, granted, policy_version) values ('00000000-0000-0000-0000-0000000000b1', 'location_sharing', true, 'x')$$, '42501', null, 'cannot record a consent for someone else');
select throws_ok($$insert into devices(id, secret_hash, platform) values (gen_random_uuid(), repeat('a', 64), 'ios')$$, '42501', null, 'clients cannot register devices directly');
select throws_ok($$insert into user_roles values ('00000000-0000-0000-0000-0000000000a1', 'super_admin', null, null)$$, '42501', null, 'a user cannot grant herself a role');
select throws_ok($$select public.sos_ingest('{}'::jsonb)$$, '42501', null, 'signed-in users cannot call sos_ingest directly');
select throws_ok($$select public.tracking_payload('x')$$, '42501', null, 'signed-in users cannot read tracking payloads directly');
select throws_ok($$select public.rate_limit_hit('k', 1, 60)$$, '42501', null, 'rate limiter is server-only');

set local role anon;
set local request.jwt.claims = '{}';
select throws_ok($$select * from profiles$$, '42501', null, 'anonymous callers cannot read profiles');
select throws_ok($$select public.approve_change(1)$$, '42501', null, 'anonymous callers cannot approve changes (was possible in 0003)');
select throws_ok($$select public.sos_ingest('{}'::jsonb)$$, '42501', null, 'anonymous callers cannot call sos_ingest');

-- two-person rule for a helpline change
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","aal":"aal2"}';
select throws_ok($$select public.approve_change((select id from approvals where target = 'helpline:181'))$$, '42501', null, 'the editor cannot approve her own change');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","aal":"aal1"}';
select throws_ok($$select public.approve_change((select id from approvals where target = 'helpline:181'))$$, '42501', null, 'approving needs MFA');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","aal":"aal2"}';
select is(public.approve_change((select id from approvals where target = 'helpline:181')), 1, 'first reviewer approves (1 of 2)');
select throws_ok($$select public.approve_change((select id from approvals where target = 'helpline:181'))$$, null, null, 'the same reviewer cannot approve twice');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2","aal":"aal2"}';
select is(public.approve_change((select id from approvals where target = 'helpline:181')), 2, 'second reviewer approves (2 of 2)');
reset role;
select is((select status from approvals where target = 'helpline:181'), 'approved', 'a helpline change is approved only after two different reviewers');
select * from finish();
rollback;
