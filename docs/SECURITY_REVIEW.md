# Security review — v4 pass (26 Nov 2026)

Scope: Supabase schema/RLS/functions, Edge Functions, web auth + tracking page, iPhone SOS sync, Sakhi safety filters.
Method: code reading + tests (`npm run test:db`, core/web tests). Not done: external penetration test, dependency
audit (`npm audit` reports issues in dev tooling that were not triaged), OWASP ASVS L2 checklist.

## Fixed in this pass
| # | Severity | Issue | Fix | Test |
|---|---|---|---|---|
| S1 | Critical | `sos` Edge Function upserted any incident id with the service-role key and no caller check — anyone could overwrite / flip any incident, including `demo=false` | device credential (`<uuid>.<secret>`, only sha256 stored), ownership check in `sos_ingest`, demo can never become real, rate limits per IP + device, size limit | rls_02 #1–10 |
| S2 | High | `approve_change()` SECURITY DEFINER in `public`, callable by anon, approved with a NULL approver | caller, MFA, approver-role checks; execute revoked from anon | rls_01 #17–24 |
| S3 | High | `in_district()` matched any role with that or a NULL district (cross-district reads) | `private.has_role_in(role, district)` | rls_02 #22 |
| S4 | Medium | audit-chain trigger ran as the inserting user (who cannot read the log) → `prev` reset to zeros | definer function + advisory lock | rls_03 #30, seed check |
| S5 | Medium | staff UPDATE policy allowed changing any incident column | column grants: status, assigned_to, outcome | rls_02 #20 |
| S6 | Medium | tracking link route did not exist; tokens were stored in plain text on `incidents.track_token` | hashed, expiring, revocable `tracking_links`; public page shows first name only and never the duress flag | rls_02 #26–35 |
| S7 | Medium | iOS SMS step reported "done" when the composer merely opened | honest states (`composer_opened` ≠ sent ≠ delivered) end to end | sync-ack tests |
| S8 | Medium | Sakhi refused a victim ("my ex tracks me") as misuse; a Tenglish request to read a wife's messages was not refused | victim-frame check; romanised misuse pattern | sakhi-regressions |
| S9 | Medium | TV/movie dialogue triggered an automatic SOS | media context → ask first (never silently ignored) | sakhi-regressions |
| S10 | Low | the public tracking page showed the viewer's own vaccine reminders | reminders skipped on external pages | browser check |
| S11 | Low | launch animation could reveal the app while a disguise is on | skipped with a disguise and on external pages | code |
| S12 | Low | web CSP blocked Supabase entirely (and would have needed loosening) | CSP adds only the configured Supabase origin (https + wss) | build |
| S13 | Medium | opening a tracking link in a browser that holds her app data resumed her SOS engine (evidence recording asked for the microphone) | SOS engine, triggers and timers start only when the tab shows her own app | browser check |

## Design properties kept
Only the coordinator starts/ends an SOS; Sakhi has no cancel tool and reaches the coordinator only via
`assistant-gate.ts` · AES-256-GCM state + Keychain keys · PBKDF2 PIN records, throttling, duress PIN never locks out ·
no analytics / ad SDKs · Sakhi conversations never leave the device · service-role / SMS keys only in Supabase secrets.

## Open risks (ranked)
1. **Admin auth: wired, not yet proven live** — staging / production now use Supabase Auth (password + TOTP, aal2 gate, roles from `user_roles`; RLS still the guard). Sign in once on the staging project (enrol, verify, wrong code, no-role account) before exposing the portal; several admin pages still save only locally (ENVIRONMENT_SETUP.md → Admin portal).
2. ~~Web SOS on a legacy engine~~ — **fixed**: the web SOS runs on the shared coordinator and mirrors to the server (`core/sos-engine.js`, `core/sos-sync.js`). Also fixed: a contact's tracking page no longer starts her SOS engine, triggers or microphone when opened in a browser that holds her data.
3. Device credential is trust-on-first-use: a stolen phone keeps its credential until revoked (`devices.revoked_at`).
4. Rate limits are per IP / device in Postgres; no WAF or captcha on Auth yet.
5. Tracking link holders can see her trail until expiry (≤ 72 h, default 12 h); revocation UI not built yet.
6. Seeded demo tracking tokens are known strings — staging only; the seed refuses production.
7. No secret-scanning CI and no dependency audit triage.
