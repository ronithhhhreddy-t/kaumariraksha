-- Server message delivery (0013): idempotency, honest state machine for late / duplicate / out-of-order provider
-- callbacks, owner-only reads, webhook RPC is service-role only, WhatsApp opt-in by the contact herself.
-- W = woman, C = her active contact, X = stranger.
begin;
select plan(17);
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000a0501', 'w5@test.invalid'), ('00000000-0000-0000-0000-0000000c0501', 'c5@test.invalid'),
  ('00000000-0000-0000-0000-0000000d0501', 'x5@test.invalid');
insert into trusted_contacts(id, owner_id, name, phone_e164, priority, contact_user_id, status) values
  ('00000000-0000-0000-0000-0000000e0501', '00000000-0000-0000-0000-0000000a0501', 'Amma', '+915555500501', 1, '00000000-0000-0000-0000-0000000c0501', 'active');
insert into incidents(id, device_token, kind, user_id) values ('inc_md_1', 'dev', 'safety', '00000000-0000-0000-0000-0000000a0501');
insert into message_deliveries(id, idempotency_key, channel, purpose, provider, user_id, incident_id, recipient_masked, recipient_hash, state, provider_ref, expires_at) values
  ('00000000-0000-0000-0000-0000000f0501', repeat('a', 64), 'sms', 'emergency', 'twilio', '00000000-0000-0000-0000-0000000a0501', 'inc_md_1', '+91•••••0501', repeat('b', 64), 'accepted_by_provider', 'SM_TEST_1', now() + interval '30 minutes');
insert into escalation_records(incident_id, step, target_kind, channel, status, provider_ref, client_ref) values ('inc_md_1', 0, 'contact', 'server_sms', 'accepted_by_provider', 'SM_TEST_1', 'server-sms-0');

select throws_ok($$ insert into message_deliveries(idempotency_key, channel, purpose, provider, recipient_masked, recipient_hash, state, expires_at)
  values (repeat('a', 64), 'sms', 'emergency', 'twilio', 'x', repeat('c', 64), 'queued_server', now()) $$, '23505', null, 'the same message cannot be claimed twice (idempotency key)');
select throws_ok($$ insert into message_deliveries(idempotency_key, channel, purpose, provider, recipient_masked, recipient_hash, state, expires_at)
  values (repeat('d', 64), 'sms', 'emergency', 'twilio', 'x', repeat('c', 64), 'sent', now()) $$, '23514', null, 'only the honest state vocabulary is accepted');

select is((public.record_delivery_status('twilio', 'SM_TEST_1', 'delivered', 'delivered', null, 'delivered:1'))->>'state', 'delivered', 'a delivery receipt makes it delivered');
select is((public.record_delivery_status('twilio', 'SM_TEST_1', 'delivered', 'delivered', null, 'delivered:1'))->>'duplicate', 'true', 'the same callback twice is a duplicate');
select is((public.record_delivery_status('twilio', 'SM_TEST_1', 'accepted_by_provider', 'sent', null, 'sent:0'))->>'state', 'delivered', 'a late "sent" does not move it backwards');
select is((public.record_delivery_status('twilio', 'SM_TEST_1', 'failed', 'undelivered', '30003', 'undelivered:2'))->>'state', 'delivered', 'a final state is never left');
select is((select count(*)::int from message_delivery_events where delivery_id = '00000000-0000-0000-0000-0000000f0501'), 3, 'every distinct callback is kept in the audit trail');
select ok((select delivered_at is not null from message_deliveries where provider_ref = 'SM_TEST_1'), 'delivered_at is stamped');
select is((select status from escalation_records where provider_ref = 'SM_TEST_1'), 'delivered', 'the SOS record shows the same state');
select is((public.record_delivery_status('twilio', 'SM_UNKNOWN', 'delivered'))->>'ok', 'false', 'a callback for an unknown message changes nothing');
select throws_ok($$ select public.record_delivery_status('twilio', 'SM_TEST_1', 'read') $$, '22023', null, 'an unknown state is refused');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000a0501"}';
select is((select count(*)::int from message_deliveries), 1, 'she sees her own message status');
select throws_ok($$ select public.record_delivery_status('twilio', 'SM_TEST_1', 'failed') $$, '42501', null, 'apps cannot forge provider callbacks');
select throws_ok($$ update message_deliveries set state = 'delivered' $$, '42501', null, 'apps cannot change a status');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000d0501"}';
select is((select count(*)::int from message_deliveries) + (select count(*)::int from message_delivery_events), 0, 'a stranger sees no message or event');
select is(public.set_whatsapp_opt_in('00000000-0000-0000-0000-0000000a0501', true), false, 'a stranger cannot opt anyone in to WhatsApp');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000c0501"}';
select is(public.set_whatsapp_opt_in('00000000-0000-0000-0000-0000000a0501', true), true, 'the contact herself opts in to WhatsApp alerts');
select * from finish();
rollback;
