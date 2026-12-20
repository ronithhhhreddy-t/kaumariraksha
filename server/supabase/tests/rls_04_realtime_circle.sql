-- Realtime "circle" Presence channels (0012): only the woman and her ACTIVE trusted contacts may join
-- circle:<her id>; Presence only, no Broadcast; trusted_contacts is published; the environment guard is
-- service_role only. W = woman, C1 = active contact, C2 = invited (pending), X = stranger.
begin;
select plan(14);
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000a0401', 'w4@test.invalid'), ('00000000-0000-0000-0000-0000000c0401', 'c41@test.invalid'),
  ('00000000-0000-0000-0000-0000000c0402', 'c42@test.invalid'), ('00000000-0000-0000-0000-0000000d0401', 'x4@test.invalid');
insert into trusted_contacts(id, owner_id, name, phone_e164, priority, contact_user_id, status) values
  ('00000000-0000-0000-0000-0000000e0401', '00000000-0000-0000-0000-0000000a0401', 'Amma', '+915555500401', 1, '00000000-0000-0000-0000-0000000c0401', 'active'),
  ('00000000-0000-0000-0000-0000000e0402', '00000000-0000-0000-0000-0000000a0401', 'Ravi', '+915555500402', 2, '00000000-0000-0000-0000-0000000c0402', 'pending');

select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'trusted_contacts'),
  'trusted_contacts is in the realtime publication');

set local role authenticated;
set local realtime.topic = 'circle:00000000-0000-0000-0000-0000000a0401';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000a0401"}';
select lives_ok($$ insert into realtime.messages(topic, extension, payload) values ('circle:00000000-0000-0000-0000-0000000a0401', 'presence', '{}') $$,
  'the woman can track Presence in her own circle');
select throws_ok($$ insert into realtime.messages(topic, extension, payload) values ('circle:00000000-0000-0000-0000-0000000a0401', 'broadcast', '{}') $$,
  '42501', null, 'Broadcast is not allowed in a circle (no injected messages)');
select is((select count(*)::int from realtime.messages), 1, 'she can read her circle''s Presence');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000c0401"}';
select lives_ok($$ insert into realtime.messages(topic, extension, payload) values ('circle:00000000-0000-0000-0000-0000000a0401', 'presence', '{}') $$,
  'an ACTIVE trusted contact can join her circle');
select is((select count(*)::int from realtime.messages), 2, 'the active contact reads the circle''s Presence');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000c0402"}';
select throws_ok($$ insert into realtime.messages(topic, extension, payload) values ('circle:00000000-0000-0000-0000-0000000a0401', 'presence', '{}') $$,
  '42501', null, 'an invited (pending) contact cannot join yet');
select is((select count(*)::int from realtime.messages), 0, 'the pending contact reads nothing');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000d0401"}';
select throws_ok($$ insert into realtime.messages(topic, extension, payload) values ('circle:00000000-0000-0000-0000-0000000a0401', 'presence', '{}') $$,
  '42501', null, 'a stranger cannot join her circle');
select is((select count(*)::int from realtime.messages), 0, 'a stranger reads nothing');

set local realtime.topic = 'circle:';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000a0401"}';
select is(private.can_join_circle('circle:'), false, 'an empty circle topic is refused');
select is(private.can_join_circle('incident:inc_x'), false, 'other topics are not circles');

reset role;
update trusted_contacts set status = 'removed' where id = '00000000-0000-0000-0000-0000000e0401';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000c0401"}';
select is(private.can_join_circle('circle:00000000-0000-0000-0000-0000000a0401'), false, 'a removed contact loses circle access at once');

select throws_ok($$ select public.app_environment_name() $$, '42501', null, 'signed-in users cannot read the environment guard');
select * from finish();
rollback;
