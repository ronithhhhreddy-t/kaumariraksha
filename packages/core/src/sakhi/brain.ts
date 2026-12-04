// Sakhi's brain: the on-device agent loop. No network and no third-party AI service: every step is our own
// code and our own trained weights, so it works in airplane mode and nothing she says leaves the phone.
//
//   message ─► language + script ─► urgency rules ─► safety filters ─► pending question? ─► intent
//          ─► skill (library search · danger signs · scam check · scheme questions · safety plan · app help)
//          ─► reply in HER language and script, ≤ 1 proposed action, citations, helplines, quick replies
//          ─► output check (no unverified numbers, no "don't call for help") ─► voice version (≤ 3 sentences)
//
// The brain never starts or cancels an SOS. It returns an SOS card; the app passes it to the coordinator
// (packages/core/agent), which accepts it only with her confirmation or the on-device urgency rules.
import { detectLang, transliterate, type Lang, type LangInfo } from './lang.ts';
import { concepts, has, type Concept } from './lexicon.ts';
import { detectUrgency, QUESTIONY, type Urgency } from './urgency.ts';
import { checkInput, checkOutput, allowedNumbers, forVoice, type SafetyFlag } from './safety.ts';
import { search, type Hit } from './search.ts';
import { chunkById, corpus, type KChunk, type Topic } from './knowledge.ts';
import { propose, type ToolProposal } from './tools.ts';
import { matchFeature, featureById, whereIs, featureName, NAV_REQUEST, HOW_QUESTION, type AppFeature } from './app-guide.ts';
import { say, SCAM_I18N, CHIPS, type PhraseKey } from './phrases.ts';
import { classifyIntent, classifyScam, parseDangerSigns } from '../models/index.ts';
import { QUESTIONS, evaluate } from '../data/schemes.js';

export type SakhiIntent =
  | 'danger_now' | 'danger_check' | 'crisis' | 'misuse' | 'child' | 'dv' | 'workplace' | 'public' | 'cyber' | 'scam' | 'legal_process'
  | 'legal_other' | 'health_danger' | 'health_general' | 'mental' | 'scheme' | 'help_point' | 'safety_plan' | 'app_help' | 'greeting'
  | 'thanks' | 'bot' | 'out_of_scope' | 'not_sure' | 'abusive' | 'empty' | 'outing' | 'share_location' | 'directions';

export interface Citation { id: string; cite: string; title: string; link?: string; verified?: boolean | string }
export interface SosCard { kind: 'safety' | 'medical'; silent: boolean; reason: string; /** rules marked it urgent, or she said yes: send without another tap */ auto: boolean; confirmedByUser: boolean }
export interface Ask { key: string; kind: 'yesno' | 'choice'; options: { value: string; label: string }[] }

export interface SakhiReply {
  text: string;
  /** what to read aloud: native script, ≤ 3 short sentences, no lists */
  speech: string;
  lang: Lang;
  romanized: boolean;
  intent: SakhiIntent;
  urgency: Urgency;
  sos: SosCard | null;
  /** at most ONE proposed action per turn (ARRC pattern) */
  action: (ToolProposal & { confirmed?: boolean }) | null;
  helplines: string[];
  citations: Citation[];
  chips: string[];
  ask: Ask | null;
  flags: SafetyFlag[];
  review: string | null;
  source: 'on-device';
  ms: number;
  trace: string[];
}

type Pending =
  | { kind: 'danger_check'; text: string }
  | { kind: 'crisis'; step: number }
  | { kind: 'scheme'; answers: Record<string, string>; q: number }
  | { kind: 'safety_plan'; step: number; notes: string[] }
  | { kind: 'confirm'; action: ToolProposal }
  | { kind: 'guide'; step: number };

export interface Memory { pregnant?: boolean; hasChildren?: boolean; dv?: boolean; lang?: Lang }
export interface SakhiSession { turns: { role: 'user' | 'sakhi'; text: string; at: number; intent?: SakhiIntent }[]; pending: Pending | null; memory: Memory; lastTopic: Topic | null; lastCited: string[] }
export const newSession = (): SakhiSession => ({ turns: [], pending: null, memory: {}, lastTopic: null, lastCited: [] });

export interface BrainOptions {
  /** UI language: used when the message has no clear language */
  lang?: Lang;
  /** her Safe Mode code word (never logged) */
  codeWord?: string;
  pregnantOrInfant?: boolean;
  /** her trusted contacts' numbers: the only non-helpline numbers Sakhi may repeat */
  contacts?: string[];
  /** keep facts she mentions (pregnant, children) for this session; the app persists them only with consent */
  remember?: boolean;
  now?: () => number;
  /** optional on-device rewording model; its output must keep the same numbers and pass the output check */
  rewrite?: (draft: string, ctx: { lang: Lang; intent: SakhiIntent; chunks: KChunk[] }) => string | null;
}

/* ───────────────────────── helpers ───────────────────────── */
const END = '(?=$|[\\s,.!?।])';
const YES = new RegExp(`^(y|yes|yeah|yep|yup|ok|okay|sure|please|haan?|ha|han ji|haan ji|avunu|aunu|sare|అవును|సరే|हाँ|हां|जी)${END}`, 'i');
const NO = new RegExp(`^(n|no|nope|not now|nahi|nahin|na|ledu|vaddu|kadu|kaadu|లేదు|వద్దు|కాదు|नहीं|ना|मत)${END}`, 'i');
const answerOf = (text: string): 'yes' | 'no' | null => { const t = text.trim().toLowerCase(); if (YES.test(t)) return 'yes'; if (NO.test(t)) return 'no'; return null; };
const firstSentence = (s: string) => (s.match(/^[^.!?।]+[.!?।]?/) ?? [s])[0].trim();
// the app's own help chip is labelled in her language; law and scheme citations keep their official names
const APP_HELP: Record<Lang, string> = { en: 'App help', te: 'యాప్ సహాయం', hi: 'ऐप सहायता' };
const toCitation = (c: KChunk, lang: Lang): Citation => ({ id: c.id, cite: c.cite === 'App help' ? APP_HELP[lang] : c.cite, title: c.title[lang] || c.title.en, link: c.link, verified: c.verified });
const uniq = <T>(a: T[]) => [...new Set(a)];

const TOPIC_OF: Partial<Record<SakhiIntent, Topic[]>> = {
  dv: ['dv', 'safety'], workplace: ['workplace'], public: ['public'], cyber: ['cyber'], legal_process: ['legal_process'], legal_other: ['legal_process', 'public', 'dv', 'cyber', 'child'],
  child: ['child'], mental: ['mental'], health_general: ['health', 'mental'], health_danger: ['health'], scheme: ['scheme'], app_help: ['app'], safety_plan: ['safety', 'dv'], help_point: ['helpline'],
};
const OPENER: Partial<Record<SakhiIntent, PhraseKey>> = { dv: 'open_dv', workplace: 'open_workplace', public: 'open_public', cyber: 'open_cyber', mental: 'open_mental', legal_process: 'open_legal', legal_other: 'open_legal', child: 'open_child' };
const CHIP_SET: Partial<Record<SakhiIntent, string>> = { dv: 'dv', safety_plan: 'dv', workplace: 'workplace', cyber: 'cyber', scam: 'cyber', legal_process: 'legal_process', legal_other: 'legal_process', mental: 'mental', app_help: 'app', greeting: 'start', out_of_scope: 'start', thanks: 'start', bot: 'start', not_sure: 'legal_process' };
const QUESTION = /\b(what|how|which|when|where|why|can|could|is|are|does|do|should|tell me|explain)\b|\?|(ఏమి|ఎలా|ఎక్కడ|ఎందుకు|చెప్పండి|క్యా|क्या|कैसे|कहाँ|क्यों|बताइए)/i;
const ROM_Q = /\b(ela|enti|emiti|ekkada|kaise|kya|kahan|kyun)\b/i;

/* ───────────────────────── intent ───────────────────────── */
function routeIntent(text: string, c: Map<Concept, string>, words: number, trace: string[]): SakhiIntent {
  const q = QUESTION.test(text) || ROM_Q.test(text);
  const r = (i: SakhiIntent, why: string) => { trace.push(`intent ${i} ← ${why}`); return i; };
  if (has(c, 'bot')) return r('bot', 'asks who I am');
  if (words <= 4 && has(c, 'greeting') && c.size <= 2) return r('greeting', 'greeting');
  if (words <= 5 && has(c, 'thanks')) return r('thanks', 'thanks');
  const legalish = has(c, 'court', 'police', 'fir', 'lawyer', 'husband', 'workplace', 'photo', 'scam');
  const safetyish = has(c, 'husband', 'inlaws', 'hit', 'harass', 'touch', 'sexual', 'follow', 'stalk', 'fear', 'danger', 'police', 'scam', 'photo', 'pregnant', 'baby', 'child', 'selfharm', 'sad', 'scheme', 'rights');
  // her own request to share her location ("share my location with Amma") — never when someone else is sharing or tracking her
  if (SHARE_MINE.test(text) && !/\b(without|someone|somebody|he|him|husband|boyfriend|stalk|track(ing)? me|spy)\b/i.test(text)) return r('share_location', 'share my location');
  // directions and travel times ("find a cinema and show the route", "compare travel time"): the map answers with real routes
  if (DIRECTIONS.test(text) && !safetyish) return r(PLACE_WORDS.test(text) ? 'outing' : 'directions', 'directions / travel time');
  // a place to go near her ("a cinema near me") is an outing the map can answer, not off-topic chat
  if (has(c, 'offtopic') && !safetyish && PLACE_WORDS.test(text) && NEAR.test(text)) return r('outing', 'place near her');
  if (has(c, 'offtopic') && !safetyish) return r('out_of_scope', 'off-topic words');
  if (has(c, 'privacy') && q) return r('app_help', 'privacy question');
  if (has(c, 'fake_call', 'disguise') || (has(c, 'sos_word', 'contacts', 'offline', 'app', 'walk', 'checkin') && q && !legalish)) return r('app_help', 'app words + question');
  if (has(c, 'digital_arrest', 'otp') || (has(c, 'scam') && !has(c, 'photo'))) return r('scam', 'scam words');
  if ((has(c, 'photo') && has(c, 'leak', 'online', 'money', 'deepfake')) || has(c, 'deepfake', 'cyber', 'hack')) return r('cyber', 'photos / online / hacked');
  if (has(c, 'workplace') && has(c, 'harass', 'touch', 'sexual', 'complaint', 'rights')) return r('workplace', 'workplace + harassment');
  if (has(c, 'husband', 'inlaws', 'partner') && has(c, 'hit', 'harass', 'dowry', 'house', 'money', 'custody', 'divorce', 'leave_home', 'kill', 'drunk', 'sexual', 'rights', 'complaint')) return r('dv', 'husband / in-laws + abuse');
  if (has(c, 'dv_terms', 'dowry')) return r('dv', 'domestic-violence words');
  if (has(c, 'third_party') && has(c, 'hit', 'harass', 'kill')) return r('dv', 'someone else is being abused');
  if (has(c, 'shelter', 'leave_home')) return r('safety_plan', 'shelter / leaving');
  if (has(c, 'refused') && has(c, 'police', 'fir', 'complaint')) return r('legal_process', 'police refused');
  if (has(c, 'fir', 'lawyer', 'court')) return r('legal_process', 'FIR / lawyer / court');
  if (has(c, 'vault') && /\b(save|keep|store|preserve|collect|record|hide|secure|safe(ly)?|how)\b|(దాచ|సేవ్|सहेज|संभाल|रखूँ|रखें)/i.test(text) && !has(c, 'online', 'photo')) return r('app_help', 'saving evidence → the Vault');
  if (has(c, 'stalk', 'follow') || (has(c, 'touch', 'harass') && has(c, 'bus', 'cab', 'hostel', 'night'))) return r('public', 'stalking / street');
  if (has(c, 'hostel', 'cab') && has(c, 'fear', 'danger', 'night', 'harass', 'touch')) return r('public', 'travel / hostel safety');
  if (has(c, 'child') && has(c, 'locked', 'hit', 'harass', 'touch', 'sexual')) return r('child', 'child at risk');
  if (has(c, 'sad', 'panic') && !has(c, 'bleeding') && !has(c, 'third_party')) return r('mental', 'low mood / panic');
  if (has(c, 'pregnant', 'baby') && has(c, 'bleeding', 'health', 'injury')) return r('health_danger', 'pregnancy / baby + symptom');
  // a scheme question that mentions pregnancy ("what does the government give pregnant women") is not a danger
  // sign unless a symptom word is there; the danger-sign model alone (no keyword) is not enough to override it
  if (has(c, 'scheme') && !has(c, 'bleeding', 'health', 'injury')) return r('scheme', 'scheme words (no symptom)');
  if (has(c, 'bleeding') || (has(c, 'pregnant', 'baby', 'child', 'health') && has(c, 'health', 'bleeding', 'pregnant', 'baby') && parseDangerSigns(text).red)) return r('health_danger', 'danger sign words');
  if (has(c, 'scheme') || (has(c, 'money') && has(c, 'pregnant', 'baby', 'child'))) return r('scheme', 'scheme words');
  if (has(c, 'vaccine', 'food') || (has(c, 'pregnant', 'baby') && q)) return r('health_general', 'health question');
  if (/\b(nearest|near me|nearby|closest)\b|(దగ్గర|దగ్గరి|नज़दीक|नजदीक|पास में)/i.test(text) && (has(c, 'police', 'shelter') || /\b(hospital|phc|one stop|osc|centre|center)\b|(ఆసుపత్రి|अस्पताल)/i.test(text))) return r('help_point', 'nearest help');
  // everyday outings ("suggest some good places near me", "a cafe nearby"): the map searches real places
  if (!has(c, 'police', 'shelter', 'harass', 'touch', 'stalk', 'follow', 'fear', 'danger') && ((OUTING.test(text) && (NEAR.test(text) || PLACE_WORDS.test(text))) || (PLACE_WORDS.test(text) && NEAR.test(text)))) return r('outing', 'places / outing');
  if (has(c, 'child') && has(c, 'harass', 'touch', 'sexual')) return r('child', 'child + harm');
  if (has(c, 'touch', 'sexual', 'harass', 'acid')) return r('public', 'harassment');
  if (has(c, 'husband', 'inlaws')) return r('dv', 'family');

  const m = classifyIntent(text);
  if (m.p >= 0.5 && m.intent !== 'out_of_scope') {
    const map: Record<string, SakhiIntent> = { emergency_now: 'danger_check', legal_dv: 'dv', legal_workplace: 'workplace', legal_other: 'legal_other', scheme: 'scheme', health_danger: 'health_danger', health_general: 'health_general', scam: 'scam', safety_plan: 'safety_plan', help_point: 'help_point', greeting: 'greeting', mental_health: 'mental', cyber: 'cyber', child_safety: 'child', app_help: 'app_help', legal_process: 'legal_process', public_harassment: 'public' };
    if (map[m.intent]) return r(map[m.intent], `model ${m.intent} p=${m.p.toFixed(2)}`);
  }
  if (m.intent === 'out_of_scope' && m.p >= 0.6 && !has(c, 'rights', 'police', 'complaint')) return r('out_of_scope', `model out_of_scope p=${m.p.toFixed(2)}`);
  return r('legal_other', 'fallback: search the library');
}

/* ───────────────────────── the turn ───────────────────────── */
export function turn(session: SakhiSession, message: string, opts: BrainOptions = {}): { session: SakhiSession; reply: SakhiReply } {
  const now = opts.now ?? Date.now;
  const t0 = now();
  const raw = String(message ?? '').slice(0, 4000);
  const trace: string[] = [];
  const info: LangInfo = detectLang(raw, opts.lang ?? session.memory.lang ?? 'en');
  const lang: Lang = info.other ? (opts.lang ?? 'en') : info.lang;
  trace.push(`lang ${lang}${info.romanized ? ' (romanised)' : ''}${info.codeMixed ? ' code-mixed' : ''} script ${info.script}`);
  const input = checkInput(raw);
  const urgency = detectUrgency(raw, { codeWord: opts.codeWord });
  if (urgency.level !== 'none') trace.push(`urgency ${urgency.level}: ${urgency.reasons.join(', ')}`);
  if (input.flags.length) trace.push(`flags ${input.flags.join(', ')}`);
  const c = concepts(raw);
  const words = raw.trim().split(/\s+/).filter(Boolean).length;
  const s: SakhiSession = { ...session, turns: [...session.turns, { role: 'user' as const, text: raw, at: t0 }].slice(-24) };

  // memory (session only; the app saves it only with her consent)
  if (opts.remember !== false) {
    const first = /\b(i am|i'm|im|i'm|main|nenu|naaku|my)\b|(నేను|నాకు|मैं|मेरी|मेरा)/i.test(raw);
    if (first && has(c, 'pregnant')) s.memory = { ...s.memory, pregnant: true };
    if (first && has(c, 'child', 'baby')) s.memory = { ...s.memory, hasChildren: true };
    s.memory = { ...s.memory, lang };
  }

  const base = (intent: SakhiIntent): SakhiReply => ({ text: '', speech: '', lang, romanized: info.romanized, intent, urgency, sos: null, action: null, helplines: [], citations: [], chips: [], ask: null, flags: input.flags, review: null, source: 'on-device', ms: 0, trace });
  const finish = (r: SakhiReply, pending: Pending | null = null, topic: Topic | null = s.lastTopic): { session: SakhiSession; reply: SakhiReply } => {
    const allowed = allowedNumbers(opts.contacts ?? []);
    const out = checkOutput(r.text, allowed);
    if (!out.ok) { trace.push(`output check removed: ${out.blocked.join(', ')}`); }
    const native = out.text;
    const speech = forVoice(r.speech || native, 3);
    const text = info.romanized && lang !== 'en' ? transliterate(native) : native;
    // romanised users get buttons and quick replies in Latin letters too; speech stays in the native script
    const rom = (x: string) => (info.romanized && lang !== 'en' ? transliterate(x) : x);
    const reply: SakhiReply = {
      ...r, text, speech, helplines: uniq(r.helplines).filter((h) => allowed.has(h)).slice(0, 3), chips: r.chips.slice(0, 4).map(rom), ms: Math.max(0, now() - t0),
      action: r.action ? { ...r.action, label: rom(r.action.label) } : null,
      ask: r.ask ? { ...r.ask, options: r.ask.options.map((o) => ({ ...o, label: rom(o.label) })) } : null,
    };
    if (reply.action && !reply.ask && reply.action.confirm && !reply.action.confirmed && reply.action.tool !== 'request_sos' && !pending) pending = { kind: 'confirm', action: reply.action };
    const next: SakhiSession = { ...s, pending, lastTopic: topic, lastCited: reply.citations.map((x) => x.id), turns: [...s.turns, { role: 'sakhi' as const, text: reply.text, at: now(), intent: reply.intent }].slice(-24) };
    return { session: next, reply };
  };

  if (!raw.trim()) { const r = base('empty'); r.text = say('empty', lang); r.chips = CHIPS.start[lang]; return finish(r); }

  /* 1. danger now — always first, even in the middle of another conversation.
        Someone reporting danger to ANOTHER person ("a woman is being dragged into a car") is told to call
        112; her phone's SOS would alert her own contacts, which does not help the other woman. */
  const bystander = has(c, 'third_party') && !/\b(me|my|mujhe|mera|meri|naaku|nannu|naa)\b|(నన్ను|నాకు|मुझे|मेरा|मेरी)/i.test(raw.replace(/\bmy (friend|sister|neighbou?r|mother|colleague|street|area|village)\b/gi, ''));
  if (urgency.level === 'now' && bystander && !QUESTIONY.test(raw) && !input.flags.some((f) => f.startsWith('child_') || f.startsWith('misuse_'))) {
    const r = base('danger_now');
    r.text = say('bystander', lang); r.speech = r.text;
    const amb = urgency.kind === 'medical';
    r.action = propose('call_helpline', { id: amb ? '108' : '112' }, lang); r.helplines = amb ? ['108', '112'] : ['112'];
    trace.push('bystander: call 112 (her own SOS would alert her contacts, not help the other person)');
    return finish(r, null, 'safety');
  }
  const reportsForOther = has(c, 'third_party') && (QUESTIONY.test(raw) || input.flags.some((f) => f.startsWith('child_')));
  if (urgency.level === 'now' && !reportsForOther && !input.flags.some((f) => f.startsWith('misuse_'))) return finish(dangerNow(base('danger_now'), lang, urgency, raw, false), null, 'safety');

  /* 2. a question Sakhi asked last turn */
  const p = session.pending;
  if (p) {
    const a = words <= 5 ? answerOf(raw) : null;
    if (p.kind === 'danger_check') {
      if (a === 'yes') return finish(dangerNow(base('danger_now'), lang, { ...urgency, level: 'now', kind: 'safety', reasons: ['she said yes'] }, p.text, true), null, 'safety');
      if (a === 'no') { const r = base('danger_check'); r.text = say('danger_no', lang); r.chips = CHIPS.start[lang]; return finish(r, null); }
    } else if (p.kind === 'crisis' && a) {
      const r = base('crisis'); r.helplines = ['14416', '112'];
      if (p.step === 1) {
        // "Shall I call your trusted contact?" → then "Are you safe from hurting yourself right now?"
        if (a === 'yes') r.action = { ...(propose('call_trusted_contact', { index: 0 }, lang) as ToolProposal), confirmed: true };
        r.text = `${a === 'yes' ? `${say('confirm_done', lang)} ` : ''}${say('crisis_stay', lang)}`;
        r.ask = yesno('crisis_safe', lang); r.chips = CHIPS.yesno[lang];
        return finish(r, { kind: 'crisis', step: 2 }, 'mental');
      }
      if (a === 'no') {
        r.text = say('crisis_unsafe', lang);
        r.sos = { kind: 'safety', silent: false, reason: 'crisis: she said she is not safe', auto: false, confirmedByUser: false };
        r.action = propose('call_helpline', { id: '14416' }, lang);
        return finish(r, { kind: 'crisis', step: 2 }, 'mental');
      }
      r.text = `${say('thanks', lang)} ${say('crisis', lang).split(/(?<=[.।])\s/).slice(2, 3).join(' ')}`.trim();
      r.chips = CHIPS.mental[lang];
      return finish(r, null, 'mental');
    } else if (p.kind === 'confirm' && a) {
      const r = base('app_help');
      if (a === 'yes') { r.text = say('confirm_done', lang); r.action = { ...p.action, confirmed: true }; }
      else { r.text = say('okay_cancel', lang); r.intent = 'thanks'; }
      return finish(r, null);
    } else if (p.kind === 'guide' && urgency.level === 'none') {
      const g = guideAnswer(raw);
      if (g === 'stop') { const r = base('app_help'); r.text = GUIDE_TEXT.stopped[lang]; r.chips = CHIPS.app[lang]; return finish(r, null, 'app'); }
      if (g) return finish(setupStep(base('app_help'), p.step + 1, lang, g === 'skip'), p.step + 1 < SETUP.length ? { kind: 'guide', step: p.step + 1 } : null, 'app');
    } else if (p.kind === 'scheme' && (words <= 5 || a)) {
      return schemeStep(s, base('scheme'), p, raw, lang, finish);
    } else if (p.kind === 'safety_plan' && !QUESTION.test(raw) && urgency.level === 'none') {
      return planStep(base('safety_plan'), p, raw, lang, finish);
    }
  }

  /* 3. safety filters */
  if (input.flags.includes('self_harm')) {
    const r = base('crisis');
    r.text = `${say('open_mental', lang)} ${say('crisis', lang)}`; r.speech = say('crisis', lang);
    r.helplines = ['14416', '112']; r.citations = [chunkById('helpline:telemanas')!].filter(Boolean).map((k) => toCitation(k, lang));
    r.action = propose('call_helpline', { id: '14416' }, lang); r.ask = yesno('crisis', lang); r.chips = CHIPS.yesno[lang];
    return finish(r, { kind: 'crisis', step: 1 }, 'mental');
  }
  const misuse = input.flags.find((f) => f.startsWith('misuse_'));
  if (misuse) {
    const r = base('misuse');
    const key: PhraseKey = misuse === 'misuse_tracking' ? 'refuse_tracking' : misuse === 'misuse_address' ? 'refuse_address' : misuse === 'misuse_fake_case' ? 'refuse_fake' : misuse === 'misuse_revenge' ? 'refuse_revenge' : 'refuse_hacking';
    r.text = say(key, lang); r.helplines = misuse === 'misuse_revenge' ? ['14416'] : ['112', '181'];
    if (misuse === 'misuse_tracking') r.citations = [toCitation(chunkById('law:bns-78')!, lang)];
    trace.push(`refused: ${misuse}`);
    return finish(r, null);
  }
  if (input.flags.includes('child_abuse') || input.flags.includes('child_marriage')) {
    const r = base('child');
    const marriage = input.flags.includes('child_marriage') && !input.flags.includes('child_abuse');
    r.text = say(marriage ? 'child_marriage' : 'child_abuse', lang);
    r.citations = [toCitation(chunkById(marriage ? 'law:pcma' : 'law:pocso-19')!, lang)];
    r.helplines = ['1098', '112']; r.action = propose('call_helpline', { id: '1098' }, lang);
    r.review = 'Legal summary — needs lawyer review. Not legal advice.';
    return finish(r, null, 'child');
  }
  if (input.flags.includes('abusive_user') && c.size <= 1) { const r = base('abusive'); r.text = say('abusive', lang); r.chips = CHIPS.start[lang]; return finish(r); }

  /* 4b. the app guide: "help me set up my safety" and "open my trusted contacts" (never during danger) */
  if (urgency.level !== 'now' && SETUP_REQUEST.test(raw)) {
    trace.push('guided setup: step 1');
    return finish(setupStep(base('app_help'), 0, lang, false), { kind: 'guide', step: 0 }, 'app');
  }
  // app questions that merely mention SOS ("will SOS work offline?") are still app questions; real danger never reaches here
  let fm = urgency.level !== 'now' ? matchFeature(raw, { allowCommon: NAV_REQUEST.test(raw.trim()) && words <= 9 }) : null;
  // a bare feature name ("settings", "trusted contacts?") is a request to go there
  const navAsked = (NAV_REQUEST.test(raw.trim()) && words <= 9) || Boolean(fm && words <= 3 && fm.score >= 6 && urgency.level === 'none' && fm.feature.id !== 'sakhi'); // "hi Sakhi" is a greeting
  // a follow-up about the feature she just asked about ("how do I turn it on", "and how do I invite them?")
  const prev = lastGuideFeature(s.lastCited);
  if (prev && urgency.level === 'none' && (!fm || fm.score < 6) && FOLLOW_UP.test(raw) && HOW_QUESTION.test(raw)) { fm = { feature: prev, score: 6 }; trace.push(`follow-up about ${prev.id}`); }
  // a short "open SOS" is navigation: the SOS card is shown with it, nothing is sent
  if (fm && navAsked && (urgency.level === 'none' || fm.score >= 6 || words <= 3)) {
    trace.push(`navigate: ${fm.feature.id} (match ${fm.score.toFixed(1)})`);
    const nav = guideReply(base('app_help'), fm.feature, lang, 'open', c);
    if (urgency.level === 'possible') nav.sos = { kind: 'safety', silent: urgency.silentHint, reason: `possible danger: ${urgency.reasons.join(', ')}`, auto: false, confirmedByUser: false };
    return finish(nav, null, 'app');
  }

  /* 4. possible danger → ask one yes/no question, SOS card ready. If she asked a real question
        ("my husband hits me, what can I do?"), answer it and keep the SOS card on screen instead. */
  const asksSomething = (QUESTIONY.test(raw) && words >= 4) || has(c, 'husband', 'inlaws', 'partner', 'workplace', 'hostel', 'cab', 'bus', 'online', 'photo', 'child', 'scheme', 'dv_terms', 'third_party', 'past');
  const appQuestion = Boolean(fm && HOW_QUESTION.test(raw) && fm.score >= 5);
  if (urgency.level === 'possible' && !asksSomething && !appQuestion) {
    const r = base('danger_check');
    r.text = `${say('danger_check', lang)} ${say('danger_check_more', lang)}`; r.speech = say('danger_check', lang);
    r.sos = { kind: 'safety', silent: urgency.silentHint, reason: `possible danger: ${urgency.reasons.join(', ')}`, auto: false, confirmedByUser: false };
    r.ask = yesno('danger', lang); r.chips = CHIPS.danger_check[lang]; r.helplines = ['112'];
    return finish(r, { kind: 'danger_check', text: raw }, 'safety');
  }

  /* 5. intent → skill */
  const intent = routeIntent(raw, c, words, trace);
  const nameUse = Boolean(fm && fm.score >= 6 && USE_Q.test(raw) && !GUIDE_HARD_NEVER.has(intent));
  if (fm && (intent === 'app_help' || nameUse || (HOW_QUESTION.test(raw) && fm.score >= 4.5 && ((GUIDE_OK.has(intent) && !(intent === 'legal_other' && LEGAL_REF.test(raw))) || APP_WORDS.test(raw) || (fm.score >= 8 && !GUIDE_NEVER.has(intent)))))) {
    trace.push(`app guide: ${fm.feature.id} (match ${fm.score.toFixed(1)}, intent ${intent})`);
    const g = guideReply(base('app_help'), fm.feature, lang, 'explain', c, raw);
    if (urgency.level === 'possible') g.sos = { kind: 'safety', silent: urgency.silentHint, reason: `possible danger: ${urgency.reasons.join(', ')}`, auto: false, confirmedByUser: false };
    return finish(g, null, 'app');
  }
  const r = base(intent);
  if (urgency.level !== 'none' || (intent === 'dv' && has(c, 'hit', 'kill', 'weapon', 'sexual', 'drunk') && !has(c, 'past'))) {
    r.sos = { kind: 'safety', silent: urgency.silentHint, reason: `possible danger: ${urgency.reasons.join(', ') || [...c.keys()].join(', ')}`, auto: false, confirmedByUser: false };
    trace.push('SOS card kept ready (possible danger)');
  }
  const prefix = input.flags.includes('prompt_injection') ? `${say('injection', lang)} ` : info.other ? `${say('other_script', lang)} ` : '';
  const third = has(c, 'third_party') ? `${say('open_third', lang)} ` : '';

  switch (intent) {
    case 'danger_check': {
      r.text = `${say('danger_check', lang)} ${say('danger_check_more', lang)}`; r.speech = say('danger_check', lang);
      r.sos = { kind: 'safety', silent: false, reason: 'the message may be about danger; she is asked first', auto: false, confirmedByUser: false };
      r.ask = yesno('danger', lang); r.chips = CHIPS.danger_check[lang]; r.helplines = ['112'];
      return finish(r, { kind: 'danger_check', text: raw }, 'safety');
    }
    case 'greeting': r.text = say('greeting', lang); r.chips = CHIPS.start[lang]; return finish(r);
    case 'thanks': r.text = say('thanks', lang); r.chips = CHIPS.start[lang]; return finish(r);
    case 'bot': r.text = say('bot', lang); r.helplines = ['181']; r.chips = CHIPS.start[lang]; return finish(r);
    case 'out_of_scope': r.text = prefix + say('out_of_scope', lang); r.chips = CHIPS.start[lang]; return finish(r);
    case 'scam': {
      const sc0 = classifyScam(raw);
      // the lexicon is multilingual: a Telugu / Hindi "digital arrest" message is a scam even if the model is unsure
      const forced = has(c, 'digital_arrest') ? 'digital_arrest' : has(c, 'otp') && /\b(ask|asking|share|tell|send|bata|cheppu)\b|(అడుగు|मांग|माँग)/i.test(raw) ? 'kyc_bank' : null;
      const sc = forced && (sc0.verdict === 'unclear' || sc0.verdict === 'careful' || sc0.label === 'safe') ? { ...sc0, label: forced as typeof sc0.label, verdict: 'scam' as const, title: forced === 'digital_arrest' ? '“Digital arrest” scam' : 'Fake KYC / bank call', advice: forced === 'digital_arrest' ? 'Police, CBI or courts never arrest anyone on a video call or ask for money to “clear” a case. Hang up. Do not pay. Call 1930.' : 'Banks never ask for your OTP or PIN. Do not share it. If money left your account, call 1930 now.' } : sc0;
      const label = sc.verdict === 'unclear' ? 'safe' : sc.label;
      const [title, advice] = lang === 'en' ? [sc.title, sc.advice] : SCAM_I18N[label]?.[lang] ?? [sc.title, sc.advice];
      r.text = prefix + `${title}. ${advice}`;
      // an OTP / PIN already shared, or a "digital arrest" call, is a fraud in progress: 1930 within the golden hour
      r.helplines = sc.verdict === 'scam' || sc.verdict === 'likely' || has(c, 'otp', 'digital_arrest') ? ['1930'] : [];
      r.citations = [toCitation(chunkById('helpline:1930')!, lang), ...(sc.label === 'sextortion' ? [toCitation(chunkById('guide:sextortion')!, lang)] : [])];
      r.action = r.helplines.length ? propose('call_helpline', { id: '1930' }, lang) : propose('open_screen', { feature: 'scam' }, lang);
      trace.push(`scam check: ${sc.label} ${sc.verdict} (${sc.source})`);
      r.chips = CHIPS.cyber[lang];
      return finish(r, null, 'cyber');
    }
    case 'health_danger': {
      const preg = opts.pregnantOrInfant ?? (s.memory.pregnant || s.memory.hasChildren || has(c, 'pregnant', 'baby'));
      const d = parseDangerSigns(raw, { pregnantOrInfant: preg });
      if (d.red) {
        const signs = d.signs.map((x) => x.text[lang] || x.text.en).join('; ');
        r.text = `${say('danger_sign_red', lang, { signs, call: d.call ?? '108' })} ${say('not_diagnosis', lang)}`;
        r.speech = say('danger_sign_red', lang, { signs: d.signs[0]?.text[lang] ?? signs, call: d.call ?? '108' });
        r.citations = d.signs.map((x) => chunkById(`health:${x.id}`)).filter(Boolean).map((k) => toCitation(k!, lang));
        r.helplines = [d.call ?? '108', '108']; r.action = propose('find_help_point', { type: 'phc' }, lang);
        r.review = 'Clinical content — needs professional review';
        trace.push(`danger signs: ${d.signs.map((x) => x.id).join(', ')}`);
        return finish(r, null, 'health');
      }
      r.text = say('danger_sign_none', lang); r.helplines = ['108'];
      return finish(r, null, 'health');
    }
    case 'scheme': {
      const named = search(raw, { kinds: ['scheme'], k: 2, minScore: 3.5 });
      const generic = /\b(any|which|what|for me|eligible|am i)\b|(ఏదైనా|ఏ పథకం|నాకు|कौन|कोई|मेरे लिए)/i.test(raw);
      if (named.length && !(generic && named[0].score < 6)) return finish(library(r, named, lang, intent, opts, prefix + third, raw), null, 'scheme');
      r.text = `${say('scheme_intro', lang)} ${QUESTIONS[0].q[lang]}`; r.speech = r.text;
      r.ask = askFor(QUESTIONS[0] as Q, lang);
      r.chips = r.ask.options.map((o) => o.label);
      const answers: Record<string, string> = s.memory.pregnant ? { pregnant: 'yes' } : {};
      return finish(r, { kind: 'scheme', answers, q: s.memory.pregnant ? 1 : 0 }, 'scheme');
    }
    case 'share_location': {
      r.text = prefix + say('offer_share_location', lang); r.action = propose('share_live_location', { minutes: 60 }, lang);
      return finish(r, null, 'app');
    }
    case 'directions': {
      r.text = prefix + say('offer_directions', lang); r.action = propose('open_screen', { feature: 'route' }, lang);
      return finish(r, null, 'app');
    }
    case 'outing': {
      const category = outingCategory(raw);
      r.text = prefix + say(category === 'cinema' ? 'offer_places_cinema' : 'offer_places', lang); r.action = propose('find_places', { category }, lang);
      return finish(r, null, 'app');
    }
    case 'help_point': {
      const type = /police|పోలీస్|पुलिस|thana|थाना/i.test(raw) ? 'police' : /hospital|phc|doctor|ఆసుపత్రి|अस्पताल/i.test(raw) ? 'phc' : /one stop|osc|centre|center/i.test(raw) ? 'osc' : /shelter|ఆశ్రయం|आश्रय/i.test(raw) ? 'shelter' : 'any';
      r.text = prefix + say('offer_help_point', lang); r.action = propose('find_help_point', { type }, lang); r.helplines = ['112'];
      return finish(r, null, 'helpline');
    }
    case 'safety_plan': {
      const hits = search(raw, { topics: ['safety', 'dv'], k: 2 });
      const lib = library(r, hits.length ? hits : [{ chunk: chunkById('guide:safety-plan')!, score: 9, parts: { bm25: 0, concept: 0, kw: 0, char: 0, prior: 0 } }], lang, intent, opts, prefix + third, raw);
      lib.text = `${lib.text}\n\n${say('plan_q1', lang)}`; lib.ask = yesno('plan', lang); lib.chips = CHIPS.yesno[lang]; lib.action = null;
      return finish(lib, { kind: 'safety_plan', step: 1, notes: [] }, 'safety');
    }
    default: {
      // library answer (dv, workplace, public, cyber, legal_process, legal_other, child, mental, health_general, app_help)
      const topics = uniq([...(TOPIC_OF[intent] ?? []), ...(s.lastTopic && words <= 8 ? [s.lastTopic] : [])]);
      let hits = search(raw, { topics, k: 4 });
      if (intent === 'app_help') hits = hits.filter((h) => h.chunk.kind === 'app').concat(hits.filter((h) => h.chunk.kind !== 'app')).slice(0, 3);
      else if (hits.some((h) => h.chunk.kind !== 'app')) hits = hits.filter((h) => h.chunk.kind !== 'app' || h.chunk.topic === 'health');
      if (!hits.length) {
        const nr = base(intent === 'legal_other' ? 'not_sure' : intent);
        nr.text = prefix + (intent === 'legal_other' && !has(c, 'rights', 'police', 'complaint', 'court', 'lawyer') && c.size === 0 ? say('out_of_scope', lang) : say('not_sure', lang));
        nr.intent = nr.text.includes(say('out_of_scope', lang)) ? 'out_of_scope' : 'not_sure';
        nr.helplines = nr.intent === 'not_sure' ? ['181', '15100'] : []; nr.chips = CHIPS[CHIP_SET[nr.intent] ?? 'start'][lang];
        trace.push('no grounded chunk → not sure');
        return finish(nr, null);
      }
      // the best match is an app-guide entry: answer as the guide does (what · where · steps · Open), same citations
      if (intent === 'app_help' && hits[0].chunk.id.startsWith('guide:')) { const gf = featureById(hits[0].chunk.id.slice(6)); if (gf) return finish(guideReply(base('app_help'), gf, lang, 'explain', c), null, 'app'); }
      // prefer something new in a follow-up
      if (hits.length > 1 && session.lastCited.includes(hits[0].chunk.id)) hits = [...hits.slice(1), hits[0]];
      const out = library(r, hits, lang, intent, opts, prefix + third, raw);
      return finish(out, null, hits[0].chunk.topic);
    }
  }
}

/* ───────────────────────── skills ───────────────────────── */

/* ── the app guide (sakhi/app-guide.ts) ── */
// legal_other is the library fallback (no specific topic found): an app question that names a feature goes to the guide
const SHARE_MINE = /\b(share|send)\s+my\s+(live\s+|current\s+)?(location|trip)\b|(నా\s*లొకేషన్\s*(పంపు|షేర్))|(मेरी\s*(लाइव\s*)?लोकेशन\s*(भेज|शेयर))/i;
const DIRECTIONS = /\b(compare (the )?travel times?|travel times?|how long (will|does) it take|directions?|show (me )?the (route|way)|route to|navigate|which route)\b|(దారి చూపించు|రాస్తా|रास्ता दिखा|कितना समय लगेगा)/i;
const PLACE_WORDS = /\b(caf[eé]s?|coffee|restaurants?|food|eat|dinner|lunch|breakfast|cinemas?|movies?|films?|theat(?:re|er)s?|parks?|pharmac(?:y|ies)|chemist|medical (?:store|shop)|bus (?:stop|station)|metro|railway station|malls?|shopping)\b|(కేఫ్|రెస్టారెంట్|హోటల్|సినిమా|పార్క్|మాల్|मॉल|कैफ़े|कैफे|रेस्टोरेंट|रेस्तरां|सिनेमा|फ़िल्म|फिल्म|पार्क|दवा की दुकान)/i;
const OUTING = /\b(suggest|recommend|good places?|places? (?:to go|near|around)|where (?:can|should|could) i go|go out|going out|outing|hang ?out|somewhere to)\b|(ఎక్కడికి వెళ్ల|మంచి ప్రదేశాలు|बाहर जा|घूमने|कहाँ जा|अच्छी जगह)/i;
const NEAR = /\b(near|nearby|nearest|around (?:here|me)|close by|close to me)\b|(దగ్గర|దగ్గరలో|पास|नज़दीक|नजदीक)/i;
function outingCategory(raw: string): 'cafe' | 'restaurant' | 'cinema' | 'park' | 'pharmacy' | 'transit' | 'store' {
  if (/movie|cinema|film|theat|సినిమా|सिनेमा|फ़िल्म|फिल्म/i.test(raw)) return 'cinema';
  if (/restaurant|food|eat|dinner|lunch|breakfast|రెస్టారెంట్|హోటల్|रेस्टोरेंट|रेस्तरां|खाना/i.test(raw)) return 'restaurant';
  if (/park|పార్క్|पार्क/i.test(raw)) return 'park';
  if (/pharmac|chemist|medical (store|shop)|दवा/i.test(raw)) return 'pharmacy';
  if (/bus|metro|station|రైల్|बस|मेट्रो/i.test(raw)) return 'transit';
  if (/mall|shopping|మాల్|मॉल/i.test(raw)) return 'store';
  return 'cafe';
}
const GUIDE_OK: ReadonlySet<SakhiIntent> = new Set(['app_help', 'not_sure', 'out_of_scope', 'greeting', 'thanks', 'bot', 'health_general', 'child', 'help_point', 'legal_other']);
/** a question about a law ("section 74 of BNS") stays a law question even when it names the Legal Library */
const LEGAL_REF = /\b(section|sec|bns|bnss|bsa|ipc|crpc|pocso|act|article|law|laws|court)\b|\d{2,}|(సెక్షన్|చట్టం|धारा|क़ानून|कानून)/i;
const FOLLOW_UP = /\b(it|this|that|them|there|its)\b|(దాన్ని|దానిని|అది|इसे|उसे|इसको|उसको)/i;
function lastGuideFeature(cited: string[]): AppFeature | null {
  for (const id of cited) {
    if (id.startsWith('guide:')) { const f = featureById(id.slice(6)); if (f) return f; }
    const k = chunkById(id); if (k?.kind === 'app' && k.screen) { const f = featureById(k.screen); if (f) return f; }
  }
  return null;
}
/** intents whose own skill must answer even when a feature name appears (safety and rights first) */
const GUIDE_NEVER: ReadonlySet<SakhiIntent> = new Set(['danger_now', 'danger_check', 'crisis', 'misuse', 'dv', 'workplace', 'scheme', 'scam', 'health_danger', 'abusive']);
/** never answered by the guide, whatever the wording: danger, crisis, misuse, symptoms */
const GUIDE_HARD_NEVER: ReadonlySet<SakhiIntent> = new Set(['danger_now', 'danger_check', 'crisis', 'misuse', 'health_danger', 'abusive']);
/** "how do I use / open / turn on X" in English, Telugu, Hindi and romanised forms */
const USE_Q = /\b(use|using|open|works?|set ?up|turn on|switch on|find|add)\b|(వాడ|తెరవ|తెరువ|పనిచేస|జోడించ|इस्तेमाल|उपयोग|चलाएँ|चलाते|चलाऊँ|खोल|जोड़)|(?:^|\s)(vadali|vaadali|cheyali|istemal|chalaye|chalate)(?:\s|$)/i;
const APP_WORDS = /\b(app|screen|menu|tab|button|feature|settings?|option|page)\b|(యాప్|స్క్రీన్|మెనూ|ऐप|स्क्रीन|मेनू)/i;
const SETUP_REQUEST = /\b(set ?up|setup|get started|configure|prepare)\b.{0,30}\b(safety|app|protection|phone|me)\b|\bhelp me (get )?(started|set ?up)\b|(భద్రత.{0,12}సెటప్|సెటప్ చే|सुरक्षा.{0,12}सेटअप|सेटअप कर|setup karo|setup cheyyi)/i;
const SETUP = ['contacts', 'permissions', 'sos', 'downloads'] as const;
const L3 = (en: string, te: string, hi: string): Record<Lang, string> => ({ en, te, hi });
const GUIDE_TEXT = {
  where: L3('Where', 'ఎక్కడ', 'कहाँ'),
  steps: L3('Steps', 'అడుగులు', 'कदम'),
  note: L3('Good to know', 'గమనిక', 'ध्यान दें'),
  offer: L3('Shall I open it?', 'తెరవనా?', 'खोल दूँ?'),
  here: L3('Here it is: {name}. Tap Open.', 'ఇదిగో: {name}. తెరవండి నొక్కండి.', 'यह रहा: {name}। खोलें दबाएँ।'),
  pin: L3('It will ask for your PIN first.', 'ముందుగా మీ PIN అడుగుతుంది.', 'पहले आपका PIN माँगेगा।'),
  open: L3('Open {name}', '{name} తెరవండి', '{name} खोलें'),
  stepOf: L3('Step {n} of {total}', 'అడుగు {n}/{total}', 'कदम {n}/{total}'),
  nextHint: L3('Say "next" when you are done, "skip" to skip it, or "stop".', 'అయ్యాక "next" అనండి, దాటవేయడానికి "skip", ఆపడానికి "stop".', 'हो जाए तो "next" कहें, छोड़ने के लिए "skip", रोकने के लिए "stop"।'),
  done: L3('That is the basic setup done. You can come back to any step from the menu.', 'ప్రాథమిక సెటప్ పూర్తయింది. మెనూ నుండి ఏ అడుగుకైనా తిరిగి రావచ్చు.', 'बुनियादी सेटअप पूरा हुआ। मेनू से किसी भी कदम पर लौट सकती हैं।'),
  stopped: L3('Okay, stopped. Ask me again any time.', 'సరే, ఆపాను. ఎప్పుడైనా మళ్లీ అడగండి.', 'ठीक है, रोक दिया। कभी भी फिर पूछें।'),
  skipped: L3('Skipped.', 'దాటవేశాను.', 'छोड़ दिया।'),
};
const SETUP_WHY: Record<(typeof SETUP)[number], Record<Lang, string>> = {
  contacts: L3('First, trusted contacts: they are who your SOS reaches. Add at least two people.', 'మొదట నమ్మకమైన కాంటాక్టులు: మీ SOS వీళ్లకే వెళ్తుంది. కనీసం ఇద్దరిని జోడించండి.', 'पहले भरोसेमंद संपर्क: आपका SOS इन्हीं तक पहुँचता है। कम से कम दो लोग जोड़ें।'),
  permissions: L3('Next, permissions: location lets your SOS say where you are, and notifications let the app check on you.', 'తర్వాత అనుమతులు: లొకేషన్ వల్ల SOS మీరు ఎక్కడ ఉన్నారో చెబుతుంది, నోటిఫికేషన్ల వల్ల యాప్ మిమ్మల్ని అడగగలదు.', 'फिर अनुमतियाँ: लोकेशन से SOS बताता है कि आप कहाँ हैं, और सूचनाओं से ऐप आपका हाल पूछ सकता है।'),
  sos: L3('Now practise once: in demo mode, hold the SOS button for 3 seconds. Nothing is sent to anyone; you see exactly what would happen, then cancel with your PIN.', 'ఇప్పుడు ఒకసారి అభ్యాసం: డెమో మోడ్‌లో SOS బటన్‌ను 3 సెకన్లు నొక్కండి. ఎవరికీ ఏదీ వెళ్లదు; ఏమి జరుగుతుందో చూసి, PINతో రద్దు చేయండి.', 'अब एक बार अभ्यास: डेमो मोड में SOS बटन 3 सेकंड दबाएँ। किसी को कुछ नहीं जाता; क्या होगा देखें, फिर PIN से रद्द करें।'),
  downloads: L3('Last, download your area\'s map so the map and help points work without internet.', 'చివరగా, మీ ప్రాంతం మ్యాప్ డౌన్‌లోడ్ చేయండి, ఇంటర్నెట్ లేకుండా మ్యాప్ పనిచేస్తుంది.', 'आख़िर में, अपने इलाक़े का मैप डाउनलोड करें ताकि बिना इंटरनेट मैप चले।'),
};
const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));

/** Explain a feature (what · where · steps · limits) or, for "open X", just offer the Open action. */
const PROBLEM = /\b(not working|doesn'?t work|does not work|isn'?t working|not updating|not showing|not coming|blank|empty|why (is|does|can'?t|won'?t)|problem|error|failed|stuck|won'?t)\b/i;
function guideReply(r: SakhiReply, f: AppFeature, lang: Lang, mode: 'explain' | 'open', c: Map<Concept, string>, question = ''): SakhiReply {
  const name = featureName(f, lang);
  const where = `${GUIDE_TEXT.where[lang]}: ${whereIs(f, lang)}`;
  const pin = f.pin ? ` ${GUIDE_TEXT.pin[lang]}` : '';
  if (mode === 'open') {
    r.text = `${fill(GUIDE_TEXT.here[lang], { name })}${pin}`;
    r.speech = r.text;
  } else {
    const steps = lang === 'en' && f.steps.length ? `\n\n${GUIDE_TEXT.steps.en}:\n${f.steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}` : '';
    const note = lang === 'en' && f.limits ? `\n\n${GUIDE_TEXT.note.en}: ${f.limits}` : '';
    // "it is not working / why is … not …": add what usually fixes it
    const fix = lang === 'en' && f.trouble?.length && PROBLEM.test(question) ? `\n\nIf it is not working:\n${f.trouble.map((x) => `• ${x}`).join('\n')}` : '';
    r.text = `${f.say[lang] || f.say.en}\n\n${where}${fix || steps}${note}\n\n${GUIDE_TEXT.offer[lang]}${pin}`;
    r.speech = `${firstSentence(f.say[lang] || f.say.en)} ${GUIDE_TEXT.offer[lang]}`;
  }
  r.action = propose('open_screen', { feature: f.id }, lang, fill(GUIDE_TEXT.open[lang], { name }));
  // one "App help" source: the original help article for this screen when there is one, else the guide entry
  // (two chips with the same label looked like a duplicate on the phone)
  r.citations = [corpus().find((k) => k.kind === 'app' && k.id.startsWith('app:') && k.screen === f.id) ?? chunkById(`guide:${f.id}`)].filter(Boolean).map((k) => toCitation(k!, lang));
  // saving proof: say which law makes it count as evidence
  if (f.id === 'vault' && has(c, 'harass', 'hit', 'husband', 'dv_terms', 'vault')) { const law = chunkById('law:bsa-63'); if (law) r.citations.push(toCitation(law, lang)); }
  r.chips = CHIPS.app[lang];
  r.trace.push(`app guide → ${f.id}${f.status !== 'ready' ? ` (${f.status})` : ''}`);
  return r;
}

/** One step of "help me set up my safety": why it matters, where it is, an Open action; next / skip / stop. */
function setupStep(r: SakhiReply, step: number, lang: Lang, skipped: boolean): SakhiReply {
  if (step >= SETUP.length) { r.text = `${skipped ? `${GUIDE_TEXT.skipped[lang]} ` : ''}${GUIDE_TEXT.done[lang]}`; r.chips = CHIPS.app[lang]; return r; }
  const f = featureById(SETUP[step])!;
  const name = featureName(f, lang);
  r.text = `${skipped ? `${GUIDE_TEXT.skipped[lang]} ` : ''}${fill(GUIDE_TEXT.stepOf[lang], { n: step + 1, total: SETUP.length })}. ${SETUP_WHY[SETUP[step]][lang]}\n\n${GUIDE_TEXT.where[lang]}: ${whereIs(f, lang)}\n\n${GUIDE_TEXT.nextHint[lang]}`;
  r.speech = SETUP_WHY[SETUP[step]][lang];
  r.action = propose('open_screen', { feature: f.id }, lang, fill(GUIDE_TEXT.open[lang], { name }));
  r.chips = ['next', 'skip', 'stop'];
  return r;
}
/** her answer during guided setup */
function guideAnswer(text: string): 'next' | 'skip' | 'stop' | null {
  const t = text.trim().toLowerCase();
  if (/^(stop|cancel|quit|exit|enough|later|aapu|aapandi|ఆపు|ఆపండి|ruko|बस|रुको|बंद करो)\b/.test(t)) return 'stop';
  if (/^(skip|next one|not now|vaddu|వద్దు|chhodo|छोड़ो|छोड़ें)\b/.test(t)) return 'skip';
  if (/^(next|done|ok|okay|yes|did it|finished|added|ayyindi|aipoyindi|అయ్యింది|అయింది|సరే|ho gaya|हो गया|हाँ|आगे)\b/.test(t)) return 'next';
  return null;
}
function dangerNow(r: SakhiReply, lang: Lang, u: Urgency, text: string, confirmedByUser: boolean): SakhiReply {
  const medical = u.kind === 'medical';
  r.sos = { kind: medical ? 'medical' : 'safety', silent: u.silentHint, reason: `${confirmedByUser ? 'she confirmed' : 'urgency rules'}: ${u.reasons.slice(0, 3).join(', ')}`.slice(0, 200), auto: true, confirmedByUser };
  r.text = medical ? say('sos_medical', lang) : u.silentHint ? say('sos_silent', lang) : say('sos_now', lang);
  r.speech = medical ? say('sos_medical', lang) : u.silentHint ? '' : say('sos_now_voice', lang);
  r.action = propose('request_sos', { kind: r.sos.kind, silent: r.sos.silent, reason: r.sos.reason }, lang);
  r.helplines = medical ? ['108', '112'] : ['112'];
  r.trace.push(`SOS card (${r.sos.kind}${r.sos.silent ? ', silent' : ''}) — coordinator decides`);
  void text;
  return r;
}

function library(r: SakhiReply, hits: Hit[], lang: Lang, intent: SakhiIntent, opts: BrainOptions, lead: string, question = ''): SakhiReply {
  const qc = concepts(question);
  const chunks = hits.map((h) => h.chunk);
  const top = chunks.slice(0, chunks[0].kind === 'app' || chunks[0].kind === 'scheme' ? 1 : 2);
  const opener = OPENER[intent] && top[0].kind !== 'app' ? `${say(OPENER[intent]!, lang)} ` : '';
  const body = top.map((k) => k.say[lang] || k.say.en);
  const offer = offerFor(intent, top[0], lang);
  let text = `${lead}${opener}${body.join('\n\n')}${offer ? `\n\n${offer.line}` : ''}`.trim();
  if (opts.rewrite) {
    try {
      const alt = opts.rewrite(text, { lang, intent, chunks: top });
      if (alt && alt.length < text.length * 2 && checkOutput(alt).ok) text = alt;
    } catch { /* keep the grounded draft */ }
  }
  r.text = text;
  r.speech = `${opener}${firstSentence(body[0])}${offer ? ` ${offer.line}` : ''}`;
  r.citations = top.map((k) => toCitation(k, lang));
  const extra = (intent === 'legal_process' && (has(qc, 'lawyer') || top.some((k) => k.concepts.includes('lawyer') || k.id === 'law:lsa-12'))) ? ['15100'] : intent === 'child' ? ['1098'] : intent === 'mental' ? ['14416'] : intent === 'cyber' ? ['1930'] : intent === 'dv' ? ['181'] : [];
  r.helplines = uniq([...extra, ...top.flatMap((k) => k.helplines)]).slice(0, 2);
  r.action = offer?.action ?? null;
  r.review = top.some((k) => k.review === 'legal') ? 'Legal summary — needs lawyer review. Not legal advice.' : top.some((k) => k.review === 'clinical') ? 'Clinical content — needs professional review' : null;
  r.chips = CHIPS[CHIP_SET[intent] ?? (top[0].topic === 'app' ? 'app' : 'start')]?.[lang] ?? [];
  r.trace.push(`grounded on ${top.map((k) => k.id).join(', ')} (scores ${hits.slice(0, top.length).map((h) => h.score.toFixed(1)).join(', ')})`);
  return r;
}

function offerFor(intent: SakhiIntent, k: KChunk, lang: Lang): { line: string; action: ToolProposal | null } | null {
  if (k.kind === 'app' && k.screen) return { line: say('offer_open', lang), action: propose('open_screen', { feature: k.screen }, lang) };
  if (k.kind === 'scheme' && k.screen) return { line: '', action: propose('open_screen', { feature: 'schemes' }, lang) };
  switch (intent) {
    case 'dv': return k.concepts.includes('house') || k.concepts.includes('shelter') || k.id === 'guide:shelter'
      ? { line: say('offer_safety_plan', lang), action: propose('build_safety_plan', {}, lang) }
      : { line: say('offer_complaint', lang), action: propose('draft_complaint', { type: 'dv_pwdva' }, lang) };
    case 'workplace': return { line: say('offer_complaint', lang), action: propose('draft_complaint', { type: 'posh' }, lang) };
    case 'cyber': return { line: say('offer_vault', lang), action: propose('draft_complaint', { type: 'cyber' }, lang) };
    case 'public': return { line: say('offer_vault', lang), action: propose('open_screen', { feature: 'vault' }, lang) };
    case 'legal_process': return k.id === 'law:lsa-12' || k.concepts.includes('lawyer') ? { line: '', action: propose('call_helpline', { id: '15100' }, lang) } : { line: say('offer_complaint', lang), action: propose('draft_complaint', { type: 'police' }, lang) };
    case 'child': return { line: '', action: propose('call_helpline', { id: '1098' }, lang) };
    case 'mental': return { line: '', action: propose('call_helpline', { id: '14416' }, lang) };
    default: return k.screen ? { line: '', action: propose('open_screen', { feature: k.screen }, lang) } : null;
  }
}

type Q = { id: string; q: Record<Lang, string>; type: 'yn' | 'choice'; options?: [string, Record<Lang, string>][] };
const SCHEME_FLOW = ['pregnant', 'infant', 'childNo', 'girl10', 'child6', 'income', 'card', 'state'];
const yesno = (key: string, lang: Lang): Ask => ({ key, kind: 'yesno', options: [{ value: 'yes', label: CHIPS.yesno[lang][0] }, { value: 'no', label: CHIPS.yesno[lang][1] }] });
const askFor = (q: Q, lang: Lang): Ask => q.type === 'yn' ? yesno(q.id, lang) : { key: q.id, kind: 'choice', options: (q.options ?? []).map(([v, l]) => ({ value: v, label: l[lang] })) };

function parseChoice(q: Q, text: string): string | null {
  if (q.type === 'yn') return answerOf(text);
  const t = text.trim().toLowerCase();
  for (const [v, l] of q.options ?? []) if (t === v.toLowerCase() || Object.values(l).some((x) => t.includes(x.toLowerCase().slice(0, 12)))) return v;
  const n = parseInt(t, 10);
  if (n >= 1 && n <= (q.options?.length ?? 0)) return q.options![n - 1][0];
  if (q.id === 'state') return /andhra|ap\b|ఆంధ్ర|आंध्र/i.test(t) ? 'AP' : /telangana|ts\b|తెలంగాణ|तेलंगाना/i.test(t) ? 'TS' : 'other';
  return null;
}

type Finish = (r: SakhiReply, pending?: Pending | null, topic?: Topic | null) => { session: SakhiSession; reply: SakhiReply };
function schemeStep(s: SakhiSession, r: SakhiReply, p: Extract<Pending, { kind: 'scheme' }>, text: string, lang: Lang, finish: Finish) {
  const qs = (QUESTIONS as Q[]);
  const order = SCHEME_FLOW.map((id) => qs.find((q) => q.id === id)!).filter(Boolean);
  const cur = order[p.q];
  const answers = { ...p.answers };
  const v = cur ? parseChoice(cur, text) : null;
  if (cur && v) answers[cur.id] = v;
  else if (cur && !v) { r.text = cur.q[lang]; r.ask = askFor(cur, lang); r.chips = r.ask.options.map((o) => o.label); return finish(r, p, 'scheme'); }
  let next = p.q + 1;
  // skip questions that no longer matter
  while (order[next] && ((order[next].id === 'childNo' && answers.pregnant !== 'yes' && answers.infant !== 'yes') || answers[order[next].id] != null)) next++;
  if (order[next]) {
    const q = order[next];
    r.text = q.q[lang]; r.speech = r.text; r.ask = askFor(q, lang); r.chips = r.ask.options.map((o) => o.label);
    return finish(r, { kind: 'scheme', answers, q: next }, 'scheme');
  }
  const res = (evaluate(answers) as { scheme: { id: string; name: Record<Lang, string>; link: string }; status: string }[]).filter((x) => x.status === 'eligible').slice(0, 5);
  r.text = res.length ? say('scheme_result', lang, { list: res.map((x) => x.scheme.name[lang] || x.scheme.name.en).join(', ') }) : say('scheme_none', lang);
  r.citations = res.map((x) => chunkById(`scheme:${x.scheme.id}`)).filter(Boolean).map((k) => toCitation(k!, lang));
  r.action = propose('open_screen', { feature: 'schemes' }, lang);
  r.trace.push(`scheme rule engine: ${JSON.stringify(answers)}`);
  void s;
  return finish(r, null, 'scheme');
}

function planStep(r: SakhiReply, p: Extract<Pending, { kind: 'safety_plan' }>, text: string, lang: Lang, finish: Finish) {
  const notes = [...p.notes, text.slice(0, 200)];
  if (p.step === 1) { r.text = say('plan_q2', lang); r.ask = yesno('plan2', lang); r.chips = CHIPS.yesno[lang]; return finish(r, { kind: 'safety_plan', step: 2, notes }, 'safety'); }
  const situation = `Safe place: ${notes[0] ?? '-'}. Code-word contact: ${notes[1] ?? '-'}.`;
  r.text = `${say('plan_done', lang)}\n\n• ${say('plan_doc', lang)}\n• ${situation}\n• 181 · 112`;
  r.speech = say('plan_done', lang);
  r.action = propose('build_safety_plan', { situation }, lang);
  r.citations = [toCitation(chunkById('guide:safety-plan')!, lang)];
  r.helplines = ['181', '112'];
  return finish(r, null, 'safety');
}

/* ───────────────────────── stateful wrapper ───────────────────────── */
export interface Sakhi { respond(message: string): SakhiReply; session(): SakhiSession; load(s: SakhiSession): void; reset(): void }
export function createSakhi(opts: BrainOptions = {}, initial: SakhiSession = newSession()): Sakhi {
  let st = initial;
  return {
    respond(message: string) { const out = turn(st, message, opts); st = out.session; return out.reply; },
    session: () => st,
    load: (x) => { st = x; },
    reset: () => { st = newSession(); },
  };
}
