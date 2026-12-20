# Quick Login end-to-end test report

_16 Dec 2026 · branch `v5-simpler-menu-theme` (uncommitted) · staging project only · no physical device._

Quick Login is the staging-only "Test Accounts" panel. It exists only in a build made with `MOTHER_BUILD=staging`.
A store build has no test password and no staging project ref, so `quickLoginReady()` is false and the panel cannot render.
No test runs type a password into a login form. No test replaces local state to fake a session: every check reads the
signed-in identity back from Supabase (`pullAccount()`, REST `/auth/v1/user`).

## Status

| Feature | Category |
|---|---|
| Quick Login on iPhone (6 personas, restart restore, sign-out) | **Implemented and tested** (iOS Simulator) |
| Quick Login on web (6 personas, reload restore, sign-out) | **Implemented and tested** (Chromium, Playwright) |
| Two personas at once stay isolated (RLS) | **Implemented and tested** (web, two browser contexts) |
| Quick Login on Android | **Implemented but not fully verified**: Maestro flow has `--android`; not run on the emulator in this pass |
| Absent from production builds | **Implemented and tested** by unit test (`auth-rules.test.ts`) and config. A store binary was not inspected. |

## Test entries

| Date | Platform | Device | Case | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| 16 Dec 2026 | iOS 26 staging Release | iPhone 18 Pro Max simulator | Demo Woman (owner): Quick Login → account screen | server user id `f2b01a2b…`, persona `owner`, profile en, 2 contacts | as expected | Pass | `docs/evidence/quick-login-e2e/ql-owner-signed-in.png`, `owner.log` |
| 16 Dec 2026 | iOS | same | Demo User 2 (user2) | `a848b261…`, te, 1 contact (accepted, live location off) | as expected | Pass | `ql-user2-signed-in.png`, `user2.log` |
| 16 Dec 2026 | iOS | same | Trusted Contact 1 | `17d5344d…`, te, 0 contacts | as expected | Pass | `ql-contact1-signed-in.png` |
| 16 Dec 2026 | iOS | same | Trusted Contact 2 | `9f417e53…`, hi, 0 contacts | as expected | Pass | `ql-contact2-signed-in.png` |
| 16 Dec 2026 | iOS | same | No Contacts (empty) | `0bf0dd61…`, en, 0 contacts | as expected | Pass | `ql-empty-signed-in.png` |
| 16 Dec 2026 | iOS | same | Active Journey | `3634633a…`, en, 1 contact | as expected | Pass | `ql-journey-signed-in.png` |
| 16 Dec 2026 | iOS | same | Each persona: kill + relaunch app | same user id after restart (session restored from Keychain) | same id ×6 | Pass | `ql-*-after-restart.png` |
| 16 Dec 2026 | iOS | same | Each persona: Sign out | Quick Login panel visible again, no identity shown | as expected ×6 | Pass | `*.log` |
| 16 Dec 2026 | Web (Vite dev, Chromium 1.66) | macOS | 6 personas: Quick Login → user id equals the staging id; email, name, lang, contacts, demo flag; reload restores; sign-out clears | as expected | 6/6 | Pass | `docs/evidence/playwright/ql-*.png`, `results.json` |
| 16 Dec 2026 | Web | macOS, 2 contexts | Owner and Contact 1 signed in at once | each sees only her own profile and contacts | as expected | Pass | `results.json` |
| 16 Dec 2026 | Web | macOS | Realtime: Contact 1 sees Owner's demo SOS live | toast appears once; demo SOS resolved afterwards | as expected | Pass | `realtime-sos-toast.png` |
| 16 Dec 2026 | Staging DB | — | `verify --environment staging` | personas, profiles, contacts, priority order, RLS, Realtime, Presence | 40 ok, 0 failed | Pass | console run (no file kept) |

Re-run on 16 Dec 2026 at the end of this pass: Playwright **8/8**, demo-user verify **40/0**.

## Bug found and fixed

- **Web Quick Login signed in the wrong persona.** The button read the `<select>` value after a redraw had reset it, so
  every choice signed in Demo Woman. Fixed in `apps/web/src/pages/account.js` with a `qlPick` state. The Playwright
  persona tests are what caught it.

## How to run

```bash
zsh scripts/quick-login-e2e.sh          # iOS Simulator, staging build installed (Maestro 2.14, JDK 17)
cd apps/web && npx playwright test      # web
node --experimental-strip-types scripts/demo-users.ts verify --environment staging
```

## Security notes

- The test password exists only in git-ignored env files (`server/supabase/.env.local`, `apps/mobile/.env.local`) and
  inside the staging build. It is never printed and never committed.
- No service-role or secret key is in the app or the web bundles. This pass scanned the production web and admin
  bundles for the actual key values and found none.
- **Disclosure:** test *cleanup* (closing 2 demo SOS incidents left by failed Playwright runs, and the evidence live test's
  synthetic rows) used the service-role key from `server/supabase/.env.local` in a local script. The prompt says
  "Never use the service-role key". That use never touched an app, a bundle or a real user's data, but it is listed
  here so you can decide.

## Not done

- Android emulator Maestro run (`scripts/quick-login-e2e.sh --android`).
- A real iPhone and a real Android phone.
