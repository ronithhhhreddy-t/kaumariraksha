# Row-Level Security tests

Run: `npm run test:db` (PGlite, no Docker; 26 Nov 2026: **107 passed, 0 failed**, plus 6 Edge Function logic tests).
On a real stack: `supabase test db --workdir server` runs the same pgTAP files with the real pgTAP extension.
The local runner (`server/supabase/tests/local/`) adds only a Supabase shim (roles, `auth.uid()`, pgcrypto in
`extensions`) and a pgTAP subset; the migrations and tests are the production files. Each file runs in a fresh database.

| File | Assertions | What it proves |
|---|---|---|
| rls_test.sql (v3, kept) | 8 | responder sees only her district; no MFA → nothing; analyst sees no incidents / raw reports, only k-anonymous cells; audit log cannot be updated or deleted |
| rls_01_accounts.sql | 24 | signup creates profile + preferences; own-profile only; language check; consents append-only and own-only; clients cannot register devices or grant roles; server-only functions not callable by users or anon; anon cannot approve changes; two-person rule: own change refused, MFA required, same reviewer twice refused, approved only after 2 different reviewers |
| rls_02_incidents_tracking.sql | 37 | device credential: wrong secret / other device / malformed / short secret refused; dedup of events; demo can't become real; honest `composer_opened`; owner / active contact / district responder (MFA) / super admin see it; stranger, other district, analyst, no-MFA see nothing; owner cannot edit via API; responder can change status but not duress; status change audited; tracking link shows first name only, never duress, trail; expired / guessed links show nothing; "cannot help" doesn't stop escalation, "on my way" does; expired link cannot acknowledge; contacts lose access 1 h after close; owner cannot link an account to a contact |
| rls_03_care_ai_admin.sql | 30 | child / maternal / medical / applications private; invitation works once, wrong token fails; "approved" status impossible (only `approved_reported`); AI flag excerpt needs consent; tool-call logging needs consent; apps cannot create notifications; users cannot read the audit log; ASHA sees only her consented mother, not after withdrawal; reviewer sees flags; evaluation runs cannot be edited and a second "first run" is impossible; district admin sees only her district's drafts; public sees only live bulletins / approved safe spaces / schemes; retention purges old trails; audit chain intact |
| seed checks (run.ts) | 8 | seed refused in production, idempotent in development, 10–20 users, non-mobile phone range, all incidents demo, location histories, first-run evaluations present, audit chain intact |

## Security bugs these tests caught or now guard
1. `functions/sos` (v3) let anyone overwrite any incident with the service-role key → device credential + `sos_ingest` ownership.
2. `approve_change` (0003) was callable by anonymous users and approved with a NULL approver → caller, MFA and role checks.
3. `in_district()` (0002) passed any role with a matching or NULL district → `has_role_in(role, district)`.
4. `audit_chain` (0003) ran as the inserting user, who cannot read the log → chain restarted from zeros. Now definer + advisory lock.
5. Staff could have updated any incident column → column-level grants (status, assigned_to, outcome).

## Not covered yet
Realtime delivery (needs a running Realtime server), Storage policies (no buckets yet), Auth flows themselves
(GoTrue), load / concurrency, and an external penetration test.
