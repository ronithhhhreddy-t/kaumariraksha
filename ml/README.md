# ml/ — training and evaluation (all reproducible on a Mac, no GPU, fixed seeds)

| Folder | What | Run |
|---|---|---|
| kws/ | Keyword spotting: build data with system voices + synthetic noise, train with Create ML, evaluate per condition on held-out voices | `swift ml/kws/make_dataset.swift ml/kws/data` then `swift ml/kws/train_kws.swift ml/kws/data ml/kws/out` then `xcrun coremlcompiler compile ml/kws/out/MotherKWS.mlmodel apps/mobile/modules/mother-native/ios/` |
| text/ | Scam classifier, danger-sign parser, Sakhi intent — same featurizer as the apps; writes weights into packages/core | `node --experimental-strip-types ml/text/train.ts` |
| sakhi-llm/ | Instruction data from the legal library + schemes, LoRA script for a small open model | needs a GPU (Colab / Kaggle); not run |

Reports: `ml/kws/out/eval.json`, `ml/text/out/report.json`, summarised in docs/TEST_REPORT.md.
Model cards: docs/MODEL_CARDS. Data cards: docs/DATA_CARDS.
