// Sakhi orchestrator (v7): ONE assistant with specialised agents that share the same conversation and the same
// tool registry. Every turn runs the on-device brain FIRST — its urgency rules, safety filters and SOS card are
// never overridden. Only then may a specialist add to the reply:
//   emergency  brain decided danger → returned exactly as the brain made it (coordinator decides)
//   document   complaint drafting (facts → questions → draft) and attached-document analysis
//   scheme     verified scheme answers with source + check date (schemes-rag.ts)
//   travel     outings, directions, journeys (brain + map tools)
//   everyday   reminders, app help
//   legal / safety  the brain's cited library answers
// Status stages are emitted as they really happen (understanding → searching → … → completed / unable).
import { createSakhi, newSession, type SakhiReply, type SakhiSession, type BrainOptions } from './brain.ts';
import { answerScheme, matchSchemes, type SchemeAnswer } from './schemes-rag.ts';
import { analyseDocument, type DocumentAnalysis, type OcrResult } from './document.ts';
import { isStop, isNewQuestion, everyday } from './everyday.ts';
import { extractFacts, missingFields, questionFor, buildDraft, type ComplaintKind, type ComplaintDraft, type FactField, type Complainant } from './complaint.ts';
import { REGISTRY, type AgentName, type Confirmation } from './agentic.ts';
import { forVoice } from './safety.ts';
import type { Lang } from './lang.ts';

export type Stage = 'understanding' | 'searching' | 'reading_document' | 'analysing_image' | 'analysing_video' | 'preparing_document' | 'executing' | 'awaiting_confirmation' | 'completed' | 'unable';
export interface StageEvent { stage: Stage; at: number; detail?: string }
export interface Proposal { tool: string; args: Record<string, unknown>; label: string; confirmation: Confirmation }
export interface Attachment { id: string; kind: 'image' | 'pdf' | 'video' | 'document'; ocr?: OcrResult; frames?: OcrResult[] }
export interface OrchestratedReply {
  reply: SakhiReply; agent: AgentName; stages: StageEvent[];
  scheme?: SchemeAnswer; documents?: { attachmentId: string; analysis: DocumentAnalysis }[];
  complaint?: { kind: ComplaintKind; question?: string; field?: FactField; draft?: ComplaintDraft };
  proposal?: Proposal;
}
interface ComplaintState { kind: ComplaintKind; asked: FactField | null; answers: Partial<Record<FactField, string>>; skipped: FactField[]; startTurn: number; /** she moved on to something else; kept until she says "continue the complaint" */ paused?: boolean }
export interface OrchestratorState { brain: SakhiSession; complaint: ComplaintState | null; remind?: string | null }
export interface OrchestratorOptions extends BrainOptions { state?: 'AP' | 'TS' | 'other'; me?: Complainant }

const COMPLAINT_REQ = /\b(prepare|draft|write|make|create|file)\b.{0,40}\b(complaint|fir|police complaint|cyber ?complaint|letter to (the )?police|application)\b|(ఫిర్యాదు.{0,15}(రాయ|తయారు|సిద్ధం)|शिकायत.{0,15}(लिख|बना|तैयार))/i;
// "How do I file an FIR?" is a question about the process, not a request to start writing one.
const PROCESS_Q = /^\s*(ok(ay)?[, ]+|and[, ]+|sakhi[, ]+)*(how|what|where|when|why|who|is|are|do i|does|should i|can i|can (he|she|they|the police)|tell me (how|what|about))\b|(ఎలా|ఎక్కడ|ఎందుకు|कैसे|कहाँ|क्यों)/i;
const RESUME = /\b(continue|resume|finish|go on with|back to)\b.{0,25}\b(complaint|draft|it)\b|(ఫిర్యాదు (కొనసాగించు|పూర్తి)|शिकायत (जारी|पूरी|आगे))/i;
const MOVED_ON = new Set(['health_general', 'scheme', 'smalltalk', 'bot', 'thanks']);
const PAUSED_NOTE: Record<Lang, string> = { en: 'Your complaint is kept. Say "continue the complaint" when you want to go on.', te: 'మీ ఫిర్యాదు అలాగే ఉంచాను. కొనసాగించాలంటే "ఫిర్యాదు కొనసాగించు" అనండి.', hi: 'आपकी शिकायत रखी हुई है। आगे बढ़ना हो तो "शिकायत जारी रखो" कहिए।' };
const KIND_OF = (t: string): ComplaintKind => (/\b(cyber|online|instagram|whatsapp|upi|photos? (online|posted)|morph|hack)/i.test(t) ? 'cyber' : /\b(office|workplace|boss|manager|colleague|posh)\b/i.test(t) ? 'posh' : /\b(husband|in-?laws|dowry|domestic)\b|(భర్త|पति|ससुराल|దహేజ|दहेज)/i.test(t) ? 'dv' : /\blegal aid|lawyer\b/i.test(t) ? 'legal_aid' : 'police');
const SKIP = /^(skip|no|none|don['’]?t know|not now|nahi|ledu|వద్దు|లేదు|नहीं|पता नहीं)\b/i;
const MAKE_NOW = /\b(make|show|create|prepare)\b.{0,20}\b(draft|it)\b.{0,10}\b(now)?|\bthat['’]?s all\b|(ఇప్పుడే తయారు|अभी बनाओ)/i;
const REMIND = /\b(remind me|set (a )?reminder)\b|(గుర్తు చేయి|గుర్తు చెయ్యి|याद दिला)/i;
const TRANSLATE = /\b(translate|in telugu|in hindi|into (telugu|hindi|english))\b|(అనువదించు|अनुवाद)/i;
// reminder / translate requests and bare times ("at 7 pm") are never facts of a complaint
const NOT_FACT = (t: string) => REMIND.test(t) || TRANSLATE.test(t) || /^\s*(at|in)\s+\d/i.test(t);
const NAMED_OK = new Set(['legal_process', 'legal_other', 'help_point', 'public', 'workplace', 'child', 'mental']);
const PERSONAL_HARM = /\b(my (husband|partner|in-?laws|boyfriend|father|brother)|hits? me|beats? me|hurts? me|abus\w+ me|threaten\w* me|i am (scared|afraid)|he (hit|beat|hurt)s?)\b|(నన్ను కొడ|నా భర్త|मुझे मार|मेरे पति|मेरा पति)/i;
const SPECIFIC_NEED = /\b(for (a|an|my|the)\s+\w+|money for|loan for)\b|(కోసం|के लिए)/i;
const SCHEME_INTENTS = new Set(['scheme', 'out_of_scope', 'not_sure', 'legal_other', 'health_general', 'app_help', 'thanks', 'greeting']);
const AGENT_OF_INTENT: Record<string, AgentName> = { danger_now: 'emergency', danger_check: 'emergency', crisis: 'safety', outing: 'travel', directions: 'travel', share_location: 'travel', help_point: 'safety', scheme: 'scheme', app_help: 'everyday', dv: 'legal', workplace: 'legal', public: 'legal', cyber: 'legal', legal_process: 'legal', legal_other: 'legal', scam: 'safety' };

export function parseReminderTime(text: string, now: Date): string | null {
  const t = text.toLowerCase();
  const rel = t.match(/\bin (\d{1,3})\s*(min|minute|minutes|hour|hours|hr|hrs)\b/);
  if (rel) return new Date(now.getTime() + Number(rel[1]) * (rel[2].startsWith('h') ? 3_600_000 : 60_000)).toISOString();
  const at = t.match(/\bat (\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
  if (!at) return null;
  let h = Number(at[1]); const m = Number(at[2] ?? 0);
  if (h > 23 || m > 59) return null;
  if (at[3] === 'pm' && h < 12) h += 12;
  if (at[3] === 'am' && h === 12) h = 0;
  const d = new Date(now); d.setHours(h, m, 0, 0);
  if (/\btomorrow\b/.test(t) || d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d.toISOString();
}

export function createOrchestrator(opts: OrchestratorOptions = {}, initial: OrchestratorState = { brain: newSession(), complaint: null }) {
  const brain = createSakhi(opts, initial.brain);
  let complaint: ComplaintState | null = initial.complaint;
  const now = opts.now ?? Date.now;
  let remindWhat: string | null = initial.remind ?? null; // a reminder still waiting for its time (asked last turn)

  function respond(message: string, more: { attachments?: Attachment[]; onStage?: (e: StageEvent) => void; trusted?: boolean } = {}): OrchestratedReply {
    const stages: StageEvent[] = [];
    const stage = (s: Stage, detail?: string) => { const e = { stage: s, at: now(), detail }; stages.push(e); more.onStage?.(e); };
    stage('understanding');
    const pendingRemind = remindWhat; remindWhat = null;
    let reply = brain.respond(message);
    const lang: Lang = reply.lang;
    // an uncertain voice transcript may show the SOS card but never sends it without a tap
    if (more.trusted === false && reply.sos) reply = { ...reply, sos: { ...reply.sos, auto: false, confirmedByUser: false } };
    const out = (r: Partial<OrchestratedReply> & { agent: AgentName }): OrchestratedReply => {
      const res: OrchestratedReply = { reply, stages, ...r };
      const pending = (res.proposal && res.proposal.confirmation !== 'none') || (res.reply.action?.confirm && !res.reply.action.confirmed) || (res.reply.sos && !res.reply.sos.auto);
      stage(res.scheme?.status === 'abstained' ? 'unable' : pending ? 'awaiting_confirmation' : 'completed');
      return res;
    };

    // 1. emergency: the brain's decision stands, nothing is added
    if (reply.sos || reply.urgency.level === 'now' || reply.intent === 'danger_now' || reply.intent === 'danger_check' || reply.intent === 'crisis') {
      return out({ agent: reply.intent === 'crisis' ? 'safety' : 'emergency' });
    }

    // 2. attachments → document agent
    if (more.attachments?.length) {
      const documents: OrchestratedReply['documents'] = [];
      for (const a of more.attachments) {
        stage(a.kind === 'video' ? 'analysing_video' : a.kind === 'image' ? 'analysing_image' : 'reading_document', a.id);
        const text = a.ocr ? a.ocr.text : (a.frames ?? []).map((f) => f.text).join('\n');
        const engine = a.ocr?.engine ?? a.frames?.[0]?.engine ?? 'none';
        documents.push({ attachmentId: a.id, analysis: analyseDocument({ text, engine, confidence: a.ocr?.confidence }, { uiLang: lang }) });
      }
      const first = documents[0].analysis;
      const label = { scheme_document: { en: 'a scheme document', te: 'పథకం పత్రం', hi: 'योजना का दस्तावेज़' }, police_or_fir: { en: 'a police / FIR document', te: 'పోలీసు / FIR పత్రం', hi: 'पुलिस / FIR दस्तावेज़' }, court_or_legal_notice: { en: 'a court or legal notice', te: 'కోర్టు / న్యాయ నోటీసు', hi: 'अदालत / क़ानूनी नोटिस' }, medical_record: { en: 'a medical record', te: 'వైద్య పత్రం', hi: 'मेडिकल काग़ज़' }, bank_or_payment: { en: 'a bank or payment message', te: 'బ్యాంక్ / చెల్లింపు సందేశం', hi: 'बैंक / भुगतान संदेश' }, message_screenshot: { en: 'a message screenshot', te: 'సందేశ స్క్రీన్‌షాట్', hi: 'मैसेज का स्क्रीनशॉट' }, identity_document: { en: 'an identity document', te: 'గుర్తింపు పత్రం', hi: 'पहचान पत्र' }, other: { en: 'a document', te: 'ఒక పత్రం', hi: 'एक दस्तावेज़' } }[first.docType][lang];
      const head = { en: `This looks like ${label}. I read it on this phone; I cannot tell whether it is genuine.`, te: `ఇది ${label} లాగా ఉంది. దీన్ని ఈ ఫోన్‌లోనే చదివాను; ఇది నిజమైనదో కాదో చెప్పలేను.`, hi: `यह ${label} जैसा लगता है। मैंने इसे इसी फ़ोन पर पढ़ा; यह असली है या नहीं, मैं नहीं बता सकती।` }[lang];
      let text = [head, ...first.warnings.slice(1)].join('\n');
      let scheme: SchemeAnswer | undefined;
      if (first.fields.schemes.length) {
        stage('searching', 'verified scheme records');
        scheme = answerScheme(`${first.fields.schemes[0].name} benefits`, { lang, state: opts.state, now: now() });
        if (scheme.card) text += `\n\n${scheme.text}`;
      }
      if (first.scam) text += { en: `\n\nWarning signs of a scam: ${first.scam.reasons.join(', ')}. Do not share OTPs or pay. Cyber helpline: 1930.`, te: `\n\nమోసం సంకేతాలు: ${first.scam.reasons.join(', ')}. OTP చెప్పవద్దు, డబ్బు చెల్లించవద్దు. సైబర్ హెల్ప్‌లైన్: 1930.`, hi: `\n\nधोखे के संकेत: ${first.scam.reasons.join(', ')}। OTP न बताएँ, पैसे न दें। साइबर हेल्पलाइन: 1930।` }[lang];
      reply = { ...reply, text, speech: forVoice(head, 2), citations: scheme?.card ? [{ id: `scheme:${scheme.card.id}`, cite: scheme.card.name, title: scheme.card.name, link: scheme.card.sourceUrl, verified: scheme.card.verification === 'verified', verifiedOn: scheme.card.verifiedOn ?? undefined }] : [], helplines: first.scam ? ['1930'] : reply.helplines };
      return out({ agent: 'document', documents, scheme });
    }

    // 3. complaint drafting (continues across turns)
    // She can leave the draft at any time: "stop" ends the questions, another question is simply answered. The draft
    // waits; it never swallows what she says next.
    if (complaint && !complaint.paused && complaint.asked && !SKIP.test(message.trim()) && !MAKE_NOW.test(message)) {
      const stop = isStop(message);
      const asksElse = isNewQuestion(message) || NOT_FACT(message) || (MOVED_ON.has(reply.intent) && (everyday(message, lang) != null || message.trim().split(/\s+/).length >= 4) && complaint.asked !== 'what' && complaint.asked !== 'injury');
      if (stop || asksElse) {
        complaint.paused = true;
        if (reply.text) reply = { ...reply, text: `${reply.text}\n\n${PAUSED_NOTE[lang]}` };
      }
    }
    const asksForOne = COMPLAINT_REQ.test(message) && !PROCESS_Q.test(message);
    if (complaint?.paused && (RESUME.test(message) || asksForOne)) {
      complaint.paused = false;
      if (complaint.asked) { const q = questionFor(complaint.asked, lang); reply = { ...reply, text: q, speech: q, action: null, ask: null, citations: [], chips: [] }; return out({ agent: 'document', complaint: { kind: complaint.kind, question: q, field: complaint.asked } }); }
    }
    if ((complaint && !complaint.paused) || (!complaint && asksForOne)) {
      const turns = brain.session().turns;
      if (!complaint) complaint = { kind: KIND_OF(turns.filter((t) => t.role === 'user' && !NOT_FACT(t.text)).map((t) => t.text).join(' ')), asked: null, answers: {}, skipped: [], startTurn: turns.length };
      else if (complaint.asked) {
        if (SKIP.test(message.trim())) complaint.skipped.push(complaint.asked);
        else complaint.answers[complaint.asked] = message.trim();
        complaint.asked = null;
      }
      stage('preparing_document', complaint.kind);
      // facts: everything she said before asking for the draft (not the answers, which are added separately)
      const userTexts = turns.slice(0, complaint.startTurn).filter((t) => t.role === 'user' && !NOT_FACT(t.text)).map((t) => t.text);
      const facts = extractFacts(userTexts);
      const have = [...facts.map((f) => f.field), ...(Object.keys(complaint.answers) as FactField[]), ...complaint.skipped];
      const miss = missingFields(complaint.kind, facts.filter((f) => have.includes(f.field)));
      const next = [...miss.required, ...miss.optional].find((f) => !have.includes(f));
      if (next && !MAKE_NOW.test(message)) {
        complaint.asked = next;
        const q = questionFor(next, lang);
        reply = { ...reply, text: q, speech: q, action: null, ask: null, citations: [], chips: [] };
        return out({ agent: 'document', complaint: { kind: complaint.kind, question: q, field: next } });
      }
      const draft = buildDraft(complaint.kind, facts, complaint.answers, opts.me ?? {}, { lang, now: new Date(now()) });
      const summary = { en: `Here is your draft ${complaint.kind === 'cyber' ? 'cybercrime' : complaint.kind === 'posh' ? 'workplace' : complaint.kind === 'dv' ? 'domestic violence' : 'police'} complaint, built only from what you told me. ${draft.toFill.length ? `Still to fill: ${draft.toFill.join(', ')}.` : ''} Nothing has been sent anywhere. Read it, edit it, then make a PDF if you want.`, te: `మీరు చెప్పిన విషయాలతో మాత్రమే చేసిన ఫిర్యాదు ముసాయిదా ఇది. ${draft.toFill.length ? `ఇంకా నింపాల్సినవి: ${draft.toFill.join(', ')}.` : ''} ఇది ఎక్కడికీ పంపలేదు. చదివి, మార్చి, కావాలంటే PDF చేయండి.`, hi: `यह आपकी शिकायत का मसौदा है, सिर्फ़ आपकी बताई बातों से बना। ${draft.toFill.length ? `अभी भरना है: ${draft.toFill.join(', ')}।` : ''} इसे कहीं भेजा नहीं गया है। पढ़ें, बदलें, फिर चाहें तो PDF बनाएँ।` }[lang];
      reply = { ...reply, text: summary, speech: forVoice(summary, 2), action: null, ask: null, citations: [] };
      const kind = complaint.kind;
      complaint = null;
      return out({ agent: 'document', complaint: { kind, draft }, proposal: { tool: 'generate_complaint_pdf', args: { draft_id: draft.id }, label: REGISTRY.generate_complaint_pdf.label[lang], confirmation: REGISTRY.generate_complaint_pdf.confirmation } });
    }

    // a self-contained everyday reply: drop the library answer's citations, helplines, chips and review note
    const plain = (text: string): SakhiReply => ({ ...reply, text, speech: text, action: null, ask: null, citations: [], helplines: [], chips: [], review: null });

    // 4. reminders
    // the answer to "What time?" ("at 9 pm", "take iron tablet at 9 pm") continues the reminder
    const followUp = pendingRemind !== null && !REMIND.test(message) && parseReminderTime(message, new Date(now())) !== null;
    if (REMIND.test(message) || followUp) {
      const at = parseReminderTime(message, new Date(now()));
      const said = followUp ? message.match(/^(.+?)\s+(?:at|in|tomorrow|every|daily)\b/i)?.[1] : message.match(/(?:remind me|set (?:a )?reminder)\s*(?:to|for|about)?\s+(.+?)(?:\s+(?:at|in|tomorrow|every|daily)\b|[.?!]?$)/i)?.[1];
      const what = (said ?? '').trim() || pendingRemind || 'Reminder';
      if (!at) { remindWhat = what; const q = { en: 'What time should I remind you? For example "at 9 pm" or "in 30 minutes".', te: 'ఏ సమయానికి గుర్తు చేయాలి? ఉదా. "రాత్రి 9కి" లేదా "30 నిమిషాల్లో".', hi: 'कितने बजे याद दिलाऊँ? जैसे "रात 9 बजे" या "30 मिनट में"।' }[lang]; reply = plain(q); return out({ agent: 'everyday' }); }
      const text = { en: `I can remind you: "${what}" at ${new Date(at).toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' })}. Shall I set it?`, te: `"${what}" అని ${new Date(at).toLocaleString('te-IN', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' })}కి గుర్తు చేయనా?`, hi: `"${what}" के लिए ${new Date(at).toLocaleString('hi-IN', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' })} पर याद दिलाऊँ?` }[lang];
      reply = plain(text);
      return out({ agent: 'everyday', proposal: { tool: 'create_reminder', args: { text: what.slice(0, 120), at, repeat: /\b(every day|daily|roju|रोज़)\b/i.test(message) ? 'daily' : 'none' }, label: REGISTRY.create_reminder.label[lang], confirmation: REGISTRY.create_reminder.confirmation } });
    }

    // 5. translation needs a generative provider — say so instead of pretending
    if (TRANSLATE.test(message) && !/\b(what|how)\b.{0,20}\b(say|mean)\b/i.test(message)) {
      const text = { en: 'Translating free text needs Sakhi cloud, which is not switched on in this app. I can answer your questions in Telugu, Hindi or English directly — just ask in the language you want.', te: 'స్వేచ్ఛగా అనువదించడానికి Sakhi క్లౌడ్ కావాలి, అది ఈ యాప్‌లో ఆన్ చేయలేదు. మీ ప్రశ్నలకు తెలుగు, హిందీ లేదా ఇంగ్లీష్‌లో నేరుగా జవాబిస్తాను — కావలసిన భాషలో అడగండి.', hi: 'खुले टेक्स्ट का अनुवाद करने के लिए Sakhi क्लाउड चाहिए, जो इस ऐप में चालू नहीं है। मैं आपके सवालों का जवाब सीधे तेलुगु, हिंदी या अंग्रेज़ी में दे सकती हूँ — जिस भाषा में चाहें उसमें पूछिए।' }[lang];
      reply = plain(text);
      return out({ agent: 'everyday' });
    }

    // 6. schemes: verified record answers replace generic library text when a scheme is named or asked about.
    //    A named scheme also wins over a legal / DV library answer for a plain information question
    //    ("What is the One Stop Centre?") — but never when she describes harm to herself.
    const named = matchSchemes(message).length > 0;
    const schemeTurn = !reply.ask && (SCHEME_INTENTS.has(reply.intent) || (named && (NAMED_OK.has(reply.intent) || (reply.intent === 'dv' && !PERSONAL_HARM.test(message)))));
    // the eligibility questionnaire started for a need no record covers ("a sewing machine"): say so first
    if (reply.ask && reply.intent === 'scheme' && !named && SPECIFIC_NEED.test(message)) {
      stage('searching', 'verified scheme records');
      const lead = { en: "I couldn't find a verified scheme for that in the official sources I have. I don't want to give you an incorrect answer. I can still check the schemes I do have records for:", te: 'దాని కోసం నా దగ్గర ఉన్న అధికారిక మూలాల్లో నిర్ధారించిన పథకం కనుగొనలేకపోయాను. తప్పు సమాధానం ఇవ్వడం ఇష్టం లేదు. నా దగ్గర రికార్డు ఉన్న పథకాలను మాత్రం చూడగలను:', hi: 'मुझे आधिकारिक स्रोतों में इसके लिए कोई पुष्ट योजना नहीं मिली। मैं आपको गलत जवाब नहीं देना चाहती। जिन योजनाओं का रिकॉर्ड मेरे पास है, उन्हें जाँच सकती हूँ:' }[lang];
      reply = { ...reply, text: `${lead}\n\n${reply.text}`, speech: forVoice(lead, 2) };
      return out({ agent: 'scheme', scheme: { status: 'abstained', aspect: 'overview', text: lead, card: null, alternatives: [], confidence: 0, reasons: ['specific need not covered by any record'], detailLang: lang } });
    }
    if (schemeTurn) {
      stage('searching', 'verified scheme records');
      const s = answerScheme(message, { lang, state: opts.state, now: now() });
      if (s.status !== 'not_a_scheme_question') {
        const cites = s.card ? [{ id: `scheme:${s.card.id}`, cite: s.card.name, title: s.card.name, link: s.card.sourceUrl, verified: s.card.verification === 'verified' ? true : s.card.verification, verifiedOn: s.card.verifiedOn ?? undefined }] : [];
        reply = { ...reply, intent: 'scheme', text: s.text, speech: forVoice(s.text.split('\n').slice(0, 2).join(' '), 2), citations: cites, helplines: s.status === 'abstained' && /1930/.test(s.text) ? ['1930'] : reply.helplines };
        return out({ agent: 'scheme', scheme: s });
      }
    }
    if (reply.citations.length || reply.intent === 'legal_other') stage('searching', 'verified library');
    return out({ agent: AGENT_OF_INTENT[reply.intent] ?? 'safety' });
  }

  return {
    respond,
    state: (): OrchestratorState => ({ brain: brain.session(), complaint, remind: remindWhat }),
    reset: () => { brain.reset(); complaint = null; },
  };
}
