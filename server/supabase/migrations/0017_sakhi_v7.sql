-- v9 · Sakhi v7 (multimodal agentic assistant), forward-only. Nothing existing is dropped or loosened.
-- Privacy rules carried into the schema:
--   • her conversations, attachments, tool history and generation jobs are OWNER-ONLY. There is deliberately
--     no staff / admin read policy (same stance as evidence, 0014); the service role is used only by our
--     own Edge Functions.
--   • conversation history is stored on the server only if she gave the 'sakhi_history_sync' consent;
--     the default is that history stays in the encrypted state on her phone.
--   • tool executions keep tool / class / outcome / timing only — never her words, arguments or results.
--   • attachments: the server keeps a hash and the on-device analysis; the original file stays on the phone
--     or in the end-to-end encrypted evidence store (evidence_items), never in this table.
--   • she can export (sakhi_export_my_data) and erase (sakhi_delete_my_data) her Sakhi data herself.
--   • no data in these tables is used to train models (stated in docs; nothing reads them for training).
-- Knowledge: approved-source registry + versioned official documents, readable by signed-in users, writable
-- only by content staff with MFA; a document is publishable only from a registered https source.

/* ───────── consents: two new purposes (append to the existing check) ───────── */
alter table public.user_consents drop constraint if exists user_consents_purpose_check;
alter table public.user_consents add constraint user_consents_purpose_check check (purpose in (
  'account', 'location_sharing', 'incident_sync', 'contact_sharing', 'medical_sharing', 'asha_sharing', 'ai_feedback', 'diagnostics', 'research',
  'sakhi_history_sync', 'sakhi_cloud_ai'));

/* ───────── anonymous tool telemetry (0007): allow the v7 tool names and outcomes ───────── */
alter table public.ai_tool_calls drop constraint if exists ai_tool_calls_tool_check;
alter table public.ai_tool_calls add constraint ai_tool_calls_tool_check check (tool ~ '^[a-z_]{3,40}$');
alter table public.ai_tool_calls drop constraint if exists ai_tool_calls_event_check;
alter table public.ai_tool_calls add constraint ai_tool_calls_event_check check (event in ('proposed', 'confirmed', 'declined', 'executed', 'refused', 'failed',
  'completed', 'unverified', 'duplicate', 'not_connected', 'timeout', 'needs_confirmation', 'coordinator_only', 'offline', 'missing_permission', 'invalid'));

/* ───────── conversations and messages (owner-only, consent-gated) ───────── */
create table if not exists public.sakhi_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text check (char_length(title) <= 80),
  lang text not null default 'en' check (lang in ('en', 'te', 'hi')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sakhi_conversations_owner_idx on public.sakhi_conversations (owner_id, updated_at desc);

create table if not exists public.sakhi_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.sakhi_conversations on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  role text not null check (role in ('user', 'sakhi')),
  body text not null check (char_length(body) between 1 and 8000),
  via text check (via in ('text', 'voice')),
  agent text check (agent in ('safety', 'emergency', 'scheme', 'legal', 'travel', 'document', 'everyday')),
  intent text check (char_length(intent) <= 40),
  citations jsonb not null default '[]'::jsonb check (jsonb_typeof(citations) = 'array' and jsonb_array_length(citations) <= 12),
  created_at timestamptz not null default now()
);
create index if not exists sakhi_messages_conv_idx on public.sakhi_messages (conversation_id, created_at);

/* ───────── attachments: hash + analysis only ───────── */
create table if not exists public.sakhi_attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  conversation_id uuid references public.sakhi_conversations on delete cascade,
  kind text not null check (kind in ('image', 'pdf', 'video', 'document')),
  mime text not null check (mime ~ '^[a-z]+/[a-z0-9.+-]+$'),
  size_bytes bigint not null check (size_bytes between 1 and 524288000),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  evidence_id uuid references public.evidence_items on delete set null,
  analysis jsonb check (analysis is null or (jsonb_typeof(analysis) = 'object' and analysis ->> 'authenticity' = 'not_assessed')),
  engine text check (char_length(engine) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists sakhi_attachments_owner_idx on public.sakhi_attachments (owner_id, created_at desc);

/* ───────── her own tool history (no arguments, no results) ───────── */
create table if not exists public.sakhi_tool_executions (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  call_id text not null check (char_length(call_id) <= 60),
  tool text not null check (tool ~ '^[a-z_]{3,40}$'),
  cls text not null check (cls in ('read_only', 'reversible', 'sensitive', 'irreversible', 'unknown')),
  outcome text not null check (outcome in ('completed', 'unverified', 'needs_confirmation', 'refused', 'not_connected', 'coordinator_only', 'offline', 'missing_permission', 'invalid', 'timeout', 'failed', 'duplicate')),
  attempts smallint not null default 0 check (attempts between 0 and 5),
  ms int not null default 0 check (ms >= 0),
  at timestamptz not null default now(),
  unique (owner_id, call_id)
);

/* ───────── generation jobs (remote provider; off unless the owner enables it and she consents) ───────── */
create table if not exists public.sakhi_generation_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('text', 'image', 'pdf', 'speech')),
  purpose text not null check (char_length(purpose) <= 40),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'refused')),
  provider text check (char_length(provider) <= 40),
  model text check (char_length(model) <= 80),
  ai_generated boolean not null default true check (ai_generated),
  refusal_reason text check (char_length(refusal_reason) <= 120),
  output_path text check (output_path is null or output_path ~ '^[0-9a-f-]{36}/'),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

/* ───────── voice preferences ───────── */
create table if not exists public.sakhi_voice_preferences (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  lang text not null default 'en' check (lang in ('en', 'te', 'hi')),
  voice_id text check (char_length(voice_id) <= 120),
  rate real not null default 1.0 check (rate between 0.5 and 1.6),
  muted boolean not null default false,
  discreet_mode boolean not null default false,
  wake_enabled boolean not null default false,
  wake_sensitivity real not null default 0.5 check (wake_sensitivity between 0 and 1),
  updated_at timestamptz not null default now()
);

/* ───────── knowledge: approved sources and versioned official documents ───────── */
create table if not exists public.sakhi_knowledge_sources (
  root text primary key check (root ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  owner text not null check (char_length(owner) <= 160),
  scope text not null check (char_length(scope) <= 200),
  tier text not null check (tier in ('official', 'official-partner')),
  state text check (state in ('AP', 'TS')),
  added_by uuid references auth.users on delete set null,
  added_at timestamptz not null default now()
);
create table if not exists public.sakhi_knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  doc_key text not null check (doc_key ~ '^[a-z0-9-]{2,60}$'),
  version int not null check (version >= 1),
  title text not null check (char_length(title) <= 200),
  source_url text not null check (source_url ~ '^https://'),
  source_root text not null references public.sakhi_knowledge_sources,
  department text check (char_length(department) <= 160),
  scheme_name text check (char_length(scheme_name) <= 160),
  state text not null default 'IN' check (state in ('IN', 'AP', 'TS')),
  lang text not null check (lang in ('en', 'te', 'hi')),
  published_on date, effective_on date,
  verified_on date not null check (verified_on <= current_date),
  expires_on date,
  review_by date not null,
  eligibility jsonb not null default '[]'::jsonb, benefits jsonb not null default '[]'::jsonb,
  documents jsonb not null default '[]'::jsonb, how_to_apply jsonb not null default '[]'::jsonb, contacts jsonb not null default '[]'::jsonb,
  body text not null check (char_length(body) <= 200000),
  status text not null default 'draft' check (status in ('draft', 'in_review', 'published', 'withdrawn')),
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (doc_key, version, lang)
);
-- the URL's host must be the registered root or a subdomain of it (no look-alikes)
create or replace function private.sakhi_doc_source_ok() returns trigger language plpgsql set search_path = '' as $$
declare h text := lower(substring(new.source_url from '^https://([^/:?#]+)'));
begin
  if h is null or not (h = new.source_root or h like '%.' || new.source_root or h = 'www.' || new.source_root) then
    raise exception 'source_url host % is not under registered source %', h, new.source_root using errcode = '23514';
  end if;
  if new.status = 'published' and new.review_by < current_date then
    raise exception 'review date has passed; re-verify before publishing' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists sakhi_doc_source_ok on public.sakhi_knowledge_documents;
create trigger sakhi_doc_source_ok before insert or update on public.sakhi_knowledge_documents for each row execute function private.sakhi_doc_source_ok();

/* ───────── RLS ───────── */
alter table public.sakhi_conversations enable row level security;
alter table public.sakhi_messages enable row level security;
alter table public.sakhi_attachments enable row level security;
alter table public.sakhi_tool_executions enable row level security;
alter table public.sakhi_generation_jobs enable row level security;
alter table public.sakhi_voice_preferences enable row level security;
alter table public.sakhi_knowledge_sources enable row level security;
alter table public.sakhi_knowledge_documents enable row level security;

-- conversations / messages: owner only, and only with the history-sync consent
create policy sakhi_conv_select on public.sakhi_conversations for select to authenticated using ((select auth.uid()) = owner_id);
create policy sakhi_conv_insert on public.sakhi_conversations for insert to authenticated with check ((select auth.uid()) = owner_id and private.has_consent((select auth.uid()), 'sakhi_history_sync'));
create policy sakhi_conv_update on public.sakhi_conversations for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy sakhi_conv_delete on public.sakhi_conversations for delete to authenticated using ((select auth.uid()) = owner_id);
create policy sakhi_msg_select on public.sakhi_messages for select to authenticated using ((select auth.uid()) = owner_id);
create policy sakhi_msg_insert on public.sakhi_messages for insert to authenticated with check (
  (select auth.uid()) = owner_id and private.has_consent((select auth.uid()), 'sakhi_history_sync')
  and exists (select 1 from public.sakhi_conversations c where c.id = conversation_id and c.owner_id = (select auth.uid())));
create policy sakhi_msg_delete on public.sakhi_messages for delete to authenticated using ((select auth.uid()) = owner_id);
revoke update on public.sakhi_messages from anon, authenticated;   -- messages are not edited after the fact

create policy sakhi_att_select on public.sakhi_attachments for select to authenticated using ((select auth.uid()) = owner_id);
create policy sakhi_att_insert on public.sakhi_attachments for insert to authenticated with check (
  (select auth.uid()) = owner_id
  and (conversation_id is null or exists (select 1 from public.sakhi_conversations c where c.id = conversation_id and c.owner_id = (select auth.uid())))
  and (evidence_id is null or exists (select 1 from public.evidence_items e where e.id = evidence_id and e.owner_id = (select auth.uid()))));
create policy sakhi_att_delete on public.sakhi_attachments for delete to authenticated using ((select auth.uid()) = owner_id);
revoke update on public.sakhi_attachments from anon, authenticated;

create policy sakhi_tool_select on public.sakhi_tool_executions for select to authenticated using ((select auth.uid()) = owner_id);
create policy sakhi_tool_insert on public.sakhi_tool_executions for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy sakhi_tool_delete on public.sakhi_tool_executions for delete to authenticated using ((select auth.uid()) = owner_id);
revoke update on public.sakhi_tool_executions from anon, authenticated;

-- generation jobs: she can see and delete hers; only our Edge Function (service role) creates and updates them,
-- and only after checking the 'sakhi_cloud_ai' consent
create policy sakhi_gen_select on public.sakhi_generation_jobs for select to authenticated using ((select auth.uid()) = owner_id);
create policy sakhi_gen_delete on public.sakhi_generation_jobs for delete to authenticated using ((select auth.uid()) = owner_id);
revoke insert, update on public.sakhi_generation_jobs from anon, authenticated;

create policy sakhi_voice_all on public.sakhi_voice_preferences for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy sakhi_src_read on public.sakhi_knowledge_sources for select to authenticated using (true);
create policy sakhi_src_write on public.sakhi_knowledge_sources for all to authenticated using (mfa_ok() and (has_role('super_admin') or has_role('content_editor'))) with check (mfa_ok() and (has_role('super_admin') or has_role('content_editor')));
create policy sakhi_doc_read on public.sakhi_knowledge_documents for select to authenticated using (status = 'published' or (mfa_ok() and (has_role('content_editor') or has_role('reviewer') or has_role('publisher') or has_role('super_admin'))));
create policy sakhi_doc_write on public.sakhi_knowledge_documents for insert to authenticated with check (mfa_ok() and has_role('content_editor') and status in ('draft', 'in_review'));
create policy sakhi_doc_edit on public.sakhi_knowledge_documents for update to authenticated using (mfa_ok() and (has_role('content_editor') or has_role('publisher')) and status <> 'withdrawn')
  with check (mfa_ok() and (status in ('draft', 'in_review') or has_role('publisher')));

/* ───────── data rights: export and erase her own Sakhi data ───────── */
create or replace function public.sakhi_export_my_data() returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'conversations', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'lang', c.lang, 'created_at', c.created_at,
        'messages', coalesce((select jsonb_agg(jsonb_build_object('role', m.role, 'body', m.body, 'via', m.via, 'agent', m.agent, 'citations', m.citations, 'at', m.created_at) order by m.created_at) from public.sakhi_messages m where m.conversation_id = c.id), '[]'::jsonb)))
      from public.sakhi_conversations c where c.owner_id = auth.uid()), '[]'::jsonb),
    'attachments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'sha256', a.sha256, 'analysis', a.analysis, 'at', a.created_at)) from public.sakhi_attachments a where a.owner_id = auth.uid()), '[]'::jsonb),
    'tool_executions', coalesce((select jsonb_agg(jsonb_build_object('tool', t.tool, 'outcome', t.outcome, 'at', t.at)) from public.sakhi_tool_executions t where t.owner_id = auth.uid()), '[]'::jsonb),
    'generation_jobs', coalesce((select jsonb_agg(jsonb_build_object('kind', g.kind, 'status', g.status, 'ai_generated', g.ai_generated, 'at', g.created_at)) from public.sakhi_generation_jobs g where g.owner_id = auth.uid()), '[]'::jsonb),
    'voice_preferences', (select to_jsonb(v) - 'user_id' from public.sakhi_voice_preferences v where v.user_id = auth.uid()))
$$;
create or replace function public.sakhi_delete_my_data() returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n_c int; n_a int; n_t int; n_g int;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from public.sakhi_conversations where owner_id = uid; get diagnostics n_c = row_count;   -- messages cascade
  delete from public.sakhi_attachments where owner_id = uid; get diagnostics n_a = row_count;
  delete from public.sakhi_tool_executions where owner_id = uid; get diagnostics n_t = row_count;
  delete from public.sakhi_generation_jobs where owner_id = uid; get diagnostics n_g = row_count;
  delete from public.sakhi_voice_preferences where user_id = uid;
  insert into public.user_consents(user_id, purpose, granted, policy_version, source) values (uid, 'sakhi_history_sync', false, 'erase', 'app'), (uid, 'sakhi_cloud_ai', false, 'erase', 'app');
  return jsonb_build_object('conversations', n_c, 'attachments', n_a, 'tool_executions', n_t, 'generation_jobs', n_g);
end $$;
revoke execute on function public.sakhi_delete_my_data() from public, anon;
grant execute on function public.sakhi_delete_my_data() to authenticated;
revoke execute on function public.sakhi_export_my_data() from public, anon;
grant execute on function public.sakhi_export_my_data() to authenticated;

/* ───────── seed the approved-source registry (mirrors packages/core/src/sakhi/sources.ts) ───────── */
insert into public.sakhi_knowledge_sources(root, owner, scope, tier, state) values
  ('india.gov.in', 'National Portal of India (NIC)', 'schemes, services, helplines', 'official', null),
  ('myscheme.gov.in', 'myScheme (MeitY / NeGD)', 'central and state scheme eligibility', 'official', null),
  ('pib.gov.in', 'Press Information Bureau', 'official announcements', 'official', null),
  ('indiacode.nic.in', 'India Code (Legislative Department)', 'acts and sections', 'official', null),
  ('wcd.gov.in', 'Ministry of Women and Child Development', 'women and child schemes', 'official', null),
  ('ncw.nic.in', 'National Commission for Women', 'complaints, women''s rights', 'official', null),
  ('nalsa.gov.in', 'National Legal Services Authority', 'free legal aid', 'official', null),
  ('cybercrime.gov.in', 'National Cyber Crime Reporting Portal (MHA)', 'cybercrime reporting', 'official', null),
  ('ncs.gov.in', 'National Career Service', 'jobs', 'official', null),
  ('nhm.gov.in', 'National Health Mission', 'maternal health', 'official', null),
  ('mohfw.gov.in', 'Ministry of Health and Family Welfare', 'health programmes', 'official', null),
  ('pmjay.gov.in', 'National Health Authority', 'PM-JAY', 'official', null),
  ('nsiindia.gov.in', 'National Savings Institute', 'Sukanya Samriddhi', 'official', null),
  ('pmuy.gov.in', 'Ministry of Petroleum (PMUY)', 'Ujjwala', 'official', null),
  ('standupmitra.in', 'Stand-Up India portal (SIDBI)', 'Stand-Up India loans', 'official-partner', null),
  ('ap.gov.in', 'Government of Andhra Pradesh', 'AP schemes', 'official', 'AP'),
  ('wdcw.ap.gov.in', 'AP Women Development & Child Welfare', 'AP women and child schemes', 'official', 'AP'),
  ('wdcw.tg.nic.in', 'Telangana Women Development & Child Welfare', 'Telangana schemes', 'official', 'TS'),
  ('telanganaepass.cgg.gov.in', 'Telangana ePASS (CGG)', 'Kalyana Lakshmi', 'official', 'TS')
on conflict (root) do nothing;
