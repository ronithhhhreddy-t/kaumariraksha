# Demo user provisioning (staging only)

Synthetic test accounts for demos, Quick Login and live tests. They exist **only** in the staging Supabase project
(MOTHER-001). They are never created in production. The script never touches real users.

## Commands

```bash
npm run seed:demo-users -- --environment staging     # create or refresh (idempotent)
npm run verify:demo-users -- --environment staging   # 38 live checks: sessions, profiles, RLS, Realtime, Presence
node --experimental-strip-types scripts/demo-users.ts remove --environment staging --confirm-remove
```

All three read `server/supabase/.env.local`, which is gitignored and must contain:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (used only by the script, on this machine)
- `SUPABASE_PROJECT_REF`
- `MOTHER_STAGING_PROJECT_REF`
- `DEMO_USER_PASSWORD`

The password is a test-only value of 16+ characters. It is generated locally, never printed and never committed. Placeholders are in `server/supabase/.env.example`.

## Guards: the script refuses to run unless all of these hold

1. `--environment staging` is passed. There is no other value.
2. `SUPABASE_PROJECT_REF` equals `MOTHER_STAGING_PROJECT_REF`, and `SUPABASE_URL` is that project's URL.
3. The database's own marker says it is staging. `public.app_environment_name()` comes from migration 0012 and only the service role can call it.
   - If the marker says anything else, the script stops.
   - On a project without 0012 the script would say it is relying on the project-ref check alone. Staging has 0012 since 16 Dec 2026 and reports "database marker says staging".
4. It only works on accounts whose email is one of the listed `@mother001.test` personas.
   - If such an email exists **without** `user_metadata.demo = true`, the script stops and changes nothing.
5. `remove` deletes only listed personas that carry `user_metadata.demo = true`, and only with `--confirm-remove`.

Admin rights never come from user metadata. Test Staff's role is a row in `user_roles` (written with the service key). Staff still need MFA (aal2) to see any incident.

## Personas

| Persona | Email | Language | Scenario | App opens on |
|---|---|---|---|---|
| Demo Woman | demo.owner@mother001.test | en | 2 contacts (1 accepted, 1 invited), 1 past journey, 1 resolved demo SOS | Home |
| Demo User 2 | demo.user2@mother001.test | te | 1 accepted contact who does **not** get live location | Contacts → invitations |
| Trusted Contact 1 | demo.contact1@mother001.test | te | accepted contact of Demo Woman, Demo User 2 and Active Journey | Contacts → invitations |
| Trusted Contact 2 | demo.contact2@mother001.test | hi | invited by Demo Woman, not yet accepted | Contacts → invitations |
| No Contacts | demo.empty@mother001.test | en | no contacts, onboarding unfinished | Contacts |
| Active Journey | demo.journey@mother001.test | en | a walk in progress, shared with Trusted Contact 1 | Walk |
| Test Staff | demo.staff@mother001.test | en | `responder` in Visakhapatnam; needs MFA; **not** offered in the woman's apps | (admin portal) |

All data is synthetic:

- Phone numbers use the `+91 5555 5xxxxx` range. No Indian mobile number starts with 5.
- Places are labelled "(demo)".
- Contacts are linked through the real invitation flow (`contact_invitations` + `accept_contact_invitation`), not by writing rows directly.
- The demo SOS goes through the real `sos` Edge Function with `demo: true`. The server sends no SMS and places no calls for it.

## Last run (2026-12-16, staging)

- `seed`: 24 ok, 0 failed. All 7 accounts already existed and were refreshed, which proves the seed is idempotent.
- `verify`: 38 ok, 0 failed (after migration 0012).
  - Every persona gets a real session and loads its own profile.
  - Demo Woman cannot read Demo User 2's profile.
  - The No Contacts cannot read anyone's contacts or incidents.
  - Trusted Contact 1 sees Demo Woman's shared contact row and demo SOS, but not Demo User 2's incidents (sharing off) and not Demo Woman's profile.
  - Trusted Contact 2, who is still pending, sees nothing.
  - Trusted Contact 1 sees Active Journey's trail and receives a new point **live** (Realtime). Demo Woman receives nothing.
  - Test Staff without MFA sees no incidents.
  - A user cannot call the environment guard.
  - Circle Presence: Demo Woman and Trusted Contact 1 join her private circle and see each other online; the payload has no location; the No Contacts account is refused.

## Removing everything

The `remove` command above deletes the 7 accounts. Their rows go with them through `on delete cascade`: profile, preferences, contacts, invitations, trips and devices. The demo incident keeps its row with `user_id` set to null, and the retention job (0008) clears it. Nothing else is touched.
