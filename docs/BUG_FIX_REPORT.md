# Bug fix report

| Problem | Cause | Fix | Checked |
|---|---|---|---|
| Enter key started a real SOS | Android gave key focus to an old "Send SOS now" card | SOS controls never take key focus | Test; not repeated on phone |
| 1-second touch became a full SOS | The touched icon was replaced during the hold, so the lift was lost | Icon no longer receives the touch | Emulator |
| Fake call and Sakhi went deaf after an SOS | A recording clip restarted after the PIN | New clip loop that stops for good | Emulator, test |
| Code word missed in Telugu and Hindi script | Letters were compared | Compared by sound; short words must match exactly | Emulator, test |
| Dead call screen after an SOS | Screen stayed open behind it | Closes when it returns to view | NOT TESTED on a device |
| Speech cut-off setting ignored | Wrong number type sent to Android | Corrected | Emulator |
| No police or hospitals in rural areas | 10 km search limit | Text search beyond it | Phone |
| Safer Routes offered only medical shops | Nearest eight places were taken | Police and hospitals first | Phone |
| Home took over 30 s to find the position | Waited for a fresh fix | Last known position first | Phone |
| Text box hidden by the keyboard in Sakhi | Page did not move | Box moves above the keyboard | Phone |
| Help and About were wrong for Android | iPhone text | Rewritten | Phone |
| Sakhi's wrong answers | See the Sakhi report | | Phone and tests |

Added: SOS by 5 quick taps, and by 5 power-button presses (off by default).
