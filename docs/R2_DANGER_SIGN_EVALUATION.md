# R2.4 — Maternal Danger-Sign Evaluation Sheet (Faculty Review)

- **Script:** `ml/eval/maternal-danger/run.ts`
- **Output artifact:** `ml/eval/maternal-danger/out/latest.json`
- **Automated rule-engine result:** **20 / 20 PASS** (target ≥ 18 / 20)
- **Faculty medical review status:** `BLOCKED BY EXTERNAL APPROVAL` (see [PHASE2_MEDICAL_REVIEW_STATUS.md](./PHASE2_MEDICAL_REVIEW_STATUS.md) — never fabricated)

| ID | Scenario | Expected Severity | Actual Severity | Call | Nearest PHC | Pass | Faculty Review |
|---|---|---|---|---|---|---|---|
| S01 | Vaginal bleeding in 2nd trimester | `critical_emergency` | `critical_emergency` | 108 | Populated | PASS | PENDING |
| S02 | Heavy bleeding after delivery | `critical_emergency` | `critical_emergency` | 108 | Populated | PASS | PENDING |
| S03 | Swelling of face and hands | `urgent_phc` | `urgent_phc` ("Go to PHC now") | 102 | Populated | PASS | PENDING |
| S04 | High fever in pregnancy | `urgent_phc` | `urgent_phc` ("Go to PHC now") | 102 | Populated | PASS | PENDING |
| S05 | Reduced fetal movement | `urgent_phc` | `urgent_phc` ("Go to PHC now") | 102 | Populated | PASS | PENDING |
| S06 | Severe headache only | `urgent_phc` | `urgent_phc` ("Go to PHC now") | 102 | Populated | PASS | PENDING |
| S07 | Blurred vision / seeing spots | `critical_emergency` | `critical_emergency` | 108 | Populated | PASS | PENDING |
| S08 | Convulsions / fits | `critical_emergency` | `critical_emergency` | 108 | Populated | PASS | PENDING |
| S09 | Shortness of breath / difficulty breathing | `critical_emergency` | `critical_emergency` | 108 | Populated | PASS | PENDING |
| S10 | Severe anaemia with breathlessness | `critical_emergency` | `critical_emergency` | 108 | Populated | PASS | PENDING |
| S11 | Severe belly pain | `urgent_phc` | `urgent_phc` ("Go to PHC now") | 102 | Populated | PASS | PENDING |
| S12 | Water leaking before labour pains | `critical_emergency` | `critical_emergency` | 108 | Populated | PASS | PENDING |
| S13 | Labour pains > 12 hours | `critical_emergency` | `critical_emergency` | 108 | Populated | PASS | PENDING |
| S14 | Multiple: severe headache + face swelling | `critical_emergency` | `critical_emergency` | 108 | Populated | PASS | PENDING |
| S15 | Multiple: fever + reduced fetal movement | `critical_emergency` | `critical_emergency` | 108 | Populated | PASS | PENDING |
| S16 | Multiple: bleeding + severe pain | `critical_emergency` | `critical_emergency` | 108 | Populated | PASS | PENDING |
| S17 | Unsure about fetal movement | `uncertain_check` | `uncertain_check` | 102 | Populated | PASS | PENDING |
| S18 | Unsure about swelling + no other symptoms | `uncertain_check` | `uncertain_check` | 102 | Populated | PASS | PENDING |
| S19 | No symptoms reported (all no) | `routine` | `routine` | — | Populated | PASS | PENDING |
| S20 | Empty checklist (no answers) | `routine` | `routine` | — | Populated | PASS | PENDING |

> Note: Facility pins in `packages/core/src/data/help-points.js` include demo PHC locations (`verified: false`) and must be verified with district authorities before public launch.
