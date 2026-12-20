# R3 — Offline Rights & Helpline Guidance

## Corpus & Offline Matching
- **Curated Q&A file:** `packages/core/src/data/rights-qa.ts` — **50 curated trilingual Q&A pairs** (`en`, `te`, `hi`) across 10 required categories:
  1. Domestic Violence Act (`PWDVA 2005`) — 7
  2. Maternity Benefit Act (`1961 / 2017 Amendment`) — 6
  3. POSH Act (`2013`) — 6
  4. Women's Legal Rights (`BNS 2023`, `Dowry Prohibition Act`) — 6
  5. Workplace Harassment — 4
  6. Domestic Abuse Support (`One Stop Centre`, `181`, `Tele-MANAS`) — 4
  7. Cybercrime Reporting (`IT Act 2000`, `1930`, `cybercrime.gov.in`) — 5
  8. Child Protection (`POCSO 2012`, `PCMA 2006`, `1098`) — 4
  9. Police Assistance (`Zero FIR / BNSS 173`, `NALSA 15100`, arrest rules) — 4
  10. Government Women Welfare (`PMMVY`, `JSY`, `SSY`, `Mission Shakti`) — 4
- **Full source table:** [R3_40_PLUS_QA_SOURCES.md](./R3_40_PLUS_QA_SOURCES.md)
- **Offline matcher (`packages/core/src/rights-matcher.ts`)**: Unicode token overlap + curated multilingual keyword matching + char 3-gram cosine similarity; explicit abstention when `confidence < 0.32` (never invents legal advice).
- **Approved-source registry fixed (`packages/core/src/sakhi/sources.ts`)**: Added `indiacode.gov.in`, `labour.gov.in`, `112.gov.in`, `stopncii.org`.
- **Helplines (`packages/core/src/data/helplines.js`)**: Verified `181`, `112`, `1098`, `1930`, `108`, `14416`, `15100` — all available offline; demo-safe `useDial()` applied to `scam.tsx`, `rights.tsx`, and `helplines.tsx`.
- **UI**: Mobile `apps/mobile/app/(tabs)/sakhi/rights.tsx` and Web `apps/web/src/pages/phase2.js` (`#/rights`), both with Read Aloud TTS.

## Evaluation (`ml/eval/rights-qa/run.ts`)
- Curated pairs: **50** (target ≥ 40)
- In-scope accuracy: **17 / 20 (85.0%)** (target ≥ 85%)
- Out-of-scope abstention: **2 / 2 (100%)**
- Query latency: **median 0.684 ms, p95 1.131 ms**
- Remaining misses (all returned closely related provisions in the same Act, never fabricated advice):
  - `R02` (`te`): `"అత్తారింటి నుండి బయటకు గెంటేస్తే నాకు హక్కు ఉందా?"` scored `0.313` (just below `0.32` threshold).
  - `R10` (`hi`): matched `dv-01` instead of `dv-03`.
  - `R17` (`en` typo): matched `posh-01` instead of `posh-03`.
