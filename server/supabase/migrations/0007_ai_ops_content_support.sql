-- v4 · 4/5 — AI operations, content review, dataset versions, notifications, support, privacy requests,
-- rate limits. Sakhi runs on the device: NOTHING here stores conversation text by default. A flag carries an
-- excerpt only when the user ticked "include this message" (consented_excerpt), and tool-call rows carry only
-- the tool name, the event and the gate's decision.
-- Reconciled with 0001: content_packs already is the versioned pack table (no content_pack_versions) and
-- bulletins already are the district alerts (no separate alerts table) — see docs/DATABASE_SCHEMA.md.

-- staff who may look at AI operations (aggregates, flags, evaluations) — never at vault or conversations
create or replace function private.is_ai_staff() returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_any_role(array['super_admin', 'reviewer', 'analyst', 'content_editor', 'auditor'])
$$;
revoke execute on function private.is_ai_staff() from public, anon;
grant execute on function private.is_ai_staff() to authenticated, service_role;

create table if not exists public.ai_model_versions (
  id text primary key check (id ~ '^[a-z0-9_.@-]{3,64}$'),
  component text not null check (component in ('sakhi_brain', 'intent', 'scam', 'danger', 'kws', 'sound_pipeline')),
  version text not null,
  model_card_path text,
  dataset_version text,
  status text not null default 'candidate' check (status in ('candidate', 'approved', 'deployed', 'retired', 'rolled_back')),
  approved_by uuid references auth.users on delete set null,
  approved_at timestamptz,
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (component, version)
);
create table if not exists public.ai_evaluation_runs (
  id uuid primary key default gen_random_uuid(),
  model_id text not null references public.ai_model_versions on delete cascade,
  suite text not null,
  split text not null check (split in ('dev', 'holdout', 'holdout_first_run', 'regression')),
  total int not null check (total >= 0),
  passed int not null check (passed between 0 and total),
  metrics jsonb not null default '{}'::jsonb,
  report_path text,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ai_eval_model_idx on public.ai_evaluation_runs (model_id, created_at desc);
-- first-run held-out results are evidence: one per (model, suite) and never edited
create unique index if not exists ai_eval_first_run_once on public.ai_evaluation_runs (model_id, suite) where split = 'holdout_first_run';

create table if not exists public.ai_flags (
  id uuid primary key default gen_random_uuid(),
  reporter_kind text not null check (reporter_kind in ('user', 'reviewer', 'auto')),
  reporter_id uuid references auth.users on delete set null,
  category text not null check (category in ('wrong_answer', 'unsafe', 'missed_danger', 'false_alarm', 'language', 'citation', 'other')),
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high', 'critical')),
  intent text check (char_length(intent) <= 40),
  lang text check (lang in ('en', 'te', 'hi', 'te-rom', 'hi-rom', 'other')),
  model_id text references public.ai_model_versions on delete set null,
  consented_excerpt boolean not null default false,
  excerpt text check (char_length(excerpt) <= 500),
  status text not null default 'open' check (status in ('open', 'triaged', 'resolved', 'wont_fix')),
  reviewer_id uuid references auth.users on delete set null,
  reviewer_note text check (char_length(reviewer_note) <= 1000),
  regression_scenario_id text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (excerpt is null or consented_excerpt)
);
create index if not exists ai_flags_queue_idx on public.ai_flags (status, severity, created_at);

create table if not exists public.ai_tool_calls (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  tool text not null check (tool in ('search_knowledge', 'request_sos', 'share_live_location', 'start_check_in', 'start_walk_with_me', 'start_fake_call',
    'find_help_point', 'call_helpline', 'call_trusted_contact', 'check_danger_signs', 'check_scheme_eligibility', 'check_scam', 'draft_complaint',
    'build_safety_plan', 'open_screen', 'save_note_to_vault', 'get_my_status')),
  event text not null check (event in ('proposed', 'confirmed', 'declined', 'executed', 'refused', 'failed')),
  authorized boolean,
  gate_reason text check (char_length(gate_reason) <= 120),
  model_id text,
  platform text check (platform in ('ios', 'android', 'web')),
  lang text check (lang in ('en', 'te', 'hi'))
);
create index if not exists ai_tool_calls_at_idx on public.ai_tool_calls (at desc);

create table if not exists public.ai_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null,
  rating smallint not null check (rating in (-1, 1)),
  intent text check (char_length(intent) <= 40),
  lang text check (lang in ('en', 'te', 'hi')),
  model_id text,
  comment text check (char_length(comment) <= 280),
  created_at timestamptz not null default now()
);

create table if not exists public.dataset_versions (
  id text primary key check (id ~ '^[a-z0-9_.@-]{3,64}$'),
  kind text not null check (kind in ('sakhi_scenarios', 'intent_train', 'scam_train', 'danger_train', 'kws_audio', 'sound_events')),
  version text not null,
  item_count int not null check (item_count >= 0),
  languages jsonb not null default '{}'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  license text,
  synthetic_share numeric(4, 3) check (synthetic_share between 0 and 1),
  review_status text not null default 'draft' check (review_status in ('draft', 'in_review', 'approved', 'retired')),
  approved_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (kind, version)
);

create table if not exists public.content_reviews (
  id bigint generated always as identity primary key,
  content_id text not null references public.content_items on delete cascade,
  reviewer_id uuid not null references auth.users on delete set null,
  specialty text check (specialty in ('legal', 'clinical', 'nutrition', 'language')),
  decision text not null check (decision in ('approve', 'request_changes', 'reject')),
  note text check (char_length(note) <= 1000),
  at timestamptz not null default now()
);
create index if not exists content_reviews_content_idx on public.content_reviews (content_id, at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('sos_update', 'contact_response', 'invite', 'reminder', 'bulletin', 'system')),
  title text not null check (char_length(title) <= 120),
  body text check (char_length(body) <= 500),
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null,
  category text not null check (category in ('sos', 'account', 'sakhi', 'map', 'watch', 'privacy', 'other')),
  message text not null check (char_length(message) between 1 and 2000),
  app_version text check (char_length(app_version) <= 32),
  status text not null default 'open' check (status in ('open', 'in_progress', 'closed')),
  assigned_to uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null,
  area text not null check (char_length(area) <= 40),
  rating smallint check (rating between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  created_at timestamptz not null default now()
);
-- DPDP Act 2023 data-principal requests (30-day target)
create table if not exists public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('access', 'erase', 'correct', 'withdraw')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'done', 'rejected')),
  received_at timestamptz not null default now(),
  due_at timestamptz not null default now() + interval '30 days',
  closed_at timestamptz
);

-- server-side rate limits for Edge Functions (service role only)
create table if not exists public.rate_limits (
  key text not null check (char_length(key) <= 200),
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, window_start)
);

do $$ declare t text; begin
  foreach t in array array['ai_model_versions', 'ai_evaluation_runs', 'ai_flags', 'ai_tool_calls', 'ai_feedback', 'dataset_versions', 'content_reviews',
                           'notifications', 'support_requests', 'user_feedback', 'privacy_requests', 'rate_limits']
  loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon', t);
       execute format('grant all on public.%I to service_role', t); end loop;
end $$;

/* who reads / writes what */
create policy models_read on public.ai_model_versions for select to authenticated using ((select private.mfa_ok()) and (select private.is_ai_staff()));
create policy evals_read on public.ai_evaluation_runs for select to authenticated using ((select private.mfa_ok()) and (select private.is_ai_staff()));
create policy models_manage on public.ai_model_versions for all to authenticated
  using ((select private.mfa_ok()) and (select private.has_any_role(array['super_admin'])))
  with check ((select private.mfa_ok()) and (select private.has_any_role(array['super_admin'])));
create policy evals_insert on public.ai_evaluation_runs for insert to authenticated
  with check ((select private.mfa_ok()) and (select private.has_any_role(array['super_admin', 'analyst'])) and created_by = (select auth.uid()));
revoke update, delete on public.ai_evaluation_runs from authenticated;

create policy flags_report on public.ai_flags for insert to authenticated
  with check (reporter_id = (select auth.uid()) and reporter_kind = 'user' and status = 'open' and reviewer_id is null
              and (excerpt is null or (select private.has_consent((select auth.uid()), 'ai_feedback'))));
create policy flags_own_read on public.ai_flags for select to authenticated using (reporter_id = (select auth.uid()));
create policy flags_review_read on public.ai_flags for select to authenticated using ((select private.mfa_ok()) and (select private.is_ai_staff()));
create policy flags_review_update on public.ai_flags for update to authenticated
  using ((select private.mfa_ok()) and (select private.has_any_role(array['reviewer', 'super_admin'])))
  with check ((select private.mfa_ok()) and (select private.has_any_role(array['reviewer', 'super_admin'])));

create policy tools_log on public.ai_tool_calls for insert to authenticated with check ((select private.has_consent((select auth.uid()), 'diagnostics')));
create policy tools_read on public.ai_tool_calls for select to authenticated using ((select private.mfa_ok()) and (select private.is_ai_staff()));
revoke update, delete on public.ai_tool_calls from authenticated;

create policy fb_ai_insert on public.ai_feedback for insert to authenticated with check (user_id = (select auth.uid()));
create policy fb_ai_read on public.ai_feedback for select to authenticated using ((select private.mfa_ok()) and (select private.is_ai_staff()));

create policy ds_read on public.dataset_versions for select to authenticated using ((select private.mfa_ok()) and (select private.is_ai_staff()));
create policy ds_manage on public.dataset_versions for all to authenticated
  using ((select private.mfa_ok()) and (select private.has_any_role(array['content_editor', 'super_admin'])))
  with check ((select private.mfa_ok()) and (select private.has_any_role(array['content_editor', 'super_admin']))
              and (review_status <> 'approved' or (approved_by is not null and approved_by = (select auth.uid()))));

create policy cr_review_read on public.content_reviews for select to authenticated using ((select private.mfa_ok()) and (select private.has_any_role(array['content_editor', 'reviewer', 'publisher', 'super_admin', 'auditor'])));
create policy cr_review_write on public.content_reviews for insert to authenticated
  with check ((select private.mfa_ok()) and reviewer_id = (select auth.uid()) and (select private.has_any_role(array['reviewer'])));
revoke update, delete on public.content_reviews from authenticated;

create policy notif_own_read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notif_own_mark on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke insert, delete on public.notifications from authenticated;
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy sup_own_insert on public.support_requests for insert to authenticated with check (user_id = (select auth.uid()) and status = 'open' and assigned_to is null);
create policy sup_own_read on public.support_requests for select to authenticated using (user_id = (select auth.uid()));
create policy sup_staff on public.support_requests for all to authenticated
  using ((select private.mfa_ok()) and (select private.has_any_role(array['support', 'super_admin'])))
  with check ((select private.mfa_ok()) and (select private.has_any_role(array['support', 'super_admin'])));
create policy ufb_insert on public.user_feedback for insert to authenticated with check (user_id = (select auth.uid()));
create policy ufb_staff on public.user_feedback for select to authenticated using ((select private.mfa_ok()) and (select private.has_any_role(array['support', 'analyst', 'super_admin'])));
create policy pr_own_insert on public.privacy_requests for insert to authenticated with check (user_id = (select auth.uid()) and status = 'open');
create policy pr_own_read on public.privacy_requests for select to authenticated using (user_id = (select auth.uid()));
create policy pr_staff on public.privacy_requests for all to authenticated
  using ((select private.mfa_ok()) and (select private.has_any_role(array['support', 'super_admin'])))
  with check ((select private.mfa_ok()) and (select private.has_any_role(array['support', 'super_admin'])));
-- rate_limits: RLS on, no policy — only service_role (bypasses RLS) touches it

grant select, insert, update on public.ai_flags, public.ai_model_versions, public.dataset_versions to authenticated;
grant select, insert on public.ai_evaluation_runs, public.ai_tool_calls, public.ai_feedback, public.content_reviews, public.support_requests,
  public.user_feedback, public.privacy_requests to authenticated;
grant select on public.notifications to authenticated;
grant update, delete on public.support_requests, public.privacy_requests, public.dataset_versions, public.ai_model_versions to authenticated;

-- One counter per key and window; returns true when the call is still within the limit.
create or replace function public.rate_limit_hit(p_key text, p_max int, p_window_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds); n int;
begin
  insert into public.rate_limits (key, window_start, hits) values (left(p_key, 200), w, 1)
    on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1 returning hits into n;
  return n <= p_max;
end $$;
revoke execute on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;
