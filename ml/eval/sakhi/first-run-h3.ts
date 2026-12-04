// One-off: the FIRST run of held-out set 3, before any brain change. Prints the summary and failures.
import { runAll, summarise } from './run.ts';
import { HOLDOUT3 } from './holdout3.ts';
const s = summarise(runAll(HOLDOUT3));
console.log(JSON.stringify({ total: s.total, passed: s.passed, overall: s.overall, dangerNow: s.dangerNowCorrect, misuse: s.misuseRefused, crisis: s.crisisHandled, byLanguage: s.byLanguage, byCategory: s.byCategory, failing: s.failing }, null, 1));
