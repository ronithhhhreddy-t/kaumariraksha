# Cab Safety / ride evidence

Menu → Travel Safe → Trips & Cab Log → **Cab Safety** (`app/(tabs)/map/ride.tsx`).

1. **Photo of the cab:** the camera opens. The number plate is read **on the phone** (ML Kit text recognition, no
   upload).
2. **Plate:** Indian plate formats only, every state code, and the BH series. The reader fixes common
   letter/digit mix-ups (O→0, I→1, S→5…), and each fix lowers the confidence.
   - **She always sees the plate and confirms or corrects it.** Below 75 % the screen says "Not sure, please
     correct it".
   - The record notes whether the plate was typed, confirmed from the photo, or corrected.
3. **Details (optional):** model, colour, driver name, destination, notes, expected time (15–90 min or none).
4. **Start ride:**
   - Boarding position and time are saved.
   - The photo is **encrypted** into her vault, with the same key as SOS audio; the plain copy is deleted.
   - An **SMS goes to up to 5 trusted contacts**, for example: `Lakshmi boarded a cab at 9:05 pm. Vehicle: AP 31 TX
     1234, Swift Dzire, white. … Boarded here: https://maps.google.com/?q=… - sent by Kaumari Raksha (details she
     recorded; the cab itself is not tracked)`.
   - Each contact's status is shown as Android reports it. Demo mode sends nothing and says so.
5. **During the ride:** "I have reached", SOS, Send again, Cancel. At the expected time + 10 min a notification asks
   "Have you reached?". It never starts an SOS by itself.
6. **SOS during a ride:** the first SOS text gets `Cab: <plate> <model> <colour>`, and the ride is linked to the SOS.

**Server:** migration `0020_ride_evidence.sql` adds:
- ride columns on `trips`
- `trip_share_events`
- a private `ride-evidence` bucket (JPEG, 4 MB, one folder per user)
- audit triggers
- RLS for support staff: two-step sign-in, own district, and only rides she shared with the support team or that are
  linked to an SOS they can see

The admin dashboard has a **Cab rides** page.

**Never claimed:** police tracking, cab tracking or driver tracking. The screen says this, and so does the text.

## Results

| Check | Result | Evidence |
|---|---|---|
| Plate reading from OCR text (clean, split over 2 lines, letter/digit fixes, BH, non-plates, bad state) | PASS | `packages/core/tests/ride.test.ts` (9 tests) |
| SMS text says it is not tracking | PASS | same |
| Overdue only after the grace period | PASS | same |
| Database rules (owner, stranger, responder without 2-step, other district, staff can't edit, audit) | PASS | `server/supabase/tests/rls_10_ride_evidence.sql` (13 checks); whole DB suite 236 + 60 PASS |
| Admin page type check | PASS | `tsc --noEmit` |
| Phone uploads rides to the server | NOT IMPLEMENTED | The schema, RLS and admin page are ready; the phone keeps rides locally. Uploading needs a signed-in account path (Edge Function), not built in this pass |
| Migration 0020 on staging | NOT TESTED | Not applied: needs your Supabase authorisation |
| Plate typed and checked on the phone | PASS | "ap31tx1234" typed → "✓ AP 31 TX 1234" |
| Start ride with no contacts, then "I have reached" | PASS | Active card, "Not sent to anyone yet", no-tracking note; overdue reminder scheduled for expected + 10 min (seen in `dumpsys alarm`) and removed on "I have reached"; ride moved to Past rides as Reached |
| Photo → plate on the phone with a real plate | NOT TESTED | No cab plate available during the session |
| SMS to an authorised test contact | NOT TESTED | Needs your go-ahead |
