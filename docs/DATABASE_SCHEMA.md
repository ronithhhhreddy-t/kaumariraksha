# Database schema (Supabase Postgres) — v4

Source of truth: `server/supabase/migrations/0001…0008`. Every table in `public` has RLS on. "Owner" = `auth.uid()`
matches the row's user column. Staff rules always need an MFA (aal2) session and a role from `user_roles`, checked
with `private.has_role_in(role, district)` (the role's district must be statewide or equal the row's district).

**Never stored on the server:** PINs, the code word, Sakhi conversations, raw microphone audio, vault contents.

## Reconciliation with 0001–0003 (no duplicates)
| Asked for | Implemented as |
|---|---|
| profiles / app_users | `profiles` (0001) extended: phone, preferred_lang, district, state, age_group, avatar_path, onboarding, is_demo |
| incident_acknowledgements, contact_acknowledgements | `acknowledgements` (0001) extended: response (on_my_way · contacting_services · cannot_help · need_info · acknowledged), contact_id, responder_id, note |
| content_pack_versions | `content_packs` (0001): one row per signed version |
| alerts | `bulletins` (0001): district alerts (public read when live) |
| roles, user_roles, audit_log, approvals, districts | unchanged tables from 0002/0003, policies hardened in 0004 |

## Tables by area
| Area | Table | Key / notable constraints | Who can read / write |
|---|---|---|---|
| Accounts | `profiles` | pk = auth user; lang ∈ en/te/hi; name ≤ 80 | owner |
| | `user_preferences` | pk user; countdown 5–30 s; demo_mode default **true** | owner |
| | `user_consents` | append-only; purpose ∈ 9 purposes; latest row wins (`private.has_consent`) | owner insert/read; no update/delete |
| | `devices` | id = device uuid; `secret_hash` sha256 only; revoked_at | owner read, revoke only; created by `sos_ingest` |
| | `push_tokens` | token unique | owner |
| Contacts | `trusted_contacts` | (owner, phone E.164) unique; priority 1–10; status pending/active/declined/removed | owner (cannot set `contact_user_id`); the contact sees the row naming him |
| | `contact_invitations` | token_hash unique, ≤ 14 days | owner; redeemed with `accept_contact_invitation(token)` |
| SOS | `incidents` | text id; user_id, device_id, phase, ack_status, last fix; demo can never switch to real | owner · active contacts (open + 1 h) · district responders/OSC + super admin (MFA); staff update only status / assigned_to / outcome |
| | `incident_events` | (incident, client_event_id) unique — dedup of resent timelines | same as incident (read only) |
| | `incident_locations` | (incident, fix_at) unique; lat/lng ranges | same as incident |
| | `acknowledgements` | response check; note ≤ 280 | same as incident; written by `contact_respond` |
| | `tracking_links` | token_hash unique; expiry ≤ 72 h; revoked_at; view count | owner read / revoke; read through `tracking_payload` (service role) |
| | `check_ins` | kind, due, status | owner |
| | `escalation_records` | honest status: prepared · queued · composer_opened · sent · delivered · failed · simulated; (incident, client_ref) unique | same as incident |
| Places | `trips`, `trip_locations` | (trip, at) unique | owner; active contacts while the trip is active |
| | `safe_route_reports`, `crowd_reports` | status pending/approved/hidden | insert own (pending); public read approved; district admin moderates |
| | `help_points`, `safe_spaces` | `provenance` ∈ verified · community · demo | public read (safe spaces: approved only); verifiers / district admins edit in district |
| Care | `maternal_profiles`, `medical_records`, `child_profiles`, `vaccine_reminders` | blood group check; dob sanity; (child, vaccine) unique | owner / guardian only |
| | `vaccine_schedules` | code pk; source | public read |
| | `asha_links` | mother_user_id unique, consent, withdrawn_at, district | mother; her ASHA (or district supervisor) only while consented |
| Welfare | `schemes` | `verification` ∈ verified · partial · unverified | public read; editors write |
| | `scheme_applications` | status ends in `_reported` — the app never claims an approval | owner |
| | `scheme_documents` | (application, doc_type) unique | owner |
| AI ops | `ai_model_versions`, `ai_evaluation_runs` | one `holdout_first_run` per (model, suite); runs insert-only | AI staff read; super admin manages |
| | `ai_flags` | excerpt only with `consented_excerpt` + ai_feedback consent | user inserts own; reviewers triage |
| | `ai_tool_calls` | tool ∈ the 17 Sakhi tools; no text, no user id | insert needs diagnostics consent; AI staff read |
| | `ai_feedback`, `dataset_versions`, `content_reviews` | review decisions insert-only | see 0007 |
| Support | `notifications` | server-created only | owner reads / marks read |
| | `support_requests`, `user_feedback`, `privacy_requests` | DPDP due date 30 days | owner insert/read; support staff |
| Admin | `roles`, `user_roles`, `districts`, `approvals`, `audit_log` | two-person rule (`approve_change`); hash-chained audit | see RLS_SECURITY_TESTS.md |
| Infra | `rate_limits` | (key, window) pk | service role only |
| Infra | `private.app_environment` | development / staging / production (default **production**) | seed guard |

## Server functions (SECURITY DEFINER, `search_path = ''`, execute revoked from anon unless stated)
`sos_ingest(jsonb)` · `tracking_link_create(...)` · `tracking_payload(hash)` · `contact_respond(hash, response, note)` ·
`rate_limit_hit(key, max, window)` · `run_retention()` — **service role only** (called by Edge Functions / pg_cron).
`accept_contact_invitation(token, accept)` · `approve_change(id)` — signed-in users (the second needs MFA + approver role).
Helpers in schema `private`: `has_role_in`, `has_any_role`, `mfa_ok`, `has_consent`, `can_view_incident`, `is_incident_staff`, `is_ai_staff`.

## Realtime
Publication `supabase_realtime`: incidents, incident_events, incident_locations, acknowledgements, notifications, trips,
trip_locations. Realtime applies the same SELECT policies, so nothing is broadcast to people who cannot read the row.
