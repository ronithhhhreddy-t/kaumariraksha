# Maternal care verification

Screen: Menu → Help & Rights → Maternal & Child Care → Pregnancy / Danger Check.
Existing calculations (`packages/core/src/maternal.ts`) were kept. Additions are in `care-plan.ts`, `src/care/` and
`care.tsx`. All tests used synthetic profiles.

| Requirement | Status | Notes |
|---|---|---|
| LMP / due date input, gestational age, trimester | PASS (existing tests) | Now **saved** (encrypted on the phone); before, it was lost on leaving the screen |
| EDD shown as an estimate | PASS | "LMP + 280 days… your doctor or a scan may give a better date" |
| Clinician / scan correction | PASS (unit test) | "Due date from doctor / scan" wins over LMP; the screen says which is used |
| ANC timeline (4 visits, MCP card) | PASS (existing) | Visits can be marked done and given a new date |
| TT / Td schedule | PASS | Doses can now be **marked given** (before, the button was missing) |
| Reminders 2 days before + on the day, no duplicates, offline | PASS (unit tests) | Stable ids. WorkManager replaces an existing one; removed items are cancelled. "Remind me tomorrow" snooze |
| Nearest PHC / CHC / government hospital from real location | PARTIAL | Real places from the maps service, government ones first by **name**. Shows source, "not verified", updated time and **no ratings**. Not checked against an official facility register |
| Danger-sign rules, urgency, emergency call | PASS (existing tests) | 108 / 102 call buttons. Nearby facilities shown when the result is not routine |
| Disclaimer: does not replace a clinician | PASS | Shown under the danger check and the MCP source |
| Clinical approval | NOT TESTED | No clinician has reviewed this. Not claimed |
| On the phone: LMP → age, trimester, EDD, estimate caveat | PASS | Synthetic LMP 2026-08-01 → 20w 0d, Trimester 2, EDD 2027-05-08, "This is an estimate (LMP + 280 days)" |
| On the phone: doctor's due date wins | PASS | 2027-05-15 typed → 19w 0d, "Using the date your doctor / scan gave" |
| On the phone: Td-1 "Mark given" | PASS | Shows "Given ✓" |
| On the phone: reminders, no duplicates | PASS | "6 reminders set … 6 new"; second tap "0 new, 0 removed", WorkManager job count unchanged (25 → 25). 6 matches the core plan for that profile |
| On the phone: nearby government facilities | PASS after fix | Source TomTom + time, "not verified", no ratings. Fixed during the test: "Primary Health Sub Center" was tagged Hospital (now PHC) and a homeopathy hospital was listed (now filtered) |
| On the phone: danger check "fever" | PASS after fix | URGENT PHC, Call 102 button (not pressed), clinician disclaimer. Fixed: the message named a bundled demo facility in another city; it now says "your nearest PHC" unless the facility is verified |
| Gestational age before 05:30 IST | FIXED | Was one day behind (UTC day); now uses the phone's local day; regression test added |
