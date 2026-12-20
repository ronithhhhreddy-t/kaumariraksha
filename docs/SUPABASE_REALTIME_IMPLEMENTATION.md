# Supabase: auth, realtime, RLS, storage, functions

_16 Dec 2026. Schema: `server/supabase/migrations/0001–0011` (applied to **staging only**; production is separate
and was not touched). No migration was added in this pass: the existing schema already had what the new
onboarding needs. Nothing was reset, dropped or overwritten._

## What onboarding uses

| Need | Existing table / API | Access |
|---|---|---|
| Phone or email account | Supabase Auth (`/auth/v1/otp`, `/verify`, `/token`, `/signup`) | Anon key only |
| Name, language | `profiles.name`, `profiles.preferred_lang`; `user_preferences` | RLS: her own row |
| Onboarding progress | Kept in the encrypted device state (resumable offline); `profiles.onboarding` jsonb exists for later sync | — |
| Consents, devices | `user_consents`, `devices` | RLS: her own rows |

The phone app never ships the service-role key; it uses the anon key plus her session token (RLS does the rest).
Edge Functions that need elevated access (`sos`, `track`, `contact-ack`, `maps`, `publish-pack`) hold the service
key server-side.

## Auth status

- Email + password: implemented; not re-tested against staging in this pass.
- **Phone OTP: code is in place, the server is not.** `[auth.sms] enabled = false` and no SMS provider is set,
  so the server rejects `/otp` and the app shows "Sign-in by SMS is not switched on for this server yet". To
  enable: add a provider (Twilio / MessageBird / Vonage) with a DLT-registered template for India in the
  dashboard, then test with a team phone number. **Not tested end to end.**

## Realtime

- `0008_realtime_retention_audit.sql` adds `incidents`, `incident_events`, `incident_locations`,
  `acknowledgements`, `notifications`, `trips`, `trip_locations` to `supabase_realtime`. `postgres_changes`
  honours RLS, so subscribers get only rows they may SELECT (her incident, her active contacts, district staff
  with MFA). Nothing is broadcast publicly.
- **Subscribers:** the admin portal (`apps/admin/src/lib/remote.ts`), and since v7 the phone
  (`apps/mobile/src/platform/realtime.ts`) and web (`apps/web/src/core/live.js`) while signed in. The SOS outbox and
  `track` polling stay as the fallback.
- **Presence:** private `circle:<owner>` channels, timestamp only, never a location (migration 0012, applied to
  staging 16 Dec 2026, verified live). See `SUPABASE_REALTIME_FINAL_VERIFICATION.md`.

## Storage

No storage buckets are defined (`config.toml` has the example commented out). Evidence stays in the on-device
encrypted vault by design. If uploads are added later: a private bucket, path `<user_id>/…`, RLS on
`storage.objects`, signed URLs with short expiry.

## Tests

PGlite RLS suite: **108 passed, 0 failed** (`npm run test:db`); Edge Function tests: 6 passed. These run
locally against the same migrations, not against staging.

## Safe next steps (none applied)

1. Configure the SMS provider on staging and run one OTP with a team number.
2. Sync `profiles.onboarding` from the device when signed in (no schema change needed).
3. A relay-ingest function + table only when the BLE radio code exists (BLUETOOTH_SOS_ARCHITECTURE.md).
