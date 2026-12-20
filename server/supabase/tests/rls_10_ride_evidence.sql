-- Cab Safety / Ride Evidence (0020): her rides are hers; staff see a ride only when she shared it with the support
-- team (their district, two-step sign-in) or it is linked to an SOS they can see; vehicle photos stay in her folder.
begin;
select plan(13);
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'her@x.test'), ('00000000-0000-0000-0000-0000000000b2', 'stranger@x.test'),
  ('00000000-0000-0000-0000-0000000000b3', 'resp@x.test'), ('00000000-0000-0000-0000-0000000000b4', 'resp2@x.test');
insert into user_roles(user_id, role, district) values
  ('00000000-0000-0000-0000-0000000000b3', 'responder', 'vsp'), ('00000000-0000-0000-0000-0000000000b4', 'responder', 'asr');
insert into trips(id, user_id, kind, vehicle_plate, vehicle_model, district, share_with_support) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000b1', 'cab', 'AP 31 TX 1234', 'Dzire', 'vsp', true),
  ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-0000000000b1', 'cab', 'AP 31 TX 9999', 'Etios', 'vsp', false);
insert into trip_share_events(trip_id, contact_label, channel, status) values ('00000000-0000-0000-0000-00000000c001', 'Amma', 'sms', 'sent_to_carrier');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","aal":"aal1","role":"authenticated"}', true);
select is((select count(*)::int from trips), 2, 'she sees both of her rides');
select is((select count(*)::int from trip_share_events), 1, 'she sees who her ride was sent to');
select lives_ok($$ insert into trips(user_id, kind, vehicle_plate, plate_source, ocr_confidence) values ('00000000-0000-0000-0000-0000000000b1', 'cab', 'TS 09 AB 1111', 'ocr_corrected', 0.55) $$, 'she can record a ride with an OCR-corrected plate');
select throws_ok($$ insert into trips(user_id, kind, vehicle_plate) values ('00000000-0000-0000-0000-0000000000b2', 'cab', 'X') $$, '42501', null, 'she cannot record a ride for someone else');
select throws_ok($$ insert into trips(user_id, kind, photo_path) values ('00000000-0000-0000-0000-0000000000b1', 'cab', '../../etc/passwd') $$, '23514', null, 'a photo path must be her-folder/uuid.jpg');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","aal":"aal2","role":"authenticated"}', true);
select is((select count(*)::int from trips), 0, 'a stranger sees none of her rides');
select is((select count(*)::int from trip_share_events), 0, 'a stranger sees no share records');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3","aal":"aal1","role":"authenticated"}', true);
select is((select count(*)::int from trips), 0, 'a responder without two-step sign-in sees no rides');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3","aal":"aal2","role":"authenticated"}', true);
select is((select vehicle_plate from trips), 'AP 31 TX 1234', 'the district responder sees only the ride she shared with the support team');
select is((select count(*)::int from trip_share_events), 1, 'and its share records');
update trips set vehicle_plate = 'XX';
select is((select vehicle_plate from trips), 'AP 31 TX 1234', 'staff cannot change what she recorded (the update touches no row)');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b4","aal":"aal2","role":"authenticated"}', true);
select is((select count(*)::int from trips), 0, 'a responder of another district sees none');
reset role;
select ok((select count(*) from audit_log where action like 'trips.%') >= 3, 'ride changes are in the audit log (metadata only)');
select * from finish();
rollback;
