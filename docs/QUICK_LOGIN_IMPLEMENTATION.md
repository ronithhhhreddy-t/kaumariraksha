# Quick Login / Test Accounts

A dropdown on the sign-in screen that signs a tester in as one of the synthetic staging personas
(`DEMO_USER_PROVISIONING.md`) in one tap. It exists only in staging and development builds.

## What a pick does (phone and web)

1. Signs out any current session, so a different persona is always a different session.
2. Signs in with Supabase Auth (email + password) as that persona. This is a **real session**; no mocked user.
3. Loads her own rows. Row-Level Security decides what comes back:
   - profile (name, language, onboarding state)
   - preferences (app and SOS-message language)
   - trusted contacts with their invitation status
4. Replaces this device's local name, language and contacts with them.
5. Forces demo mode on, so nothing a persona does can send a real SMS or place a real call.
6. Opens the persona's screen:
   - phone: Home, Invitations, Contacts or Walk
   - web: the page she came from

The tester sees the persona's name and scenario **before** signing in. Normal email, phone and Apple sign-in are unchanged and appear right below.

## Why it cannot reach a production build

| Layer | Phone (`apps/mobile`) | Web (`apps/web`) |
|---|---|---|
| Build config | `app.config.ts` puts `extra.quickLogin` in the bundle **only** when the build runs with `MOTHER_BUILD=staging`. Otherwise it is `null`. | The values live only in `.env.development.local` / `.env.staging.local`. A production `vite build` loads neither file, and the code also refuses when `MODE === 'production'`. |
| Project identity | `quickLoginReady()` (core) requires the app's Supabase URL to be exactly `https://<staging ref>.supabase.co`. A URL typed in Settings or a production project turns it off. | same function |
| Allowlist | Only the six `@mother001.test` app personas (`APP_PERSONAS`). Test Staff is never offered. | same list |
| Server | Personas exist only in the staging project. Their emails do not exist in production, so the password opens nothing there. | same |
| Secrets | Only the publishable key and a **test-only** password. No secret or service-role key; the build never sees one. | same |

The UI hiding the panel is not the control. When the config is missing, `quickLogin()` itself refuses.

## Running a staging build

```bash
# phone: values from apps/mobile/.env.local (gitignored): MOTHER_DEMO_PASSWORD, MOTHER_STAGING_PROJECT_REF
MOTHER_BUILD=staging npx expo run:ios --configuration Release
# web
npx vite --mode development          # dev server
npx vite build --mode staging        # staging bundle
```

## Evidence (2026-12-16)

- `packages/core/tests/demo-personas.test.ts` (6 tests) covers:
  - the gate is on only for a staging build pointed at that same project
  - it is off with no config, the `{}` a store build really embeds, a short password, a wrong project, a look-alike URL or an invalid ref
  - the staff persona is never offered
  - emails are unique
- `apps/mobile/tests/quick-login-gate.test.ts` (2 tests): without `MOTHER_BUILD=staging`, `extra.quickLogin` is `null` even when the env file holds the password.
- Phone builds:
  - The iOS **staging** build embeds the config, and the panel shows with the 6 personas (screenshot).
  - The Android **normal** release APK embeds `extra.quickLogin = {}`. It contains the password 0 times and has no panel on the Account screen.
- Web bundle check: a production `vite build` contains the test password **0** times; `vite build --mode staging` contains it once.
- Web dev server: the "Quick Login / Test Accounts · STAGING" panel shows on `#/login` with the persona list (checked in the browser pane).
- Persona sessions, profile loading and RLS were checked by `npm run verify:demo-users` (38/38) using the same credentials. Following the project's no-typing-passwords rule, the agent did not tap through each persona in the simulator UI. A tester should do this once per release candidate on a staging build.
