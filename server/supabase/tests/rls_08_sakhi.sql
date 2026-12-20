-- Sakhi v7 (0017): owner-only conversations, consent-gated history sync, no staff read path, no edits to
-- messages, tool history without arguments, generation jobs server-only, knowledge only from registered
-- sources, export / erase of her own data.  W = woman, X = stranger, CE = content editor (MFA), SA = super admin.
begin;
select plan(26);
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000a0801', 'w8@test.invalid'), ('00000000-0000-0000-0000-0000000d0801', 'x8@test.invalid'),
  ('00000000-0000-0000-0000-0000000e0801', 'ce8@test.invalid'), ('00000000-0000-0000-0000-0000000f0801', 'sa8@test.invalid');
insert into user_roles values ('00000000-0000-0000-0000-0000000e0801', 'content_editor', null, null), ('00000000-0000-0000-0000-0000000f0801', 'super_admin', null, null);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000a0801"}';
select throws_ok($$ insert into sakhi_conversations(id, title) values ('00000000-0000-0000-0000-0000000b0801', 'x') $$, '42501', null, 'no history on the server without her sync consent');
select lives_ok($$ insert into user_consents(user_id, purpose, granted, policy_version) values ('00000000-0000-0000-0000-0000000a0801', 'sakhi_history_sync', true, 'v7') $$, 'she turns on history sync');
select lives_ok($$ insert into sakhi_conversations(id, title, lang) values ('00000000-0000-0000-0000-0000000b0801', 'Scheme questions', 'te') $$, 'then her conversation can be saved');
select lives_ok($$ insert into sakhi_messages(conversation_id, role, body, via, agent) values ('00000000-0000-0000-0000-0000000b0801', 'user', 'మాతృ వందన ఎంత?', 'voice', 'scheme') $$, 'a message is saved');
select throws_ok($$ update sakhi_messages set body = 'changed' $$, '42501', null, 'messages cannot be edited afterwards');
select throws_ok($$ insert into sakhi_messages(conversation_id, role, body) values ('00000000-0000-0000-0000-0000000b0801', 'robot', 'x') $$, '23514', null, 'only user / sakhi roles');
select lives_ok($$ insert into sakhi_tool_executions(call_id, tool, cls, outcome, attempts, ms) values ('c1', 'add_trusted_contact', 'reversible', 'completed', 1, 40) $$, 'her tool history row (no arguments)');
select throws_ok($$ insert into sakhi_tool_executions(call_id, tool, cls, outcome) values ('c2', 'drop table x', 'read_only', 'completed') $$, '23514', null, 'tool names are plain identifiers');
select throws_ok($$ insert into sakhi_attachments(kind, mime, size_bytes, sha256, analysis) values ('image', 'image/jpeg', 100, repeat('a', 64), '{"authenticity":"genuine"}') $$, '23514', null, 'an analysis may never claim authenticity');
select lives_ok($$ insert into sakhi_attachments(kind, mime, size_bytes, sha256, analysis, engine) values ('image', 'image/jpeg', 100, repeat('a', 64), '{"authenticity":"not_assessed","docType":"scheme_document"}', 'apple-vision') $$, 'an attachment hash + analysis is stored');
select throws_ok($$ insert into sakhi_generation_jobs(kind, purpose) values ('image', 'poster') $$, '42501', null, 'she cannot create generation jobs directly (server only)');
select lives_ok($$ insert into sakhi_voice_preferences(lang, rate, wake_enabled) values ('te', 0.9, true) $$, 'voice preferences saved');
select throws_ok($$ insert into sakhi_voice_preferences(user_id, lang) values ('00000000-0000-0000-0000-0000000d0801', 'en') $$, '42501', null, 'not for another user');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000d0801"}';
select is((select count(*)::int from sakhi_conversations) + (select count(*)::int from sakhi_messages) + (select count(*)::int from sakhi_attachments) + (select count(*)::int from sakhi_tool_executions), 0, 'a stranger sees none of it');
select throws_ok($$ insert into sakhi_messages(conversation_id, role, body) values ('00000000-0000-0000-0000-0000000b0801', 'user', 'x') $$, '42501', null, 'a stranger cannot write into her conversation');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000f0801","aal":"aal2"}';
select is((select count(*)::int from sakhi_conversations) + (select count(*)::int from sakhi_messages), 0, 'even a super admin with MFA cannot read her conversations');

-- knowledge
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000e0801","aal":"aal2"}';
select ok((select count(*) from sakhi_knowledge_sources) >= 19, 'approved-source registry is seeded');
select throws_ok($$ insert into sakhi_knowledge_documents(doc_key, version, title, source_url, source_root, lang, verified_on, review_by, body) values ('pmmvy', 1, 'PMMVY', 'https://wcd.gov.in.claims.com/x', 'wcd.gov.in', 'en', current_date, current_date + 180, 'x') $$, '23514', null, 'a look-alike host is refused');
select throws_ok($$ insert into sakhi_knowledge_documents(doc_key, version, title, source_url, source_root, lang, verified_on, review_by, body) values ('pmmvy', 1, 'PMMVY', 'https://example.com/x', 'example.com', 'en', current_date, current_date + 180, 'x') $$, '23503', null, 'an unregistered source is refused');
select throws_ok($$ insert into sakhi_knowledge_documents(doc_key, version, title, source_url, source_root, lang, verified_on, review_by, body) values ('pmmvy', 1, 'PMMVY', 'https://pmmvy.wcd.gov.in/x', 'wcd.gov.in', 'en', current_date + 2, current_date + 180, 'x') $$, '23514', null, 'a verification date in the future is refused');
select lives_ok($$ insert into sakhi_knowledge_documents(doc_key, version, title, source_url, source_root, lang, verified_on, review_by, body) values ('pmmvy', 1, 'PMMVY FAQ', 'https://pmmvy.wcd.gov.in/Home/FrequentlyAskedQuestions', 'wcd.gov.in', 'en', current_date, current_date + 180, 'text') $$, 'an editor adds a draft from a registered source');
select throws_ok($$ insert into sakhi_knowledge_documents(doc_key, version, title, source_url, source_root, lang, verified_on, review_by, body, status) values ('ssy', 1, 'SSY', 'https://www.nsiindia.gov.in/x', 'nsiindia.gov.in', 'en', current_date, current_date + 180, 'x', 'published') $$, '42501', null, 'an editor cannot publish directly');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000a0801"}';
select is((select count(*)::int from sakhi_knowledge_documents), 0, 'users see only published documents');

-- data rights
select ok((sakhi_export_my_data() -> 'conversations' -> 0 -> 'messages' -> 0 ->> 'body') = 'మాతృ వందన ఎంత?', 'she exports her data (Telugu intact)');
select is((sakhi_delete_my_data() ->> 'conversations')::int, 1, 'she erases her Sakhi data');
select ok((select count(*)::int from sakhi_messages) + (select count(*)::int from sakhi_attachments) + (select count(*)::int from sakhi_tool_executions) = 0 and not private.has_consent('00000000-0000-0000-0000-0000000a0801', 'sakhi_history_sync'), 'nothing left, and history sync is switched off');
reset role;
select * from finish();
rollback;
