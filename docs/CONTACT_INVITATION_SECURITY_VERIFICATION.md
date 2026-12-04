# Trusted-contact invitations: security verification (27 Nov 2026)

Scope: `apps/mobile/src/platform/auth.ts` (createInvitation, answerInvitation, listServerContacts, revokeContact),
screens `app/(tabs)/protect/invites.tsx` and `app/invite/[token].tsx`, database `contact_invitations`,
`trusted_contacts`, `public.accept_contact_invitation()` (migrations 0005 and **0011**), the incident visibility
policies, and Realtime.

```bash
npm run test:live
```

Run against the staging project (MOTHER-001, Tokyo, `env=staging`). Fictional `*.test` accounts only, created and
deleted by the tests; every SOS is demo (no SMS, no calls).

## 1. Result

| Check | How verified | Result |
|---|---|---|
| Token entropy | 24 random bytes from the OS CSPRNG (`expo-crypto` on the phone) → 192 bits, base64url | ✅ |
| Token storage | only `sha256(token)` stored (`token_hash ~ '^[0-9a-f]{64}$'`); the raw token exists only in the link she shares | ✅ owner reads only hashes (test) |
| Token in logs/analytics | no `log.*` call receives it; the app has no analytics SDK | ✅ code audit |
| Expiry | app sets 7 days; database refuses > 14 days (policy) and refuses accepting after `expires_at` | ✅ live: 30-day insert refused; expired token refused |
| Single use | `accepted_at` set on first answer; reuse refused | ✅ live (accept and decline paths) |
| Only the owner can invite | insert policy requires `trusted_contacts.owner_id = auth.uid()` | ✅ live: stranger and contact both refused |
| Cannot accept own invitation | function checks `owner_id <> auth.uid()` | ✅ live (main suite) |
| Sign-in required | `auth.uid()` null → refused; anon has no EXECUTE | ✅ live |
| Decline | status `declined`, `contact_user_id` null, link used up | ✅ live |
| **Duplicate invitations (takeover)** | two open links for one contact | ❌ **found**, ✅ **fixed** (below) |
| Contact sees only what was shared | K sees his own contact row only: not her other contacts, invitations, maternal or child profiles | ✅ live |
| Live tracking while active | K reads the incident; stranger X cannot | ✅ live (and main suite: locations + Realtime) |
| Revocation | she deletes the contact → K can no longer read the incident or its locations, and receives **no Realtime events** for new locations | ✅ live (5-second watch, 0 events) |

Live suites after the fix: **44/44** (main 26 · phone account + invitation flow 9 · invitation security 9).

## 2. The defect found

With two open invitations for the same contact (she taps "Send invite" twice, or a first link is forwarded), after K
accepted the first link a stranger holding the **second** link could accept it. That switched `contact_user_id`
from K to the stranger, so the stranger would follow her next SOS live and K would not.

Fix: `server/supabase/migrations/0011_invitation_no_takeover.sql` (a function replacement, no data change). It is
applied to staging and recorded in the migration history.

- a contact that is already **active** cannot be answered again through any link (to change who it is, she removes
  him and adds again);
- answering any invitation (accept or decline) **voids every other open invitation** for that contact.

The local PGlite suite (108 + 6) still passes with 0011 applied.

## 3. What remains for human review

1. **She cannot see which account accepted.** The owner sees "Accepted", not the accepting person's name or email
   (the profile of another user is not readable under RLS). A leaked first link could still be accepted by the
   wrong person before her contact opens it. Recommendation: show the accepter's display name to the owner (needs a
   narrow, owner-only view) and/or ask the contact to confirm the last 4 digits of the owner's phone.
2. The invite link is a custom scheme (`mother001://`). On a phone without the app it does nothing. A verified
   HTTPS link (Universal Link / App Link) needs the production domain.
3. The signed-in accept/decline UI was not tapped through on a device. The same functions were exercised end to end
   against staging by the live tests, and the screens were checked signed-out on both platforms.
