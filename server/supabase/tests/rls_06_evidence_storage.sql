-- Encrypted evidence storage (0014): private bucket; owner-only folders; no overwrite; reading needs a live share;
-- shares only to active contacts, expiring and revocable; no admin read path; audit written by the database.
-- W = woman, C = active contact, X = stranger, SA = super admin with MFA.
begin;
select plan(24);
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000a0601', 'w6@test.invalid'), ('00000000-0000-0000-0000-0000000c0601', 'c6@test.invalid'),
  ('00000000-0000-0000-0000-0000000d0601', 'x6@test.invalid'), ('00000000-0000-0000-0000-0000000f0601', 'sa6@test.invalid');
insert into user_roles values ('00000000-0000-0000-0000-0000000f0601', 'super_admin', null, null);
insert into trusted_contacts(id, owner_id, name, phone_e164, priority, contact_user_id, status) values
  ('00000000-0000-0000-0000-0000000e0601', '00000000-0000-0000-0000-0000000a0601', 'Amma', '+915555500601', 1, '00000000-0000-0000-0000-0000000c0601', 'active');
insert into incidents(id, device_token, kind, user_id) values ('inc_ev_1', 'dev', 'safety', '00000000-0000-0000-0000-0000000a0601'), ('inc_ev_x', 'dev', 'safety', '00000000-0000-0000-0000-0000000d0601');

select is((select public from storage.buckets where id = 'sos-evidence'), false, 'the sos-evidence bucket is private');
select is((select allowed_mime_types from storage.buckets where id = 'sos-evidence'), array['application/octet-stream'], 'only opaque ciphertext is accepted');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000a0601"}';
select lives_ok($$ insert into evidence_keys(public_key, key_id) values (repeat('A', 43), 'keyw0001') $$, 'she registers her device public key');
select lives_ok($$ insert into evidence_items(id, incident_id, kind, size_bytes, chunk_size, chunk_count, manifest_sha256, content_hmac, key_id)
  values ('00000000-0000-0000-0000-0000000b0601', 'inc_ev_1', 'audio', 2000000, 1048576, 2, repeat('1', 64), repeat('2', 64), 'keyw0001') $$, 'she creates an evidence record for her SOS');
select throws_ok($$ insert into evidence_items(id, incident_id, kind, size_bytes, chunk_size, chunk_count, manifest_sha256, content_hmac, key_id)
  values ('00000000-0000-0000-0000-0000000b0602', 'inc_ev_x', 'audio', 10, 1048576, 1, repeat('1', 64), repeat('3', 64), 'keyw0001') $$, '42501', null, 'she cannot attach evidence to someone else''s incident');
select throws_ok($$ insert into evidence_items(id, kind, size_bytes, chunk_size, chunk_count, manifest_sha256, content_hmac, key_id)
  values ('00000000-0000-0000-0000-0000000b0603', 'audio', 10, 1048576, 1, repeat('1', 64), repeat('2', 64), 'keyw0001') $$, '23505', null, 'the same file twice is refused (dedupe)');
select lives_ok($$ insert into storage.objects(bucket_id, name) values ('sos-evidence', '00000000-0000-0000-0000-0000000a0601/00000000-0000-0000-0000-0000000b0601/c000001') $$, 'she uploads chunk 1 into her own folder');
select throws_ok($$ insert into storage.objects(bucket_id, name) values ('sos-evidence', '00000000-0000-0000-0000-0000000d0601/00000000-0000-0000-0000-0000000b0601/c000002') $$, '42501', null, 'not into another user''s folder');
select throws_ok($$ insert into storage.objects(bucket_id, name) values ('sos-evidence', '00000000-0000-0000-0000-0000000a0601/00000000-0000-0000-0000-0000000b0601/../x') $$, '42501', null, 'odd object names are refused');
select is((select count(*)::int from storage.objects where bucket_id = 'sos-evidence'), 1, 'she can list her chunks (resume)');
select lives_ok($$ insert into evidence_key_wraps(evidence_id, recipient_id, eph_public, wrapped_key, key_id) values ('00000000-0000-0000-0000-0000000b0601', '00000000-0000-0000-0000-0000000a0601', repeat('E', 43), repeat('K', 80), 'keyw0001') $$, 'her own key wrap (no expiry)');
select lives_ok($$ update evidence_items set chunks_uploaded = 2, status = 'complete', completed_at = now() where id = '00000000-0000-0000-0000-0000000b0601' $$, 'she marks the upload complete');
select throws_ok($$ insert into storage.objects(bucket_id, name) values ('sos-evidence', '00000000-0000-0000-0000-0000000a0601/00000000-0000-0000-0000-0000000b0601/c000002') $$, '42501', null, 'a completed item takes no more chunks');
select is((public.evidence_open('00000000-0000-0000-0000-0000000b0601'))->'wrap'->>'keyId', 'keyw0001', 'she opens it and gets her wrapped key');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000c0601"}';
select is((select count(*)::int from storage.objects where bucket_id = 'sos-evidence') + (select count(*)::int from evidence_items), 0, 'her contact sees nothing before a share');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000a0601"}';
select throws_ok($$ insert into evidence_key_wraps(evidence_id, recipient_id, eph_public, wrapped_key, key_id) values ('00000000-0000-0000-0000-0000000b0601', '00000000-0000-0000-0000-0000000c0601', repeat('E', 43), repeat('K', 80), 'keyc0001') $$, '42501', null, 'a share without an expiry is refused');
select throws_ok($$ insert into evidence_key_wraps(evidence_id, recipient_id, eph_public, wrapped_key, key_id, expires_at) values ('00000000-0000-0000-0000-0000000b0601', '00000000-0000-0000-0000-0000000d0601', repeat('E', 43), repeat('K', 80), 'keyx0001', now() + interval '1 day') $$, '42501', null, 'she cannot share with a stranger');
select lives_ok($$ insert into evidence_key_wraps(evidence_id, recipient_id, eph_public, wrapped_key, key_id, expires_at) values ('00000000-0000-0000-0000-0000000b0601', '00000000-0000-0000-0000-0000000c0601', repeat('E', 43), repeat('K', 80), 'keyc0001', now() + interval '1 day') $$, 'she shares with her active contact for one day');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000c0601"}';
select is((select count(*)::int from storage.objects where bucket_id = 'sos-evidence'), 1, 'the contact can now read the ciphertext');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000a0601"}';
update evidence_key_wraps set revoked_at = now() where recipient_id = '00000000-0000-0000-0000-0000000c0601';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000c0601"}';
select throws_ok($$ select public.evidence_open('00000000-0000-0000-0000-0000000b0601') $$, '42501', null, 'after she revokes, the contact cannot open it');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000f0601","aal":"aal2"}';
select is((select count(*)::int from storage.objects where bucket_id = 'sos-evidence') + (select count(*)::int from evidence_items) + (select count(*)::int from evidence_key_wraps), 0,
  'a super admin with MFA has no read path to evidence');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000d0601"}';
select throws_ok($$ select public.evidence_open('00000000-0000-0000-0000-0000000b0601') $$, '42501', null, 'a stranger cannot open it');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000a0601"}';
select is((select string_agg(action, ',' order by id) from evidence_access_log), 'upload_started,upload_completed,download,share,revoke', 'the audit trail is written by the database');
select throws_ok($$ insert into evidence_access_log(evidence_id, action) values ('00000000-0000-0000-0000-0000000b0601', 'download') $$, '42501', null, 'apps cannot write or forge audit entries');
select * from finish();
rollback;
