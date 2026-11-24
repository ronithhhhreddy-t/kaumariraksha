# Model cards — scam classifier, danger-sign parser, Sakhi intent (1.0.0)
Linear models (softmax / sigmoid) over hashed word + character n-grams (packages/core/src/models/featurize.ts),
int8-quantised, 88 KB / 230 KB / 132 KB. Same featurizer for training (ml/text/train.ts) and inference.
Trained on template data written for the project (DATA_CARDS/text.md). Fixed seeds.

| | Scam (8 classes) | Danger signs (20 MCP signs, multi-label) | Sakhi intent (12) |
|---|---|---|---|
| Held-out templates, model alone | acc 47 % (en 78, hi 0, te 17) | sign recall 22 % | acc 57 % |
| As shipped (model + rules) | scam detected 38 %, safe flagged 20 % | **red-card recall 95.7 %**, exact sign 87 %, false red on “none” 75 % | 65 % |
| Scenarios | 5 / 5 | 4 / 5 | 5 / 5 |
| Status | beta — below target | meets the recall target; over-warns by design | beta — below target |

Rules always apply on top: scam rules can only raise a warning; danger-sign keyword rules are unioned
with the model (over-warn); emergency phrases are caught by a rule before any model. Outputs are never a diagnosis.
