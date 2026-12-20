-- Bluetooth relay inbox (0015): a phone registers its relay signing key with its device credential; only the
-- service role (relay-inbox Edge Function, after signature + decryption) can ingest; replays are dropped; a packet
-- can never touch another device's SOS; revoked devices are refused; keys rate limited per device.
begin;
select plan(15);
set local role anon;
select is(public.register_relay_key('00000000-0000-0000-0000-00000000d701.' || repeat('s', 40), repeat('K', 43), 'android'), true, 'a phone registers its relay key with its device credential');
select throws_ok($$ select public.register_relay_key('00000000-0000-0000-0000-00000000d701.' || repeat('x', 40), repeat('L', 43)) $$, '42501', null, 'a wrong device secret cannot replace the key');
select throws_ok($$ select public.register_relay_key('00000000-0000-0000-0000-00000000d701.' || repeat('s', 40), 'short') $$, '22023', null, 'a malformed key is refused');
select throws_ok($$ select public.relay_ingest('pkt_relay_01', '00000000-0000-0000-0000-00000000d701', 1, '{}') $$, '42501', null, 'apps cannot ingest relay packets directly');
select throws_ok($$ select * from relay_packets $$, '42501', null, 'apps cannot read the relay packet log');
reset role;

set local role service_role;
select is(public.relay_key_for('00000000-0000-0000-0000-00000000d701'), repeat('K', 43), 'the server reads the REGISTERED key');
select is((public.relay_ingest('pkt_relay_01', '00000000-0000-0000-0000-00000000d701', 2,
  '{"incidentId":"inc_relay_1","kind":"safety","silent":true,"lat":17.4,"lng":78.5,"acc":30,"t":1797400000000,"battery":0.4}'))->>'created', 'true', 'a verified packet creates that device''s SOS');
select is((select source || '/' || phase || '/' || demo::text from incidents where id = 'inc_relay_1'), 'ble_relay/active/true', 'marked as a Bluetooth relay SOS (demo device stays demo)');
select is((select count(*)::int from incident_locations where incident_id = 'inc_relay_1' and src = 'ble_relay'), 1, 'the relayed location is stored once');
select is((public.relay_ingest('pkt_relay_01', '00000000-0000-0000-0000-00000000d701', 3, '{"incidentId":"inc_relay_1"}'))->>'duplicate', 'true', 'the same packet again is a duplicate (replay dropped)');
insert into devices(id, secret_hash, platform) values ('00000000-0000-0000-0000-00000000d702', repeat('a', 64), 'ios');
select throws_ok($$ select public.relay_ingest('pkt_relay_02', '00000000-0000-0000-0000-00000000d702', 1, '{"incidentId":"inc_relay_1"}') $$, '42501', null, 'a packet cannot touch another device''s SOS');
update devices set revoked_at = now() where id = '00000000-0000-0000-0000-00000000d701';
select is(public.relay_key_for('00000000-0000-0000-0000-00000000d701'), null, 'a revoked device has no relay key');
select throws_ok($$ select public.relay_ingest('pkt_relay_03', '00000000-0000-0000-0000-00000000d701', 1, '{"incidentId":"inc_relay_1"}') $$, '42501', null, 'packets from a revoked device are refused');
reset role;

set local role anon;
select public.register_relay_key('00000000-0000-0000-0000-00000000d704.' || repeat('r', 40), repeat('R', 43), 'ios', false);
reset role;
select is((select is_demo from devices where id = '00000000-0000-0000-0000-00000000d704'), false, 'a real (non-demo) phone registering its key first is NOT marked demo');
set local role anon;
select throws_ok($$ select public.register_relay_key('00000000-0000-0000-0000-00000000d703.' || repeat('t', 40), repeat('M', 43)) from generate_series(1, 7) $$, '54000', null, 'key registration is rate limited per device');
reset role;
select * from finish();
rollback;
