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

## V9 update (17 Dec 2026): release scans, dependency triage, pen-test plan

**Risk 7, partly closed.** `scripts/scan-secrets.ts` (3 tests in `server/supabase/tests/scan-secrets.test.ts`)
scans built files, including APK/IPA archives and Hermes bytecode. It looks for every secret-named value in the
local env files (UTF-8 and UTF-16) plus key patterns (Supabase secret, Twilio, Meta, private keys, service-role
JWTs). With `--production` it also flags Quick Login markers and test-account emails. It prints names, never
values. It is not wired into CI yet (no CI exists).

Results on 17 Dec 2026:

| Build | Findings |
|---|---|
| Production phone JS bundle (`expo export`, iOS + Android Hermes) | **0**, after the fix below |
| Production web `dist/` and admin `dist/` | **0** |
| Staging Android APK | Only the staging test password inside `app.config`. This is by design: Quick Login on the staging build. No service-role key and no Supabase secret key. |

Fixed during the scan: the production phone bundle contained the six test-account emails. No password, but it
should not ship. Metro keeps whole modules, and `quickLoginReady` lived in the same file as the persona list.
The gate now has its own module (`packages/core/src/quick-login-gate.ts`), the shared index no longer exports
the list, and the staging-only code imports `@mother/core/demo-personas.ts` directly.

**Dependency triage.** `npm audit`: 16 findings (2 critical, 1 high, 13 moderate). `cross-spawn` was updated
7.0.6 → 7.1.2 within its range.

| Package | Severity | Where it runs | Decision |
|---|---|---|---|
| vitest, tinypool, @vitest/mocker | critical / moderate | tests on the dev machine | The fix is vitest 5 (major). Plan it with the next tooling update. Never shipped. |
| @xmldom/xmldom (via @bacons/xcode → @expo/plist 0.0.18) | high | `expo prebuild` for the Watch target, dev machine | Not in the app. Remove the risk when @bacons/apple-targets drops the old plist. |
| css-what / css-select (react-native-svg) | moderate | phone, only in `SvgCss` / `SvgCssUri` | The app does not use those parsers. The audit "fix" is a downgrade to react-native-svg 10, rejected. |
| expo, @expo/fingerprint, minimatch, glob, uuid, @bacons/* | moderate | build tooling | The audit "fix" is a downgrade to Expo 52, rejected. Re-check on the next Expo SDK upgrade. |
| @maplibre/maplibre-react-native | moderate | phone | The fix is a major upgrade (11.3). Schedule it with map work and test it on devices. |

Not done: `npm audit fix` (not even the non-forced one, because it also reshuffles unrelated platform binaries).

### Pen-test plan (not yet performed)

Run this against **staging only**, using demo accounts and a dedicated test recipient. Do not call 112, and do not
message real contacts. Record each finding with its endpoint, request, expected result, actual result and fix.

| # | Area | Test | Pass when |
|---|---|---|---|
| P1 | RLS | Using each persona's JWT, read and write every table and every Storage bucket that belongs to another persona (`npm run test:db` covers the policy logic offline; this repeats it live). | Every cross-user read or write is refused. |
| P2 | Admin | A plain user calls admin RPCs, edits `user_roles`, or puts a role in `user_metadata`. Also try an admin without TOTP (aal1). | Refused. Roles come only from `user_roles`, and admin requires aal2. |
| P3 | `sos` | Use a forged or other device's token; replay; send oversized or malformed JSON; flood it. | 401/403, rejected, 413/400, then 429. No incident is changed. |
| P4 | `relay-inbox` | Send a packet with a bad signature, an expired TTL, too many hops, a replayed packet_id, a wrong recipient key, or a burst from one device. | Each is rejected by the existing checks. No incident is created. |
| P5 | `track` | Guess tokens, use an expired or revoked token, enumerate incidents. | 404. No timing difference between unknown and expired tokens. |
| P6 | `sms-status` / `whatsapp-webhook` | Send no signature, a wrong signature, or a replayed body. | 401/403. No status change. |
| P7 | Evidence | Fetch another owner's chunk, open after revoke or expiry, re-share after revoke, read the bucket without authentication. | Refused. The bucket is private. A share cannot be renewed. |
| P8 | Contacts | Accept an invitation twice, accept an expired one, accept another user's, enumerate invitation tokens. | Refused. Each token is single-use. |
| P9 | Phone app | Decompile the release APK and IPA: look for secrets, debug flags, exported Android components, cleartext traffic, and backup of the PIN or keys (Android `allowBackup`, iOS file protection). | `scan-secrets` shows 0. Nothing sensitive is exported or backed up in plaintext. |
| P10 | Web | CSP, clickjacking on `/track`, XSS through names and notes, and service-worker cache poisoning. | No script injection. The tracking page cannot be framed. |
| P11 | Quick Login | Production build: look for the button, its route, and its config. Staging build pointed at another project. | Absent in production. Off when the project does not match. |
| P12 | Abuse | Fake nearby reports in bulk, moderator bypass, bulletin spoofing. | Only approved reports show. Bulletins need the staff role. |

Tools: OWASP ZAP or Burp against the staging functions, MobSF for the APK/IPA, `supabase` CLI with a persona JWT
for RLS. An outside tester should repeat this before production.
