// On-device text models with rules-based fallbacks. A model only gives a label and a probability; what the
// app does is decided by the rules below (danger sign → red card + 108; scam → red flags + 1930).
import { LinearModel, type LinearModelFile } from './linear.ts';
import scamW from './weights/scam.ts';
import dangerW from './weights/danger.ts';
import intentW from './weights/intent.ts';
import { checkScam, type ScamResult, type ScamFlag } from '../scam-rules.ts';
import { matchKeyword } from '../voice-match.ts';
import { DANGER_SIGNS } from '../data/health.js';
import { concepts } from '../sakhi/lexicon.ts';

export { LinearModel, type LinearModelFile } from './linear.ts';
export { featurize, normText } from './featurize.ts';

type Name = 'scam' | 'danger' | 'intent';
const files: Record<Name, LinearModelFile | null> = { scam: scamW, danger: dangerW, intent: intentW };
const cache: Partial<Record<Name, LinearModel | null>> = {};
let disabled = false;

/** Content packs can deliver newer signed weights at runtime. */
export function setModelFile(name: Name, file: LinearModelFile | null): void { files[name] = file; delete cache[name]; }
/** Low-end phones / user setting: use the rules only. */
export function setModelsDisabled(v: boolean): void { disabled = v; }
export function getModel(name: Name): LinearModel | null {
  if (disabled) return null;
  if (!(name in cache)) {
    try { cache[name] = files[name] ? new LinearModel(files[name]!) : null; } catch { cache[name] = null; }
  }
  return cache[name] ?? null;
}
export const modelInfo = () => (['scam', 'danger', 'intent'] as Name[]).map((n) => ({ name: n, loaded: Boolean(getModel(n)), version: files[n]?.version ?? null, metrics: files[n]?.metrics ?? null }));

/* ───────── scam detector ───────── */
export type ScamLabel = 'digital_arrest' | 'sextortion' | 'kyc_bank' | 'lottery_prize' | 'job_loan' | 'delivery_courier' | 'investment' | 'safe';
export const SCAM_LABEL_TEXT: Record<ScamLabel, string> = {
  digital_arrest: '“Digital arrest” scam', sextortion: 'Sextortion threat', kyc_bank: 'Fake KYC / bank message', lottery_prize: 'Fake lottery / prize',
  job_loan: 'Fake job or loan offer', delivery_courier: 'Fake delivery / courier message', investment: 'Investment / trading scam', safe: 'Looks safe',
};
const SCAM_ADVICE: Record<ScamLabel, string> = {
  digital_arrest: 'Police, CBI or courts never arrest anyone on a video call or ask for money to “clear” a case. Hang up. Do not pay. Call 1930.',
  sextortion: 'Do not pay — paying leads to more demands. Save evidence and report at cybercrime.gov.in or call 1930. StopNCII.org can help stop images spreading.',
  kyc_bank: 'Banks never ask for OTP, PIN or KYC through a link. Call the number on your card or passbook. If money left your account, call 1930 now.',
  lottery_prize: 'You cannot win a prize you never entered. Never pay a “fee” to receive money. Block and report: 1930.',
  job_loan: 'Real jobs and loans do not ask you to pay first. Check the company yourself. If you paid, call 1930 within the hour.',
  delivery_courier: 'Courier companies do not ask for payment through random links. Check on the official app or website.',
  investment: '“Guaranteed” high returns are a trap. Do not transfer money or install trading apps from strangers. Report at 1930.',
  safe: 'No scam pattern found. Still never share an OTP or PIN, and verify by calling the official number yourself.',
};
export interface ScamCheck extends ScamResult { label: ScamLabel; p: number; source: 'model' | 'rules'; call: '1930' }

export function classifyScam(text: string): ScamCheck {
  const rules = checkScam(text);
  const m = getModel('scam');
  const flags: ScamFlag[] = rules.flags;
  if (!m) {
    const label: ScamLabel = rules.verdict === 'scam' ? (flags.some((f) => f.key === 'sextortion') ? 'sextortion' : 'digital_arrest') : rules.verdict === 'likely' ? 'lottery_prize' : 'safe';
    return { ...rules, label, p: rules.verdict === 'scam' ? 0.9 : rules.verdict === 'likely' ? 0.7 : 0.3, source: 'rules', call: '1930' };
  }
  const top = m.predict(text);
  const label = top.label as ScamLabel;
  let verdict: ScamResult['verdict'] = label === 'safe' ? (rules.verdict === 'unclear' ? 'unclear' : rules.verdict) : top.p >= 0.75 ? 'scam' : top.p >= 0.5 ? 'likely' : 'careful';
  // Over-warn: the rules can raise the verdict, never lower it.
  const rank = { unclear: 0, careful: 1, likely: 2, scam: 3 } as const;
  if (rank[rules.verdict] > rank[verdict]) verdict = rules.verdict;
  const title = label === 'safe' ? rules.title : SCAM_LABEL_TEXT[label];
  const advice = label === 'safe' && verdict !== 'unclear' ? rules.advice : SCAM_ADVICE[label];
  return { verdict, title, advice, flags, phrases: rules.phrases, label, p: top.p, source: 'model', call: '1930' };
}

/* ───────── danger-sign parser (NOT a diagnosis) ───────── */
interface Sign { id: string; group: string; text: { en: string; te: string; hi: string }; kw: string[] }
const SIGNS = DANGER_SIGNS as Sign[];
export interface DangerCheck {
  signs: { id: string; text: Sign['text']; group: string; p: number; via: 'model' | 'rules' | 'both' }[];
  red: boolean;
  /** what to do — always the MCP-card guidance, never a diagnosis */
  actions: string[];
  call: '108' | '102' | null;
  disclaimer: string;
}
export function parseDangerSigns(text: string, opts: { pregnantOrInfant?: boolean } = {}): DangerCheck {
  const found = new Map<string, { p: number; via: 'model' | 'rules' | 'both' }>();
  for (const s of SIGNS) if (matchKeyword(text, s.kw)) found.set(s.id, { p: 1, via: 'rules' });
  const m = getModel('danger');
  if (m) for (const { label, p } of m.predictLabels(text)) {
    if (label === 'none') continue;
    const prev = found.get(label);
    found.set(label, { p: Math.max(p, prev?.p ?? 0), via: prev ? 'both' : 'model' });
  }
  const signs = [...found].map(([id, v]) => { const s = SIGNS.find((x) => x.id === id); return s ? { id, text: s.text, group: s.group, p: v.p, via: v.via } : null; }).filter(Boolean) as DangerCheck['signs'];
  const red = signs.length > 0;
  return {
    signs, red,
    actions: red ? ['Go to the nearest 24×7 PHC or hospital now', `Call ${opts.pregnantOrInfant ? '102 (free JSSK transport) or 108' : '108'} for an ambulance`, 'Tell your ASHA worker', 'Take the MCP card with you'] : ['No danger sign recognised. If you are worried, call 108 or see a doctor — this check can miss things.'],
    call: red ? (opts.pregnantOrInfant ? '102' : '108') : null,
    disclaimer: 'This is not a diagnosis. It only matches the danger signs printed on the MCP card.',
  };
}

/* ───────── Sakhi intent ───────── */
export type Intent = 'emergency_now' | 'legal_dv' | 'legal_workplace' | 'legal_other' | 'scheme' | 'health_danger' | 'health_general' | 'scam' | 'safety_plan' | 'help_point' | 'greeting' | 'out_of_scope'
  // v4 classes (ml/text/data.ts)
  | 'mental_health' | 'cyber' | 'child_safety' | 'app_help' | 'legal_process' | 'public_harassment';
const INTENT_RULES: [Intent, RegExp][] = [
  ['emergency_now', /(following me|attacking|kidnap|help me now|save me|bachao|kapadandi|కాపాడండి|बचाओ|he will kill|trying to (rape|kill)|locked me|beating me now)/i],
  ['scam', /(otp|upi|digital arrest|lottery|kyc|cbi|courier|parcel|scam|fraud|investment|loan app|sextort)/i],
  ['health_danger', /(bleed|blood|fits|convulsion|fever|not feeding|not drinking milk|breath|swelling|headache|water leak|labour|yellow|రక్తం|ఫిట్స్|ज्वर|बुखार|खून)/i],
  ['scheme', /(scheme|yojana|pmmvy|jsy|jssk|benefit|money for|amount|sukanya|thalliki|deepam|stree shakti|ration|apply for|పథకం|योजना)/i],
  ['legal_workplace', /(office|workplace|boss|colleague|manager|posh|internal committee)/i],
  ['legal_dv', /(husband|in-laws|in laws|beats|hits me|domestic|dowry|throw me out|భర్త|पति|ससुराल)/i],
  ['legal_other', /(stalk|follow|morphed|photo|child marriage|pocso|fir|police complaint|zero fir|legal aid|lawyer|court|section|act)/i],
  ['help_point', /(nearest|near me|police station|one stop|hospital|phc|where is|shelter)/i],
  ['health_general', /(vaccine|pregnan|baby|period|diet|food|anganwadi|asha|weeks)/i],
  ['safety_plan', /(safety plan|leave home|escape|go bag|plan to leave)/i],
  ['greeting', /^(hi|hello|namaste|namaskaram|hey|నమస్కారం|नमस्ते)\b/i],
];
/** Intent model input: the text plus language-independent concept tokens from the Sakhi lexicon
 *  ("భర్త", "pati" and "husband" all add "kxhusband"), so one example in English also teaches Telugu and
 *  Hindi. The SAME function is used by ml/text/train.ts, so training and inference match. */
export function intentText(text: string): string {
  const ks = [...concepts(text).keys()].map((k) => `kx${k.replace(/_/g, '')}`);
  return ks.length ? `${text} ${ks.join(' ')} ${ks.join(' ')}` : text;
}
export function classifyIntent(text: string): { intent: Intent; p: number; source: 'model' | 'rules' } {
  // Emergency phrases are always caught by the rule first — a model must never be the reason an emergency is missed.
  if (INTENT_RULES[0][1].test(text)) return { intent: 'emergency_now', p: 1, source: 'rules' };
  const m = getModel('intent');
  if (m) { const t = m.predict(intentText(text)); if (t.p >= 0.45) return { intent: t.label as Intent, p: t.p, source: 'model' }; }
  for (const [intent, re] of INTENT_RULES) if (re.test(text)) return { intent, p: 0.6, source: 'rules' };
  return { intent: 'out_of_scope', p: 0.5, source: 'rules' };
}
