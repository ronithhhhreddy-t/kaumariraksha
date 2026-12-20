// Government-scheme answers (v7 RAG). Every scheme answer is built ONLY from a structured scheme record
// (data/schemes.js, data/schemes-extra.ts) that carries its official source links, the date a person
// checked it, and what is still unconfirmed. On top of retrieval this adds:
//   • an approved-source check (sources.ts) — the link must be on the registry to be called official;
//   • freshness — checked ≤ 180 days ago = current, ≤ 365 = "please confirm", older = amounts withheld;
//   • verification status — unverified schemes are never stated as fact;
//   • fake / unknown scheme abstention — a scheme name we cannot match is never described;
//   • conflict detection — amounts in a document or message are compared with the verified record;
//   • a grounding check on the final text (grounding.ts) — no number may appear that the record lacks.
import { SCHEMES, LAST_REVIEWED } from '../data/schemes.js';
import { EXTRA_SCHEMES } from '../data/schemes-extra.ts';
import { approvedSourceFor, sourceReliability } from './sources.ts';
import { checkGrounding, extractClaims, asciiDigits } from './grounding.ts';
import type { Lang } from './lang.ts';

type L3 = Record<Lang, string>;
export type Verification = 'verified' | 'partial' | 'unverified';
export type Freshness = 'current' | 'confirm' | 'outdated' | 'never_checked';
export interface SchemeRecord {
  id: string; name: L3; short: L3; level: string; state: 'IN' | 'AP' | 'TS';
  benefits: string[]; documents: string[]; apply: string[]; link: string; sources: string[];
  verification: Verification; unverified: string[]; verifiedOn: string | null; status: 'active' | 'discontinued' | 'closed';
  note: string | null; aliases: string[];
}

const ALIASES: Record<string, string[]> = {
  pmmvy: ['matru vandana', 'maternity benefit', 'pregnancy money', 'pregnancy cash', 'మాతృ వందన', 'मातृ वंदना'],
  jsy: ['janani suraksha', 'delivery cash', 'hospital delivery money', 'జనని సురక్ష', 'जननी सुरक्षा'],
  jssk: ['janani shishu', 'free delivery', 'జనని శిశు', 'जननी शिशु'],
  pmsma: ['surakshit matritva', 'free antenatal checkup', '9th of every month', 'सुरक्षित मातृत्व'],
  ssy: ['sukanya', 'girl child savings', 'సుకన్య', 'सुकन्या'],
  poshan: ['anganwadi food', 'take home ration', 'nutrition', 'అంగన్‌వాడీ', 'आंगनवाड़ी'],
  osc: ['one stop centre', 'one stop center', 'sakhi centre', 'sakhi center', 'వన్ స్టాప్', 'वन स्टॉप'],
  nalsa: ['legal aid', 'free lawyer', 'dlsa', 'ఉచిత న్యాయ', 'मुफ़्त कानूनी', 'मुफ्त कानूनी'],
  vatsalya: ['vatsalya', 'sponsorship', 'వాత్సల్య', 'वात्सल्य'],
  pmuy: ['ujjwala', 'free gas connection', 'lpg connection', 'ఉజ్వల', 'उज्ज्वला'],
  standup: ['stand up india', 'standup india', 'business loan'],
  pmjay: ['ayushman', 'pm-jay', 'pmjay', 'health card', 'ఆయుష్మాన్', 'आयुष्मान'],
  'ts-arogya': ['arogya lakshmi', 'ఆరోగ్య లక్ష్మి'],
  'ts-kalyana': ['kalyana lakshmi', 'shaadi mubarak', 'కళ్యాణ లక్ష్మి', 'शादी मुबारक'],
  'ap-dv-cell': ['protection officer', 'domestic violence cell', 'dv cell'],
  'ap-relief': ['relief fund', 'victim compensation', 'rehabilitation fund'],
  'ap-thalliki': ['thalliki vandanam', 'talliki vandanam', 'thalli ki vandanam', 'తల్లికి వందనం'],
  'ap-deepam2': ['deepam', 'free gas cylinder', 'దీపం'],
  'ap-stree-shakti': ['stree shakti', 'free bus', 'స్త్రీ శక్తి'],
};

const stateOf = (level: string): SchemeRecord['state'] => (/andhra/i.test(level) ? 'AP' : /telangana/i.test(level) ? 'TS' : 'IN');
const acronym = (name: string) => (name.match(/\(([A-Z][A-Z-]{2,})\)/) ?? [])[1]?.toLowerCase();

let cache: SchemeRecord[] | null = null;
export function schemeRecords(): SchemeRecord[] {
  if (cache) return cache;
  type Base = { id: string; name: L3; short: L3; level: string; benefits: string[]; documents?: string[]; apply?: string[]; link: string; sources?: string[]; verified?: boolean | 'partial' | string[]; unverified?: string[]; verified_on?: string | null; status?: SchemeRecord['status']; reason?: string; source?: string };
  const toRec = (s: Base): SchemeRecord => {
    const v: Verification = s.verified === true ? 'verified' : s.verified === false ? 'unverified' : 'partial';
    const acr = acronym(s.name.en);
    return {
      id: s.id, name: s.name, short: s.short, level: s.level, state: stateOf(s.level),
      benefits: s.benefits, documents: s.documents ?? [], apply: s.apply ?? [], link: s.link, sources: s.sources ?? [s.link],
      verification: v, unverified: Array.isArray(s.verified) ? s.verified : s.unverified ?? [], verifiedOn: s.verified_on ?? null,
      status: s.status ?? 'active', note: v === 'unverified' ? (s.reason ?? s.source ?? null) : null,
      aliases: [...new Set([s.name.en.toLowerCase().replace(/\s*\(.*?\)\s*/g, ' ').trim(), s.name.te, s.name.hi, ...(acr ? [acr] : []), ...(ALIASES[s.id] ?? [])].filter(Boolean))],
    };
  };
  cache = [...(SCHEMES as unknown as Base[]).map(toRec), ...(EXTRA_SCHEMES as unknown as Base[]).map(toRec)];
  return cache;
}

export const REVIEW_DAYS = 180;
export const OUTDATED_DAYS = 365;
export function schemeFreshness(r: SchemeRecord, now: number): Freshness {
  if (!r.verifiedOn) return 'never_checked';
  const days = (now - Date.parse(`${r.verifiedOn}T00:00:00Z`)) / 86_400_000;
  return days <= REVIEW_DAYS ? 'current' : days <= OUTDATED_DAYS ? 'confirm' : 'outdated';
}

/* ───────── matching ───────── */
const norm = (s: string) => asciiDigits(s).toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
/** words that say "this is about a named scheme" */
export const SCHEME_WORD = /\b(yojana|yojna|scheme|schemes|abhiyan|karyakram|mission|programme|program|benefit|pathakam|padhakam)\b|(పథకం|పథకాలు|योजना|योजनाएँ|योजनाओं|स्कीम|అభియాన్|अभियान)/i;
export interface SchemeMatch { record: SchemeRecord; score: number; via: string }
export function matchSchemes(query: string): SchemeMatch[] {
  const q = ` ${norm(query)} `;
  const out: SchemeMatch[] = [];
  for (const r of schemeRecords()) {
    let best = 0; let via = '';
    for (const a of r.aliases) {
      const n = norm(a);
      if (n.length < 3) continue;
      if (q.includes(` ${n} `) || (n.length >= 6 && q.includes(n))) { const s = n.length >= 8 ? 1 : 0.85; if (s > best) { best = s; via = a; } }
    }
    if (best) out.push({ record: r, score: best, via });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** A proper-name-looking scheme mention we could not match ("Mahila Shakti Cash Yojana") → candidate fake. */
export function unknownSchemeName(query: string): string | null {
  if (!SCHEME_WORD.test(query) || matchSchemes(query).length) return null;
  const m = query.match(/((?:[A-Z][\w-]+\s+){1,6}(?:Yojana|Yojna|Scheme|Abhiyan|Karyakram|Mission))/) ?? query.match(/([\p{L}\s]{3,40})\s*(పథకం|योजना)/u);
  return m ? m[1].trim() : null;
}

export type Aspect = 'benefits' | 'documents' | 'apply' | 'eligibility' | 'overview';
export function aspectOf(query: string): Aspect {
  const q = query.toLowerCase();
  if (/(document|papers|proof|certificate|పత్రాల|పత్రాలు|డాక్యుమెంట్|दस्तावेज़|दस्तावेज|कागज़|काग़ज)/i.test(q)) return 'documents';
  if (/(apply|application|register|how (do|can|to) i get|where to go|దరఖాస్తు|అప్లై|आवेदन|अप्लाई|कैसे मिल)/i.test(q)) return 'apply';
  if (/(eligib|qualify|who can|can i get|am i|అర్హ|पात्र|पात्रता|कौन ले सकत)/i.test(q)) return 'eligibility';
  if (/(how much|amount|money|cash|rupees|₹|benefit|ఎంత|డబ్బు|నగదు|कितना|कितने|पैसा|पैसे|रुपये|राशि|लाभ)/i.test(q)) return 'benefits';
  return 'overview';
}

/* ───────── answers ───────── */
export type SchemeAnswerStatus = 'answered' | 'answered_with_caution' | 'unverified' | 'abstained' | 'not_a_scheme_question';
export interface SchemeCard {
  id: string; name: string; state: string; level: string; verification: Verification; freshness: Freshness; verifiedOn: string | null;
  sourceUrl: string; sourceOwner: string | null; sourceTier: 'official' | 'official-partner' | 'unlisted';
  benefits: string[]; documents: string[]; apply: string[]; stillUnconfirmed: string[];
}
export interface SchemeAnswer {
  status: SchemeAnswerStatus; aspect: Aspect; text: string; card: SchemeCard | null; alternatives: string[];
  /** 0–1; retrieval match × source reliability × freshness. Shown, never used as proof. */
  confidence: number; reasons: string[]; detailLang: Lang;
}

const DATE_FMT: Record<Lang, (d: string) => string> = {
  en: (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
  te: (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('te-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
  hi: (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('hi-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
};
const T = {
  lead: { en: (d: string) => `According to official government information checked on ${d}:`, te: (d: string) => `${d}న తనిఖీ చేసిన అధికారిక ప్రభుత్వ సమాచారం ప్రకారం:`, hi: (d: string) => `${d} को जाँची गई आधिकारिक सरकारी जानकारी के अनुसार:` },
  confirm: { en: 'This was checked more than six months ago. Please confirm on the official page before you rely on it.', te: 'ఇది ఆరు నెలల కంటే ముందు తనిఖీ చేసింది. నమ్మే ముందు అధికారిక పేజీలో నిర్ధారించుకోండి.', hi: 'यह छह महीने से पहले जाँचा गया था। भरोसा करने से पहले आधिकारिक पेज पर पुष्टि करें।' },
  outdated: { en: 'My information on this scheme is more than a year old, so I will not quote amounts. Please check the official page.', te: 'ఈ పథకంపై నా సమాచారం ఏడాది కంటే పాతది, కాబట్టి మొత్తాలు చెప్పను. అధికారిక పేజీ చూడండి.', hi: 'इस योजना पर मेरी जानकारी एक साल से पुरानी है, इसलिए मैं राशि नहीं बताऊँगी। आधिकारिक पेज देखें।' },
  unverified: { en: "I couldn't verify this scheme from an official source. What I have is from news reports, so please treat it as unconfirmed and ask at your village / ward secretariat.", te: 'ఈ పథకాన్ని అధికారిక మూలం నుండి నిర్ధారించలేకపోయాను. నా దగ్గర ఉన్నది వార్తల సమాచారం మాత్రమే, దయచేసి గ్రామ / వార్డు సచివాలయంలో అడగండి.', hi: 'मैं इस योजना की पुष्टि किसी आधिकारिक स्रोत से नहीं कर पाई। मेरे पास जो है वह समाचारों से है, कृपया ग्राम / वार्ड सचिवालय में पूछें।' },
  unknown: { en: (n: string) => `I couldn't find "${n}" in any official source I have. I don't want to give you an incorrect answer. Please check myscheme.gov.in or ask at your secretariat. If someone is asking you for money or an OTP for this scheme, it may be a scam: call 1930.`, te: (n: string) => `"${n}" ను నా దగ్గర ఉన్న ఏ అధికారిక మూలంలోనూ కనుగొనలేకపోయాను. తప్పు సమాధానం ఇవ్వడం ఇష్టం లేదు. myscheme.gov.in చూడండి లేదా సచివాలయంలో అడగండి. దీని కోసం ఎవరైనా డబ్బు లేదా OTP అడిగితే అది మోసం కావచ్చు: 1930కి కాల్ చేయండి.`, hi: (n: string) => `मुझे "${n}" किसी भी आधिकारिक स्रोत में नहीं मिली। मैं आपको गलत जवाब नहीं देना चाहती। myscheme.gov.in देखें या सचिवालय में पूछें। अगर कोई इसके लिए पैसे या OTP माँग रहा है तो यह धोखा हो सकता है: 1930 पर कॉल करें।` },
  noScheme: { en: "I couldn't verify this information from an official source. I don't want to give you an incorrect answer.", te: 'ఈ సమాచారాన్ని అధికారిక మూలం నుండి నిర్ధారించలేకపోయాను. తప్పు సమాధానం ఇవ్వడం ఇష్టం లేదు.', hi: 'मैं इस जानकारी की पुष्टि आधिकारिक स्रोत से नहीं कर पाई। मैं आपको गलत जवाब नहीं देना चाहती।' },
  benefits: { en: 'Benefits', te: 'ప్రయోజనాలు', hi: 'लाभ' }, documents: { en: 'Documents', te: 'కావలసిన పత్రాలు', hi: 'ज़रूरी दस्तावेज़' }, apply: { en: 'How to apply', te: 'ఎలా దరఖాస్తు చేయాలి', hi: 'आवेदन कैसे करें' },
  source: { en: 'Source', te: 'మూలం', hi: 'स्रोत' }, notConfirmed: { en: 'Not yet confirmed', te: 'ఇంకా నిర్ధారించలేదు', hi: 'अभी पुष्टि नहीं' },
  eligibility: { en: 'Eligibility depends on your answers. I can ask you a few questions one at a time.', te: 'అర్హత మీ సమాధానాలపై ఆధారపడుతుంది. కొన్ని ప్రశ్నలు ఒక్కొక్కటిగా అడగగలను.', hi: 'पात्रता आपके जवाबों पर निर्भर है। मैं एक-एक करके कुछ सवाल पूछ सकती हूँ।' },
  enDetail: { en: '', te: '(వివరాలు అధికారిక పేజీ భాషలో — ఆంగ్లంలో)', hi: '(विवरण आधिकारिक पेज की भाषा — अंग्रेज़ी — में)' },
};

function toCard(r: SchemeRecord, now: number): SchemeCard {
  const src = approvedSourceFor(r.link);
  return {
    id: r.id, name: r.name.en, state: r.state, level: r.level, verification: r.verification, freshness: schemeFreshness(r, now), verifiedOn: r.verifiedOn,
    sourceUrl: r.link, sourceOwner: src?.owner ?? null, sourceTier: src?.tier ?? 'unlisted',
    benefits: r.benefits, documents: r.documents, apply: r.apply, stillUnconfirmed: r.unverified,
  };
}

export interface SchemeAskOptions { lang?: Lang; state?: 'AP' | 'TS' | 'other'; now?: number }
export function answerScheme(query: string, opts: SchemeAskOptions = {}): SchemeAnswer {
  const lang = opts.lang ?? 'en';
  const now = opts.now ?? Date.now();
  const aspect = aspectOf(query);
  const base = { aspect, alternatives: [] as string[], detailLang: lang };
  const matches = matchSchemes(query);
  if (!matches.length) {
    const unknown = unknownSchemeName(query);
    if (unknown) return { ...base, status: 'abstained', text: T.unknown[lang](unknown), card: null, confidence: 0, reasons: [`no record matches "${unknown}"`] };
    if (SCHEME_WORD.test(query)) return { ...base, status: 'abstained', text: T.noScheme[lang], card: null, confidence: 0, reasons: ['scheme question without a recognisable scheme'] };
    return { ...base, status: 'not_a_scheme_question', text: '', card: null, confidence: 0, reasons: [] };
  }
  // prefer her state's scheme when two match equally
  const top = matches.filter((m) => m.score === matches[0].score).sort((a, b) => (b.record.state === opts.state ? 1 : 0) - (a.record.state === opts.state ? 1 : 0))[0];
  const r = top.record;
  const card = toCard(r, now);
  const reasons = [`matched "${top.via}"`, `source tier ${card.sourceTier}`, `verification ${r.verification}`, `freshness ${card.freshness}`];
  const alternatives = matches.filter((m) => m.record.id !== r.id).map((m) => m.record.id);
  const fresh = card.freshness;
  const confidence = Math.round(top.score * sourceReliability(r.link) * (fresh === 'current' ? 1 : fresh === 'confirm' ? 0.7 : 0.3) * (r.verification === 'verified' ? 1 : r.verification === 'partial' ? 0.8 : 0.3) * 100) / 100;
  if (r.state !== 'IN' && opts.state && opts.state !== r.state) reasons.push(`scheme is for ${r.state}, she lives in ${opts.state}`);

  // unverified / never checked: never stated as fact
  if (r.verification === 'unverified' || fresh === 'never_checked') {
    return { ...base, status: 'unverified', text: `${r.name[lang] || r.name.en}: ${T.unverified[lang]}${r.note ? `\n(${r.note})` : ''}`, card, alternatives, confidence, reasons };
  }
  const lines: string[] = [T.lead[lang](DATE_FMT[lang](r.verifiedOn!)), `${r.name[lang] || r.name.en} — ${r.short[lang] || r.short.en}.`];
  const withheldAmounts = fresh === 'outdated';
  const list = (head: string, items: string[]) => { if (items.length) lines.push(`${head}${lang !== 'en' ? ` ${T.enDetail[lang]}` : ''}:`, ...items.map((i) => `• ${i}`)); };
  if (withheldAmounts) lines.push(T.outdated[lang]);
  else if (aspect === 'documents') list(T.documents[lang], r.documents);
  else if (aspect === 'apply') list(T.apply[lang], r.apply);
  else if (aspect === 'eligibility') { list(T.benefits[lang], r.benefits.filter((b) => /qualif|eligib|for |only|age|income|card|bpl|sc|st/i.test(b)).slice(0, 4)); lines.push(T.eligibility[lang]); }
  else list(T.benefits[lang], r.benefits);
  const missing = aspect === 'documents' && r.unverified.some((u) => /document/i.test(u));
  if (r.unverified.length && (missing || aspect === 'overview' || aspect === 'benefits')) lines.push(`${T.notConfirmed[lang]}: ${r.unverified.join('; ')}`);
  if (fresh === 'confirm') lines.push(T.confirm[lang]);
  lines.push(`${T.source[lang]}: ${r.link}`);
  const text = lines.join('\n');
  // self-check: every number and link in the answer must come from the record (header date is the record's own)
  const g = checkGrounding(text.replace(T.lead[lang](DATE_FMT[lang](r.verifiedOn!)), ''), [[r.short.en, r.short[lang], ...r.benefits, ...r.documents, ...r.apply, r.link, ...r.sources, ...r.unverified].join('\n')]);
  if (!g.ok) return { ...base, status: 'abstained', text: T.noScheme[lang], card, alternatives, confidence: 0, reasons: [...reasons, `unsupported: ${g.unsupported.map((u) => u.raw).join(', ')}`] };
  const status: SchemeAnswerStatus = r.verification === 'partial' || fresh !== 'current' || card.sourceTier !== 'official' ? 'answered_with_caution' : 'answered';
  return { ...base, status, text, card, alternatives, confidence, reasons, detailLang: 'en' };
}

/* ───────── conflicting claims (from a document, SMS or another site) ───────── */
export interface SchemeConflict { schemeId: string; claim: string; verifiedAmounts: string[]; kind: 'amount_not_in_record' }
/** Compare money amounts in `text` with the verified record of each scheme it mentions. */
export function findSchemeConflicts(text: string): SchemeConflict[] {
  const out: SchemeConflict[] = [];
  for (const { record: r } of matchSchemes(text)) {
    if (r.verification === 'unverified') continue;
    const recordText = [r.short.en, ...r.benefits].join('\n');
    const known = extractClaims(recordText).filter((c) => c.kind === 'money');
    for (const c of extractClaims(text).filter((x) => x.kind === 'money')) {
      if (!known.some((k) => k.key === c.key)) out.push({ schemeId: r.id, claim: c.raw, verifiedAmounts: known.map((k) => k.raw), kind: 'amount_not_in_record' });
    }
  }
  return out;
}

export const SCHEMES_LAST_REVIEWED = LAST_REVIEWED;
