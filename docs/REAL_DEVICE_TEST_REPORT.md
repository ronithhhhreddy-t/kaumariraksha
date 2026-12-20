# Real device test report

Date: 19 December 2026. Phone: OnePlus CPH2707, Android 17, USB. Build: release APK, sha256 starts `decafb2544c8d302`.
No contact names, numbers or positions are recorded here. "Emulator" means it was seen on an Android 17 emulator with
fictional contacts, not on the phone. Several checks ran on earlier builds of the same day, not again on the last one.

| Feature | Phone | Notes |
|---|---|---|
| Install, open, background protection notice | PASS | Protection stops at each update or restart until the app is opened once |
| Permissions (SMS, location incl. background, microphone, notifications) | PASS | Battery use unrestricted |
| SOS by holding 3 s | PASS | Texts left with no tap. See the SOS report for delivery |
| End SOS with PIN | PASS | Entered by the owner, twice |
| SOS button tapped 5 times | NOT TESTED | 3 taps correctly do nothing. Five taps send real texts, so the owner must be ready |
| Power button pressed 5 times | NOT TESTED | Off by default. The phone's own 5-press Emergency SOS is on by default and can call 112 |
| Keyboard key cannot start an SOS | PARTIAL | Cause fixed and covered by a test; a key press was not repeated on the phone |
| Screen-off help words, 5-second countdown | NOT TESTED | PASS on emulator |
| Real position, nearby police and hospitals, walking routes | PASS | Live data; police and hospitals are listed first |
| Sakhi, typed (English, romanised Telugu and Hindi) | PASS | 19 to 116 ms, on the phone |
| Sakhi, spoken question | PASS | One question |
| Sakhi without internet on the phone | NOT TESTED | The engine makes no network call; tested off-device |
| Fake call conversation | NOT TESTED | Needs the owner's voice. PASS on emulator |
| Calculator disguise and PIN | NOT TESTED | Loop corrected in code |
| Demo mode absent | PASS | |
| Other screens open and show content | PASS | About 40 screens viewed; not every button in them was pressed |

## Phase 2: 20 December 2026

Phone: the same OnePlus CPH2707 over USB. Release APK built on 20 Dec at 03:37 (164,737,532 bytes, sha256 starts `247db074f678230a`),
installed with `adb install -r`. The phone's installer asks to confirm every update from a computer. Volume kept at 10 % or lower.
SMS permission was left off and no trusted contact was added, so nothing in this session could text anyone. Test data was
synthetic: LMP 2026-08-01, a doctor's due date of 2027-05-15, a child "Test Baby" born 2026-10-10, and plate AP 31 TX 1234.

| Feature | Phone | Notes |
|---|---|---|
| Install over the previous build | PASS | App data had been reset earlier (onboarding showed); onboarding redone with test choices |
| Offline language screen | PASS | Telugu hearing "Built in · preparing on first use"; Telugu, Hindi and English speaking voices installed |
| Live camera reflection scan | PASS after fix | First build: black preview and a CameraX configure timeout. Fixed in the native view, rebuilt: preview, torch blinking, counters |
| Reflection found on a real lens | NOT TESTED | No test object or camera |
| Cab Safety: plate check, start, reached | PASS | Overdue reminder set at expected + 10 min and removed on "I have reached" |
| Cab Safety: plate read from a photo | NOT TESTED | No real plate during the session |
| Cab Safety: texts to contacts | NOT TESTED | SMS off and no contacts by design. Needs the owner's go-ahead |
| Pregnancy: LMP, EDD, doctor's date, Td, reminders without duplicates | PASS | See MATERNAL_CARE_VERIFICATION.md |
| Nearby government facilities | PASS after fix | Two classification bugs fixed during the test |
| Maternal danger check | PASS after fix | No longer names a demo facility from another city |
| Child: schedule, missed, given, reschedule, under-5 guide | PASS after fix | Reschedule badge and layout fixed during the test |
| Password manager sheet on the plate and date fields | FAIL | Google Password Manager offers the app's saved login when these fields get focus. `importantForAutofill="no"` was added and is in the build, but the sheet still appears; tap Cancel. No credential was used |
| Airplane-mode SOS: queued, sent when the network returns | NOT TESTED | Sends real texts; waits for the owner to say "ready" |
| Telugu help words (voice and fake call) on the phone | NOT TESTED | Can start an SOS; waits for "ready" |
| Sakhi voice states and interrupting on the phone | NOT TESTED | Spoken danger words can start an SOS; waits for "ready" |
| Emergency dialler button | NOT TESTED | Not pressed: it opens the dialler with 112 |
| Phone → server upload of rides, staging migration 0020 | NOT TESTED | Upload not built; 0020 needs Supabase authorisation |

During the session one tap landed on the Safety Shield screen near the large SOS button after a deep link opened a different
screen than expected. A single tap does not start an SOS (it needs a 3 s hold or 5 taps) and the status stayed "Protected".

## Phase 2 part 3: real-device run, 20 December 2026 (OnePlus CPH2707, Android 17)

APK built 20 Dec 09:2x, installed with `adb install -r` + on-phone Install tap. Volume ≤ 10 %.

| Test | Status | Evidence |
|---|---|---|
| Safety zones screen (`mother001://map/zones`) | PASS | 9 zones listed with direction, distance, risk, evidence ("Nearest 24×7 help 4.3 km away", "No verified incident reports within 500 m"), source "© TomTom", updated time, confidence low, coordinates; "Insufficient verified safety data" banner shown |
| Zone risk levels | PASS after fix (APK sha d363e4d7…, installed 09:36) | Before the fix all 9 showed LOW RISK although help is 3.5–4.3 km away. Thresholds changed (LOW ≥ 80, MEDIUM ≥ 60): help far away alone now gives MEDIUM; HIGHER needs moderated reports. Unit test added. No zones are labelled HIGHER without reports, by design. Re-test: "0 higher · 9 medium · 0 low", each "Insufficient verified safety data. Rated only on how far 24×7 police / hospitals are (medium risk)" |
| Tracker Scan names | PASS | 1 min scan: 9 devices heard, 0 trackers. Listed "Smartwatch RL" (−53 dBm, very close), "Microsoft device (no name broadcast)" (company 0x0006), "ACER" — each with maker, first/last seen, confidence. No device was called an AirTag |
| SOS in airplane mode (hold 3 s) | PARTIAL | Airplane mode on (verified `airplane_mode_on=1`, radio POWER_OFF). SOS started; screen: "Airplane mode is on … texts are saved on this phone and go out by themselves when the network is back"; SMS rows "2 SMS queued, sent automatically when the network is back", then a reminder "1 SMS queued"; location shared (last known ±21 m), 2 audio clips encrypted on the phone. Nothing claimed as sent |
| Emergency dialler opens by itself in airplane mode | FAIL → fixed in code, not yet re-tested | The 112 call row showed "Needs your tap"; the dialler did not open by itself, because the planner only marked the extra `call-emergency` step for the dialler, not the main call when it is already 112. Planner fixed + 2 unit tests |
| SOS ended with the owner's PIN while in airplane mode | PASS | Owner entered the PIN on the phone; SOS history shows "cancelled · hold · 9:30:27"; bar back to "Protected" |
| Held texts after the SOS ends | PASS (by design) | Texts waiting for network are held in the app, not handed to Android, and the network watcher stops once the SOS ends, so the 3 held texts were dropped: airplane mode was turned off at 09:36 and nothing was sent |
| Queued SMS go out when the network returns during an active SOS | NOT TESTED | Needs an SOS left running while airplane mode is turned off |
| Emergency dialler opens by itself (after fix) | PASS | 09:39, APK d363e4d7…, airplane mode on (radio POWER_OFF), owner's go-ahead. Hold-to-SOS → within 2 s the phone's dialler (`com.android.contacts/.DialtactsActivityAlias`) was in front with **112** typed and "Emergency Call 112" listed. Call was NOT pressed; Back returned to the app; `mCallState=0` (no call). Call row: "No mobile network: the dialler was opened with 112. Press Call; Android connects emergency calls in airplane mode." The call itself still needs her tap: Android does not let an app place it |
| Second SOS ended with the owner's PIN | PASS | History: "cancelled" 9:39:01; airplane mode then turned off and Wi-Fi back on (in service); held texts dropped, nothing sent |

## Phase 2 part 4: Sakhi voice, cab photo, Telugu voices, admin (20 Dec 2026, 09:45–10:08, airplane mode ON, set by the owner)

Speech was played from the Mac speaker (macOS voices Samantha / Rishi / Lekha / Geeta), so recognition accuracy here is
a lower bound: a person speaking into the phone is clearer.

| Test | Status | Evidence |
|---|---|---|
| Sakhi mic closed before she spoke | FAIL → fixed, PASS | Before: Google's offline recogniser was told to close 1.4 s after opening ("NO_SPEECH_DETECTED") → "I didn't hear anything". Fix (`AndroidDictation.kt`): until speech is heard it restarts quietly for up to 8 s. Log after fix: `error=7 heard=false t=1750ms` → mic reopened → `withSpeech: true` |
| Sakhi listening language | FAIL → fixed, PASS | The mic followed the app language only. New "Mic: English / हिंदी / తెలుగు" chips on the Sakhi screen (saved; also follows the language she types in) |
| Sakhi hands-free picked up room noise | FAIL → fixed in code (unit-tested), not re-tested on the phone | One-word fragments ("bhai", "Ek") got replies. Now one word only counts if it is yes / no / ok (en, hi, te) or a help word; `handsFreeWorthy` test |
| English offline recognition from the Mac speaker | PARTIAL | "What is the women helpline number" → "and what happened that women help numbers" |
| Telugu offline recognition (bundled Vosk, free speech) | PARTIAL | "నా హక్కులు ఏమిటి" → "ఒకటి". Free-form Telugu on the small model is weak; the fake call now gives it the help-phrase list. Google's Telugu offline pack, if downloaded, is used instead |
| Telugu female voice | PASS (voice chosen); the owner should confirm by ear | Installed offline Telugu voices: te-in-x-tee-local, te-in-x-teg-local. The owner heard teg as male, so tee is now female (Sakhi, Amma), teg male (Nanna). Log: `speak locale=te-IN voice=te-in-x-tee-local` |
| Cab photo via Sakhi ("I am in cab" + photo), airplane mode | PASS | Synthetic test image (red car, badge "DZIRE", plate "AP 31 TX 1234", labelled SYNTHETIC). Cab Safety filled: plate AP 31 TX 1234 (82 %), model "Maruti Suzuki Dzire" (from the badge), colour "Red" (car body around the plate). Sakhi's chat reply: "Number plate: AP 31 TX 1234 · Model (from the badge): Maruti Suzuki Dzire · Colour (estimate): Red…" |
| Model when no badge is visible | by design | Not guessed from the car's shape; one-tap buttons (Dzire, Etios, Ertiga, Innova, Wagon R, Swift, Aura, Xcent, Auto-rickshaw) |
| Fake call "help me" in en / te / hi, Telugu fake call in airplane mode | NOT TESTED | Starts a real SOS: waiting for the owner |
| Admin: Safety reports moderation (new page) | PASS (demo) | See ADMIN_PORTAL_COMPLETE_INTEGRATION_REPORT.md |
