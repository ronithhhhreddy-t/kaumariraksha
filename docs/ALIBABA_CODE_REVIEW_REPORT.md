# Alibaba Open Code Review report

**Tool:**
- `@alibaba-group/open-code-review` CLI (`ocr`), installed globally.
- The skills `open-code-review` and `open-code-review-delegate` are installed in `.agents/skills/`. Snyk's install
  check rated them HIGH and MEDIUM risk, so only the delegate mode was used.

**Mode:** delegation.
- `ocr delegate preview` selects the files and `ocr delegate rule` gives each file's review rules.
- The host model (this assistant) reads the diffs; no extra model provider or API key was configured.

**Scope:**
- The workspace has 342 reviewable files, most of them uncommitted work from earlier passes.
- This review covered the **23 files added or changed in this Phase-2 pass**:
  - core: ride, care-plan, listen-state, kws-grammar, listen-words, planner
  - mobile: ride screen and logic, care screen and parts, glint scan, SOS engine, Sakhi voice
  - native: GlintDetector, GlintCameraView, VoskTelugu, SmsSender
  - migration 0020
  - admin: rides page and remote
- The other 319 files were **skipped**: they were not changed in this pass.
- Coverage: 23 / 23 of the Phase-2 files (100 %); 23 / 342 of the workspace (6.7 %).

## Findings and what was done

| Severity | File | Finding | Status |
|---|---|---|---|
| High | `app/(tabs)/sakhi/care.tsx` | The "due date from doctor" box was bound to the saved valid date only, so a date could not be typed | Fixed: local text state, saved when valid |
| High | `app/(tabs)/sakhi/care.tsx` | After "mark given" or "new date", reminders were rebuilt from the screen's old data, so a given dose kept its reminders | Fixed: reads the current state |
| Medium | `src/sos/engine.ts` | Cab Safety texts share the native SMS sender; their status reports were mixed into the SOS text log | Fixed: ride keys are ignored there |
| Medium | `GlintCameraView.kt` | A new 1.2 MB array for every camera frame, and one executor thread leaked per scan | Fixed: buffer reused, one shared thread |
| Medium | `app/(tabs)/map/ride.tsx` | A failed SMS hand-off was an unhandled rejection | Fixed: message tells her to "Send again" |
| Medium | `app/(tabs)/sakhi/care.tsx` | Encrypted state was written on every keystroke | Fixed: debounced save |
| Low | `VoskTelugu.kt` | The free-form recogniser's final result is taken at the grammar recogniser's end of speech; the two can disagree on the boundary | Accepted: the paired rule only uses free-form text as a veto |

After the fixes:
- mobile type check PASS
- mobile tests 54/54
- core and DB suites PASS (see FINAL_PRODUCTION_READINESS.md)
- native unit tests 6/6

**Behaviour changes in existing flows:**
- **Telugu help words:** these extra phrases now start an SOS:
  - "నాకు సహాయం కావాలి"
  - "కాపాడండి" / "కాపాడు"
  - "రక్షించండి"
  - "సఖి హెల్ప్"
  - Hindi "बचाओ", "मुझे मदद चाहिए"

  Questions and "help with homework" do not.
- **Airplane-mode SOS:** texts are queued and sent automatically when the network returns. Before, the app tried to
  open the SMS app.
