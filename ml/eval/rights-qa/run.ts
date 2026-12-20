// R3.1: Offline Rights Q&A Evaluation Suite (24 questions: exact, paraphrased, Telugu, Hindi,
// English, mixed-language, spelling drift, and out-of-scope low-confidence checks).
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchRightsQuestion } from '../../../packages/core/src/rights-matcher.ts';
import { RIGHTS_QA } from '../../../packages/core/src/data/rights-qa.ts';

const CASES: { id: string; lang: string; type: string; query: string; expectedId: string | null }[] = [
  // Exact & paraphrased Telugu
  { id: 'R01', lang: 'te', type: 'exact_example', query: 'పని చేసే చోట నన్ను ఎవరైనా వేధిస్తే నేను ఏం చేయాలి?', expectedId: 'posh-01' },
  { id: 'R02', lang: 'te', type: 'paraphrase', query: 'అత్తారింటి నుండి బయటకు గెంటేస్తే నాకు హక్కు ఉందా?', expectedId: 'dv-02' },
  { id: 'R03', lang: 'te', type: 'paraphrase', query: 'ప్రసూతి సెలవు ఎన్ని వారాలు ఇస్తారు?', expectedId: 'mb-01' },
  { id: 'R04', lang: 'te', type: 'paraphrase', query: 'ఎవరో నా ఫోటోలను మార్ఫ్ చేశారు ఏం చేయాలి?', expectedId: 'cy-02' },
  { id: 'R05', lang: 'te', type: 'paraphrase', query: 'పోలీసులు జీరో ఎఫ్ఐఆర్ రాయడానికి నిరాకరిస్తే?', expectedId: 'pa-01' },
  { id: 'R06', lang: 'te', type: 'paraphrase', query: 'చిన్నారి ప్రమాదంలో ఉంటే ఏ నంబర్ కి కాల్ చేయాలి?', expectedId: 'cp-01' },
  { id: 'R07', lang: 'te', type: 'paraphrase', query: 'ఉచిత లాయర్ ఎలా పొందాలి?', expectedId: 'lr-04' },

  // Exact & paraphrased Hindi
  { id: 'R08', lang: 'hi', type: 'exact_example', query: 'अगर ऑफिस में मेरे साथ उत्पीड़न हो तो मैं क्या कर सकती हूं?', expectedId: 'posh-01' },
  { id: 'R09', lang: 'hi', type: 'paraphrase', query: 'मैटरनिटी लीव कितने सप्ताह की मिलती है?', expectedId: 'mb-01' },
  { id: 'R10', lang: 'hi', type: 'paraphrase', query: 'घरेलू हिंसा के खिलाफ शिकायत कैसे करें?', expectedId: 'dv-03' },
  { id: 'R11', lang: 'hi', type: 'paraphrase', query: 'डिजिटल अरेस्ट स्कैम की शिकायत कहाँ करें?', expectedId: 'cy-01' },
  { id: 'R12', lang: 'hi', type: 'paraphrase', query: 'बाल विवाह कैसे रोक सकते हैं?', expectedId: 'cp-03' },
  { id: 'R13', lang: 'hi', type: 'paraphrase', query: 'क्या रात में पुलिस महिला को गिरफ्तार कर सकती है?', expectedId: 'pa-03' },
  { id: 'R14', lang: 'hi', type: 'paraphrase', query: 'दहेज उत्पीड़न से कौन सा कानून बचाता है?', expectedId: 'lr-02' },

  // English, spelling drift & mixed-language
  { id: 'R15', lang: 'en', type: 'paraphrase', query: 'Can company fire me while I am pregnant?', expectedId: 'mb-03' },
  { id: 'R16', lang: 'en', type: 'paraphrase', query: 'What is One Stop Centre Sakhi?', expectedId: 'ds-01' },
  { id: 'R17', lang: 'en', type: 'typo', query: 'wrkpce harasment posh internl commitee', expectedId: 'posh-03' },
  { id: 'R18', lang: 'en', type: 'paraphrase', query: 'Someone is stalking me online', expectedId: 'lr-01' },
  { id: 'R19', lang: 'en', type: 'paraphrase', query: 'PMMVY cash benefit for pregnancy', expectedId: 'wf-01' },
  { id: 'R20', lang: 'mixed', type: 'mixed_lang', query: 'naku 1930 digital arrest scam complaint kavali', expectedId: 'cy-01' },

  // Out-of-scope / abstention checks (must NOT invent legal advice!)
  { id: 'R21', lang: 'en', type: 'out_of_scope', query: 'best recipe for masala dosa tonight', expectedId: null },
  { id: 'R22', lang: 'en', type: 'out_of_scope', query: 'who won the cricket world cup match yesterday', expectedId: null },
];

const results = CASES.map((c) => {
  const res = matchRightsQuestion(c.query);
  const actualId = res.confident ? res.best?.id ?? null : null;
  const pass = c.expectedId === null ? actualId === null : actualId === c.expectedId;
  return { ...c, actualId, confidence: res.confidence, pass };
});

const inScope = results.filter((r) => r.expectedId !== null);
const inScopePassed = inScope.filter((r) => r.pass).length;
const outScope = results.filter((r) => r.expectedId === null);
const outScopePassed = outScope.filter((r) => r.pass).length;
const pct = Math.round((inScopePassed / inScope.length) * 1000) / 10;

const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(here, 'out'), { recursive: true });
writeFileSync(join(here, 'out', 'latest.json'), JSON.stringify({
  generatedAt: new Date().toISOString(),
  qaPairCount: RIGHTS_QA.length,
  inScopeTotal: inScope.length,
  inScopePassed,
  accuracyPct: pct,
  abstentionTotal: outScope.length,
  abstentionPassed: outScopePassed,
  results,
}, null, 2));

console.log(`=== R3.1 Offline Rights Q&A Evaluation ===`);
console.log(`Curated Q&A pairs: ${RIGHTS_QA.length} (target >= 40)`);
console.log(`In-scope accuracy: ${inScopePassed}/${inScope.length} (${pct}%) [target >= 85%]`);
console.log(`Out-of-scope abstention: ${outScopePassed}/${outScope.length}`);
for (const r of results) {
  if (!r.pass) console.log(`MISS ${r.id} (${r.lang}): "${r.query}" expected=${r.expectedId} actual=${r.actualId} conf=${r.confidence}`);
}
if (RIGHTS_QA.length < 40 || pct < 85) process.exit(1);
