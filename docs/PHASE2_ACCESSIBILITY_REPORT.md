# Phase-2 Accessibility & Localization Report (R5)

**Status:** `PARTIALLY IMPLEMENTED` (Web Lighthouse **100/100** & automated checks PASS; Android Accessibility Scanner, live Android TTS & native-speaker review pending).

## Real Lighthouse 12.8.2 Audit (`apps/web/dist`, `#/welcome`)
- **Artifact:** [lighthouse-a11y.json](./evidence/lighthouse-a11y.json)
- **Initial run:** `96 / 100` (1 failed audit: `color-contrast` on `--muted: #9a8a9c` over `#f6eff3` / `#ffffff`, ratios `2.85` & `3.23`).
- **Fix applied:** Updated `--muted: #6b5a6e` in `apps/web/src/styles/v5.css`, rebuilt `apps/web/dist`, re-ran Lighthouse 12.8.2.
- **Verified result:** **`100 / 100` · `0` failed audits** (exceeds target `≥ 90`).

## Web & Mobile Accessibility Improvements Completed
- Added **Web `textScale` toggle (`A` / `A+` / `A++`: 100% / 115% / 130%)** in `apps/web/src/pages/settings.js` & `apps/web/src/styles/base.css`.
- Localized **shell `aria-label`s** (`Kaumari Raksha home`, `Expand/Collapse menu`, `Search the menu`, `Quick actions`, `Notifications`, `Language`, `Settings`, `Help centre`, `Sign in/out`, `Switch theme`) in `apps/web/src/components/shell.js`.
- Verified built CSS bundle flags: `width=device-width`, `<html lang=...>`, `@media (max-width: 360px)`, `overflow-x: hidden`, `prefers-reduced-motion`, bundled offline `noto-sans-telugu` & `noto-sans-devanagari`.
- Mobile `Button` minimum height raised to **`48` dp** (`apps/mobile/src/ui/index.tsx`).
- Core i18n completeness: `missingTranslations() === []` (`pack-sakhi.test.ts`).
- Onboarding: **5 steps** max & replayable on both Mobile (`onboarding.tsx`) and Web (`account.js` + Settings Replay link).

## Still Pending (Device / Human Review)
| Check | Target | Status |
|---|---|---|
| Android Accessibility Scanner (OnePlus Nord 5) | 0 critical issues | Pending physical device |
| Actual Android `te-IN` / `hi-IN` / `en-IN` TTS playback & replay | Clear voice output | Pending physical device |
| Native Telugu & Hindi translation review | Rural-friendly accuracy | `BLOCKED BY EXTERNAL APPROVAL` |
