# Phase-2 Medical Review Status — R2 Maternal & Child Care

**Status:** `BLOCKED BY EXTERNAL APPROVAL`

## Current State
- **Deterministic rule engine (`packages/core/src/maternal.ts`):** Implemented and automated-tested (**20/20** scenarios PASS in `ml/eval/maternal-danger/run.ts`; **90.21%** line coverage).
- **Written medical/faculty approval:** **NOT YET OBTAINED** (never fabricated).
- **Source baseline:** MoHFW / MWCD Mother and Child Protection (MCP) Card & NHM ANC Guidelines (`MCP-Card-2018-NHM / NIS-2026`, verified `2026-11-24`).

## Open Items Requiring Qualified Review
1. **Faculty/Medical Sign-Off** on all 20 scenarios in [R2_DANGER_SIGN_EVALUATION.md](./R2_DANGER_SIGN_EVALUATION.md) — sign-off table below is intentionally blank until signed.
2. **Clinical wording items flagged in `packages/core/src/data/health.js`:**
   - `p-pain` (severe belly pain) and `p-move` (reduced fetal movement) — confirm inclusion alongside MCP Card box.
   - `n-breath` ("60 or more a minute" threshold) — confirm vs MCP Card wording ("difficulty in breathing").
   - `fIPV-3` at 9–12 months and `HPV` campaign — confirm current Andhra Pradesh / India NIS schedule.
   - Telugu and Hindi clinical wording review by native-speaking healthcare staff.
3. **Local PHC / Hospital Verification:**
   - **DEMO DATA NOTICE:** PHC and Anganwadi pins in `packages/core/src/data/help-points.js` are marked `verified: false` (demo coordinates around Visakhapatnam/Araku) and MUST be verified against official district health directories before public deployment.
4. **Verified Emergency Referral Numbers (consistent across app & docs):**
   - `108` — Emergency Ambulance (pregnancy & newborn danger signs)
   - `102` — Pregnancy/Infant transport (where state JSSK service operates)
   - `112` — National Emergency (police, fire, ambulance)

## Faculty Sign-Off Sheet (Blank Until Signed)
| Reviewer Name | Qualification / Department | Date | Decision | Signature |
|---|---|---|---|---|
| _Pending_ | _Pending_ | _Pending_ | `PENDING` | _Pending_ |
