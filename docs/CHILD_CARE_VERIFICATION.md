# Child care verification

| Requirement | Status | Notes |
|---|---|---|
| Newborn registration (name, date of birth) | PASS (existing) | |
| National Immunisation Schedule, birth to 16 years | PASS (existing data) | `data/health.js` `VACCINE_VISITS` |
| Reminder 2 days before | PASS (existing) | |
| Reminder on the due day | PASS (new, unit test) | |
| No duplicate reminders | PASS (unit test) | Stable ids, diff against what is already scheduled |
| Mark given / undo | PASS (existing); reminders now follow | A dose marked given loses its reminders |
| New date from the health worker | PASS (unit test) | Reminders move to her date |
| Missed doses | PASS | Shown as "Missed", with "ask your ASHA / ANM for the next date". **No catch-up schedule is invented** |
| Under-5 guide: hygiene, fungal, viral, feeding, warning signs; te / hi / en; offline | PASS (unit test) | Built into the app. The test checks every line exists in all 3 languages and that no medicine or dose is named |
| Review by a paediatric clinician | NOT TESTED | Not claimed |
| On the phone: add child, reminders | PASS | Synthetic child born 2026-10-10 → "12 reminders on this phone" |
| On the phone: missed doses, no invented catch-up | PASS | Birth and 6-week shown "Missed" with the ASHA/ANM banner. A visit counts as missed 14 days after its due date (existing rule) |
| On the phone: mark given / undo | PASS | Birth dose → "Done", Undo shown |
| On the phone: reschedule | PASS after fix | 6-week moved to 2026-12-24. Bug found: still showed "Missed" and the button overflowed the row; fixed and re-checked on the phone |
| On the phone: under-5 guide | PASS | Five sections shown offline, with "go to a doctor now if…" signs |
