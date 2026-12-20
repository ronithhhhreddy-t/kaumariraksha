# R5 — Telugu/Hindi Support, TTS, Accessibility & Onboarding

## Localization (`en`, `te`, `hi`)
- Core dictionary `packages/core/src/i18n/index.ts` passes `missingTranslations() === []`.
- New Phase-2 screens (`care/index.tsx`, `rights.tsx`, `onboarding.tsx` 5-step flow, `home/index.tsx` quick actions, `triggers.tsx`) use trilingual strings throughout.
- Fixed hardcoded English leaks in `protect/sos.tsx` (`demo` label).
- Fonts bundled offline on both Mobile and Web (`Noto Sans Telugu`, `Noto Sans Devanagari`, `Plus Jakarta Sans`, `Inter Tight`).

## Text-to-Speech (R5.1)
- Added reusable `SpeakButton` (`apps/mobile/src/ui/speak-button.tsx`) with Play/Stop/Replay via `expo-speech` (`en-IN`, `te-IN`, `hi-IN`).
- Integrated on Pregnancy timeline, Danger-sign result, and Offline Rights Q&A answers.
- Web PWA uses `speechSynthesis` (`te-IN` / `hi-IN` / `en-IN`) with graceful fallback when browser voices are unavailable.
- Text is always displayed visually — speech is never the only channel.

## Mobile Accessibility, Web Text Scaling & 360px Layout (R5.2)
- Raised mobile `Button` `small` variant minimum height from `40` → **`48`** (`minTouch = 48`).
- Added explicit `@media (max-width: 360px)` rules AND **Web `textScale` toggle (`A` / `A+` / `A++`: 100% / 115% / 130%)** in `apps/web/src/styles/base.css` and `apps/web/src/pages/settings.js`.
- Localized shell `aria-label`s in `apps/web/src/components/shell.js`.
- Fixed `--muted` contrast (`#9a8a9c → #6b5a6e`) in `apps/web/src/styles/v5.css`.
- **Verified Lighthouse 12.8.2 Accessibility (`apps/web/dist`, `#/welcome`):** **`100 / 100` (`0` failed audits)** — [lighthouse-a11y.json](./evidence/lighthouse-a11y.json).
- **Pending physical-device / human checks:** Android Accessibility Scanner on OnePlus Nord 5, live `te-IN`/`hi-IN` TTS playback, and native-speaker review.

## First-Run Onboarding ≤ 5 Steps & Replayable (R5.3)
- **Mobile (`apps/mobile/app/onboarding.tsx`)**: Default `QUICK` flow reduced from 7 → **5 steps** (`welcome → language → contacts → permissions → summary`); replayable via Settings → "Run onboarding again".
- **Web (`apps/web/src/pages/account.js`)**: Reduced from 12 → **5 steps** (`language → welcome → contacts → permissions → done`); added **Replay onboarding** button in `apps/web/src/pages/settings.js`.
