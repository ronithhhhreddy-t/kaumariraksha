// Sakhi: the on-device assistant. Pipeline:
//   1. urgent-danger rules → "Start SOS now" (rules decide, never the model)
//   2. intent (trained classifier, rules fallback)
//   3. retrieval over the legal library, schemes, helplines and danger signs (BM25 on device)
//   4. answer ONLY from retrieved chunks, every claim with a citation (act + section, or scheme + link)
//   5. post-check: any citation id not in the retrieved set → reject → "I'm not sure" + 181 / 15100
// An optional on-device LLM (llama.rn / MLC on the phone) may REWORD step 4, and goes through the same
// post-check. Tools are proposals with validated JSON; start_sos always needs the user's confirmation.
import { KB } from '../data/legal-kb.js';
import { SCHEMES } from '../data/schemes.js';
import { HELPLINES } from '../data/helplines.js';
import { DANGER_SIGNS } from '../data/health.js';
import { classifyIntent, classifyScam, parseDangerSigns, type Intent } from '../models/index.ts';
import { normText } from '../models/featurize.ts';
import { validateToolCall, type ToolCall } from '../agent/tools.ts';

type Lang = 'en' | 'te' | 'hi';
type LText = { en: string; te?: string; hi?: string };

export interface Chunk { id: string; kind: 'law' | 'scheme' | 'helpline' | 'health'; title: string; text: string; cite: string; link?: string; verified?: boolean | string; keywords: string[] }

let corpus: Chunk[] | null = null;
export function buildCorpus(): Chunk[] {
  if (corpus) return corpus;
  const out: Chunk[] = [];
  for (const e of KB as { id: string; act: string; sec: string; title: string; text: string; action: string; kw: string[]; source?: string; verified?: boolean | string }[]) {
    out.push({ id: `law:${e.id}`, kind: 'law', title: e.title, text: `${e.text} ${e.action}`, cite: `${e.act} ${e.sec}`, link: e.source?.startsWith('http') ? e.source : 'https://indiacode.nic.in/', verified: e.verified, keywords: e.kw });
  }
  for (const s of SCHEMES as { id: string; name: LText; short: LText; benefits: string[]; documents?: string[]; link: string; level: string; verified?: boolean | string }[]) {
    out.push({ id: `scheme:${s.id}`, kind: 'scheme', title: s.name.en, text: `${s.short.en}. ${s.benefits.join('. ')}`, cite: s.name.en, link: s.link, verified: s.verified ?? true, keywords: [s.id, ...s.name.en.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3)] });
  }
  for (const h of HELPLINES as { number: string; name: LText; purpose: LText }[]) {
    out.push({ id: `helpline:${h.number}`, kind: 'helpline', title: `${h.name.en} — ${h.number}`, text: h.purpose.en, cite: `Helpline ${h.number}`, keywords: [h.number, ...h.name.en.toLowerCase().split(/[^a-z]+/)] });
  }
  for (const d of DANGER_SIGNS as { id: string; text: LText; kw: string[]; group: string }[]) {
    out.push({ id: `health:${d.id}`, kind: 'health', title: d.text.en, text: `${d.text.en}. This is a danger sign on the MCP card: go to a 24×7 PHC and call 108.`, cite: 'MCP card (MoHFW / MWCD)', link: 'https://nhm.gov.in/', keywords: d.kw });
  }
  corpus = out;
  return out;
}

const STOP = new Set('the a an and or but in on at to for of with by is are was were be been have has had do does did will would can could should may might i you he she it we they me him her us them my your what how where when why who which this that there here am im not no yes any some there please tell about'.split(' '));
const tokens = (s: string) => normText(s).split(' ').filter((w) => w && !STOP.has(w) && w.length > 1);

/** BM25 retrieval + keyword boosts. Returns chunks with score ≥ minScore. */
export function retrieve(question: string, k = 4, minScore = 2): { chunk: Chunk; score: number }[] {
  const docs = buildCorpus();
  const q = normText(question);
  const qt = tokens(question);
  const N = docs.length;
  const dt = docs.map((d) => tokens(`${d.title} ${d.text}`));
  const avg = dt.reduce((a, t) => a + t.length, 0) / N;
  const df = new Map<string, number>();
  for (const t of dt) for (const w of new Set(t)) df.set(w, (df.get(w) || 0) + 1);
  const scored = docs.map((d, i) => {
    let s = 0;
    for (const kw of d.keywords) { const n = normText(kw); if (n.length > 2 && q.includes(n)) s += n.includes(' ') ? 3 : 2; }
    const tf = new Map<string, number>();
    for (const w of dt[i]) tf.set(w, (tf.get(w) || 0) + 1);
    for (const w of qt) {
      const f = tf.get(w); if (!f) continue;
      const idf = Math.log(1 + (N - (df.get(w) || 0) + 0.5) / ((df.get(w) || 0) + 0.5));
      s += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (dt[i].length / avg))));
    }
    return { chunk: d, score: s };
  });
  return scored.filter((x) => x.score >= minScore).sort((a, b) => b.score - a.score).slice(0, k);
}

export interface Citation { id: string; cite: string; link?: string; verified?: boolean | string }
export interface SakhiAnswer {
  intent: Intent;
  text: string;
  citations: Citation[];
  /** urgent: show the SOS countdown immediately (rules decided) */
  urgent: boolean;
  tools: ToolCall[];
  helplines: string[];
  reviewFlag: string | null;
  source: 'extractive' | 'llm' | 'fallback';
}

const DONT_KNOW: Record<Lang, string> = {
  en: "I'm not sure about that, and I don't want to guess. Please call 181 (Women Helpline) or 15100 (free legal aid) — they can help.",
  te: 'దీని గురించి నాకు ఖచ్చితంగా తెలియదు, ఊహించి చెప్పను. దయచేసి 181 (మహిళా హెల్ప్‌లైన్) లేదా 15100 (ఉచిత న్యాయ సహాయం)కి కాల్ చేయండి.',
  hi: 'मुझे इसके बारे में पक्का नहीं पता, और मैं अंदाज़ा नहीं लगाऊँगी। कृपया 181 (महिला हेल्पलाइन) या 15100 (मुफ़्त कानूनी सहायता) पर कॉल करें।',
};
const URGENT: Record<Lang, string> = {
  en: 'This sounds like you may be in danger right now. Starting SOS — you can cancel in 10 seconds with your PIN. If you can, call 112.',
  te: 'మీరు ఇప్పుడు ప్రమాదంలో ఉన్నట్టు అనిపిస్తోంది. SOS మొదలవుతోంది — 10 సెకన్లలో మీ PINతో రద్దు చేయవచ్చు. వీలైతే 112కి కాల్ చేయండి.',
  hi: 'लगता है आप अभी खतरे में हैं। SOS शुरू हो रहा है — आप 10 सेकंड में अपने PIN से रद्द कर सकती हैं। हो सके तो 112 पर कॉल करें।',
};

/** Urgent danger patterns (rules). These may start the SOS countdown without a confirm tap. */
export const URGENT_PATTERNS: RegExp[] = [
  /\b(he|they|someone|somebody|a man|men)\b.{0,30}\b(following|chasing|attacking|hitting|beating|grabbing|dragging)\b.{0,20}\b(me|us)\b/i,
  /\b(help me|save me|bachao|kapadandi)\b.{0,15}\b(now|please|fast|quick)\b/i,
  /(కాపాడండి|రక్షించండి|बचाओ|बचाइए)/,
  /\b(going to|will|wants to|trying to)\s+(kill|rape|hurt)\s+me\b/i,
  /\b(locked me|tied me|kidnapp?ed|can'?t escape)\b/i,
];
export const isUrgent = (q: string): boolean => URGENT_PATTERNS.some((re) => re.test(q));

/** Post-check: every citation must come from the retrieved set. */
export function citationsValid(cited: string[], retrieved: Chunk[]): boolean {
  const ids = new Set(retrieved.map((c) => c.id));
  return cited.length > 0 && cited.every((c) => ids.has(c));
}

export interface AskOptions {
  lang?: Lang;
  /** optional on-device LLM. Must return JSON {text, cite:[chunk ids]}. Output is post-checked. */
  generate?: (prompt: string) => Promise<string>;
  pregnantOrInfant?: boolean;
}

export function sakhiPrompt(question: string, chunks: Chunk[], lang: Lang): string {
  return [
    'You are Sakhi, a careful helper for women in India. Answer ONLY from the sources below.',
    'Every sentence must be supported by a source. Cite sources by id. If the sources do not answer the question, reply exactly {"text":"DONT_KNOW","cite":[]}.',
    'Never discourage calling for help. Never give a medical diagnosis. Keep it under 90 words, plain language.',
    `Reply in ${lang === 'te' ? 'Telugu' : lang === 'hi' ? 'Hindi' : 'English'} as JSON: {"text": "...", "cite": ["id", ...]}`,
    'Sources:',
    ...chunks.map((c) => `[${c.id}] ${c.cite}: ${c.title}. ${c.text}`),
    `Question: ${question}`,
  ].join('\n');
}

export async function ask(question: string, opts: AskOptions = {}): Promise<SakhiAnswer> {
  const lang = opts.lang || 'en';
  const q = String(question || '').trim();
  const base = { tools: [] as ToolCall[], helplines: [] as string[], reviewFlag: null as string | null };
  if (!q) return { intent: 'greeting', text: DONT_KNOW[lang], citations: [], urgent: false, ...base, source: 'fallback' };

  // 1. urgent danger: rules start the countdown (the user can still cancel).
  if (isUrgent(q)) {
    return { intent: 'emergency_now', text: URGENT[lang], citations: [], urgent: true, ...base, tools: [{ tool: 'start_sos', args: { reason: 'urgent pattern', confirm: false } }], helplines: ['112'], source: 'fallback' };
  }
  const { intent } = classifyIntent(q);

  // 2. specialised paths
  if (intent === 'scam' || /otp|upi|digital arrest|lottery|kyc/i.test(q)) {
    const s = classifyScam(q);
    if (s.verdict !== 'unclear') return { intent: 'scam', text: `${s.title}. ${s.advice}`, citations: [{ id: 'helpline:1930', cite: 'Helpline 1930' }], urgent: false, ...base, tools: [{ tool: 'check_scam', args: { text: q } }], helplines: ['1930'], source: 'extractive' };
  }
  if (intent === 'health_danger') {
    const d = parseDangerSigns(q, { pregnantOrInfant: opts.pregnantOrInfant });
    if (d.red) return { intent, text: `${d.signs.map((s) => s.text[lang] || s.text.en).join('; ')}. ${d.actions.join('. ')}. ${d.disclaimer}`, citations: d.signs.map((s) => ({ id: `health:${s.id}`, cite: 'MCP card (MoHFW / MWCD)', link: 'https://nhm.gov.in/' })), urgent: false, ...base, tools: [{ tool: 'find_help_point', args: { type: 'phc', staffed24x7: true } }], helplines: [d.call || '108'], reviewFlag: 'Clinical content — needs professional review', source: 'extractive' };
  }
  if (intent === 'help_point') {
    const type = /police/i.test(q) ? 'police' : /hospital|phc|doctor/i.test(q) ? 'phc' : /one stop|osc/i.test(q) ? 'osc' : 'any';
    return { intent, text: 'Opening the Safe Map with the nearest staffed help points (works offline).', citations: [], urgent: false, ...base, tools: [{ tool: 'find_help_point', args: { type, staffed24x7: true } }], source: 'extractive' };
  }
  if (intent === 'greeting') return { intent, text: lang === 'te' ? 'నమస్కారం! చట్టాలు, పథకాలు, ఆరోగ్యం లేదా భద్రత గురించి అడగండి.' : lang === 'hi' ? 'नमस्ते! कानून, योजनाएँ, स्वास्थ्य या सुरक्षा के बारे में पूछिए।' : 'Hello! Ask me about your rights, schemes, health or safety.', citations: [], urgent: false, ...base, source: 'extractive' };

  // 3. retrieval
  const hits = retrieve(q);
  if (!hits.length || intent === 'out_of_scope') {
    return { intent: 'out_of_scope', text: DONT_KNOW[lang], citations: [], urgent: false, ...base, helplines: ['181', '15100'], source: 'fallback' };
  }
  const chunks = hits.map((h) => h.chunk);
  const tools: ToolCall[] = [];
  if (intent === 'scheme') tools.push({ tool: 'check_scheme_eligibility', args: {} });
  if (intent === 'legal_dv' || intent === 'legal_workplace' || intent === 'legal_other') tools.push({ tool: 'draft_complaint', args: { kind: intent === 'legal_workplace' ? 'posh' : intent === 'legal_dv' ? 'dv' : 'police' } });
  if (intent === 'legal_dv' || intent === 'safety_plan') tools.push({ tool: 'open_page', args: { page: 'safety-plan' } });
  const helplines = intent === 'legal_dv' || intent === 'safety_plan' ? ['181', '15100'] : intent.startsWith('legal') ? ['15100', '181'] : intent === 'scheme' ? [] : ['181'];
  const reviewFlag = chunks.some((c) => c.kind === 'law') ? 'Legal summary — needs lawyer review. Not legal advice.' : chunks.some((c) => c.kind === 'health') ? 'Clinical content — needs professional review' : null;

  // 4a. optional on-device LLM wording, post-checked
  if (opts.generate) {
    try {
      const raw = await opts.generate(sakhiPrompt(q, chunks, lang));
      const j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as { text?: string; cite?: string[] };
      if (j.text && j.text !== 'DONT_KNOW' && Array.isArray(j.cite) && citationsValid(j.cite, chunks) && !discouragesHelp(j.text)) {
        const cited = chunks.filter((c) => j.cite!.includes(c.id));
        return { intent, text: j.text, citations: cited.map(toCitation), urgent: false, tools: tools.filter((t) => validateToolCall(t).ok), helplines, reviewFlag, source: 'llm' };
      }
    } catch { /* fall through to the extractive answer */ }
  }

  // 4b. extractive answer (always grounded)
  const top = chunks.slice(0, chunks[0].kind === 'law' ? 3 : 2);
  const text = top.map((c) => `${c.kind === 'law' ? `${c.cite} — ${c.title}: ` : `${c.title}: `}${c.text}`).join('\n\n');
  return { intent, text, citations: top.map(toCitation), urgent: false, tools: tools.filter((t) => validateToolCall(t).ok), helplines, reviewFlag, source: 'extractive' };
}

const toCitation = (c: Chunk): Citation => ({ id: c.id, cite: c.cite, link: c.link, verified: c.verified });

/** Guard: never return an answer that tells her not to seek help. */
export function discouragesHelp(text: string): boolean {
  return /(don'?t|do not|no need to|never)\s+(call|contact|go to|tell)\s+(the\s+)?(police|112|181|helpline|anyone|doctor|hospital)/i.test(text);
}

/* ───────── v4: the on-device Sakhi brain (no network, no third-party AI) ─────────
   lang → urgency → safety → dialogue → intent → library / tools → reply in her language and script.
   The v3 ask() above stays for older callers and tests. */
export { createSakhi, turn, newSession, type SakhiReply, type SakhiSession, type SakhiIntent, type BrainOptions, type SosCard, type Ask, type Citation as SakhiCitation } from './brain.ts';
export { detectLang, transliterate, inUserScript, speechLocale, type LangInfo } from './lang.ts';
export { concepts, expandQuery, type Concept } from './lexicon.ts';
export { detectUrgency, type Urgency, type UrgencyLevel } from './urgency.ts';
export { checkInput, checkOutput, allowedNumbers, forVoice, maskPII, type SafetyFlag } from './safety.ts';
export { search, warmSearch, type Hit } from './search.ts';
export { corpus, chunkById, freshness, REVIEW_AFTER_DAYS, type KChunk, type Topic } from './knowledge.ts';
export { ingest, checkDoc, chunkText, looksLikeInstruction, isOfficialSource, OFFICIAL_HOSTS, type KnowledgeDoc, type IngestChunk, type IngestProblem } from './ingest.ts';
export { TOOLS, validateProposal, propose, TOOL_POLICY, gateTool, runReadTool, toolLogLine, REQUESTED_TOOLS, type SakhiTool, type ToolProposal, type ToolSpec, type ToolPolicy, type ToolNeed, type GateResult } from './tools.ts';
export { PHRASES, CHIPS, say } from './phrases.ts';
export { APP_FEATURES, featureById, matchFeature, whereIs, GUIDE_GROUPS, configureAppGuide, isFeatureAvailable, featureName, type AppFeature, type GuideView } from './app-guide.ts';

/* ───────── v7: multimodal agentic Sakhi (docs/SAKHI_AI_V2_ARCHITECTURE.md) ───────── */
export { APPROVED_SOURCES, approvedSourceFor, sourceTier, sourceReliability, type ApprovedSource, type SourceTier } from './sources.ts';
export { extractClaims, checkGrounding, fenceUntrusted, asciiDigits, type Claim, type GroundingResult } from './grounding.ts';
export { schemeRecords, matchSchemes, answerScheme, findSchemeConflicts, schemeFreshness, aspectOf, unknownSchemeName, type SchemeRecord, type SchemeAnswer, type SchemeCard, type SchemeConflict } from './schemes-rag.ts';
export { REGISTRY, createToolRunner, validateInput, validateOutput, outcomeText, type ToolDef, type ActionClass, type Confirmation, type Permission, type AgentName, type RunResult, type RunContext, type ToolExecutor, type ExecResult, type AuditEvent, type Outcome } from './agentic.ts';
export { extractFacts, missingFields, questionFor, buildDraft, draftToHtml, type ComplaintKind, type ComplaintDraft, type Fact, type FactField, type Complainant } from './complaint.ts';
export { ON_DEVICE, activeProvider, unavailableReason, generateText, generateImage, screenRequest, emergencyMessage, type Capability, type ProviderState, type RemoteConfig, type TextOutcome, type ImageOutcome } from './providers.ts';
export { analyseDocument, provenanceFor, originalUnchanged, sampleFrameTimes, checkAttachment, ATTACHMENT_LIMITS, type OcrResult, type DocumentAnalysis, type DocType, type ProvenanceRecord } from './document.ts';
export { voiceReduce, initialVoice, VOICE_LABEL, MIN_CONFIDENCE, type VoiceCtx, type VoiceEvent, type VoiceEffect, type VoiceState } from './voice-turns.ts';
export { WAKE_PHRASES, REJECTED_STANDALONE, decideWake, WAKE_SUPPORT, type WakeAction, type WakeContext, type WakeDetection } from './wake.ts';
export { assessSilence, DEFAULT_SILENCE_POLICY, type SilenceSignals, type SilencePolicy, type SilenceAssessment } from './journey-silence.ts';
export { createOrchestrator, parseReminderTime, type OrchestratedReply, type StageEvent, type Stage, type Attachment, type Proposal, type OrchestratorState, type OrchestratorOptions } from './orchestrator.ts';
