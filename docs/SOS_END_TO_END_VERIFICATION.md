# SOS end-to-end verification

19 December 2026. Two real SOS sessions ran on the phone, marked "TEST ONLY", to contacts the owner had added.

| | Session 1 (14:49) | Session 2 (18:16) |
|---|---|---|
| Started by | Holding the button, agreed with the owner | **Tester's mistake**: an Enter key pressed an old "Send SOS now" card in the chat |
| Texts recorded as sent | 7 | 9 |
| Ended by | Owner's PIN | Owner's PIN |

16 texts in total; about 5 had been agreed.

| Step | Status | Evidence |
|---|---|---|
| SMS to all contacts, no tap | PASS | First texts recorded 3 s after the start in session 2 |
| SMS delivered to the other phone | NOT TESTED | Session 2 records still say "pending": no delivery report. Ask the contacts |
| Location in the SMS, and follow-ups | PARTIAL | Follow-ups went out; message content was not read back in session 2 |
| "I am safe" text after the PIN | PASS | Both sessions |
| Wrong PIN does not cancel | PASS on emulator | |
| WhatsApp without a tap | BLOCKED | Needs WhatsApp Cloud API credentials and approved templates |
| Call to 112 without a tap | BLOCKED | Android does not allow it; one tap |
| Texting helplines automatically | BLOCKED | No helpline offers this to the app |
| Audio clips recorded and received by the server | PASS on emulator | Not checked for the two phone sessions |
| Admin portal plays the audio | PASS (staging) | Byte-identical for the assigned responder; others refused; each play logged |
| Public live-tracking link | BLOCKED | No public web address is set up |
| Help words or code word → SOS | PASS on emulator | Screen off, fake call, Sakhi chat |
| SOS with no internet | PASS on emulator (hold) | Spoken trigger offline: NOT TESTED |

Rules: hold, 5 taps and a confirmed Sakhi request start at once. Spoken words and the power button give a 5-second
countdown; other automatic triggers 10 seconds. At most 8 texts each way per SOS with two contacts, plus the safe text.
