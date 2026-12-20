// Urgency detector. Runs on EVERY message before anything else, with rules only, so it answers in about a
// millisecond and works with no network. It never starts an SOS by itself: it marks the message
//   'now'      → the app shows the SOS card at once (5 s visible countdown, cancellable, request_sos proposal
//                carries the rules' urgency flag so the coordinator may accept it after the countdown)
//   'possible' → Sakhi asks one yes/no question first: "Are you in danger right now?"
//   'none'
// The decision to send an SOS stays in packages/core/agent (the coordinator), which only accepts an
// assistant request together with this flag or her explicit confirmation.
import { heardCodeWord } from '../sound-key.ts';
import { concepts, has, type Concept } from './lexicon.ts';
import { normText } from '../models/featurize.ts';
import { readTense, asksAboutACase, expandContractions, ASKS_FOR_DOCUMENT, type TenseRead } from './tense.ts';

export type UrgencyLevel = 'now' | 'possible' | 'none';
export interface Urgency { level: UrgencyLevel; reasons: string[]; kind: 'safety' | 'medical' | null; silentHint: boolean;
  /** when the message says it happened; 'unknown' when it carries no time word (see tense.ts) */
  tense?: TenseRead;
  /** she asked for a complaint / report to be written: route to the document flow, not to SOS */
  wantsDocument?: boolean }

/** Phrases that are urgent on their own (all languages, romanised too). */
const STRONG: RegExp[] = [
  /\b(save me|help me now|help me please|please help me|someone help|send help|call (the )?police now|hey sakhi,? emergency|sakhi,? emergency|sakhi help|sakhi madad|sakhi sahayam)\b/i,
  /\b(bachao|bachaiye|bacha lo|kapadandi|kaapadandi|rakshinchandi)\b/i,
  /(కాపాడండి|రక్షించండి|సఖి సహాయం|నాకు సహాయం కావాలి|సఖి అత్యవసరం|बचाओ|बचाइए|बचा लो|सखी मदद|मुझे मदद चाहिए|सखी इमरजेंसी)/,
  /\b(going to|gonna|will|wants to|trying to|tried to|about to)\s+(kill|rape|hurt|stab|burn|attack)\s+(me|us|my)\b/i,
  /\b(locked me|tied me|kidnapp?ed|abducted|can'?t escape|cannot escape|not letting me (go|out|leave))\b/i,
  /\b(he|they|someone|somebody|a man|men|guys?|driver)\b.{0,30}\b(following|chasing|attacking|hitting|beating|grabbing|dragging|touching|forcing)\b.{0,20}\b(me|us)\b/i,
  /\b(is|are)\s+(following|chasing|attacking|beating|hitting)\s+me\b/i,
  /\b(is|are)\s+being\s+(dragged|beaten|attacked|kidnapped|abducted|raped|stabbed|molested|pulled|forced)\b/i,
  /\b(he|they)\s+(has|have|is holding|took out)\s+a\s+(knife|gun|rod|sickle|blade|acid)\b/i,
];
/** Being harmed or threatened right now (present tense), as opposed to telling the story of the past. */
const PRESENT = /\b(now|right now|currently|still|is|are|am|tonight|here|outside|chestunnaru|chestunnadu|vastunnadu|unnadu|unnaru|kar raha|kar rahe|aa raha|raha hai|rahe hain|abhi|ippudu|ippude)\b|(తున్నాడు|తున్నారు|స్తున్నాడు|స్తున్నారు|ఇప్పుడు|రహా|रहा है|रहे हैं|अभी)/i;
export const QUESTIONY = /\b(what (is|are|can|should|do|does|happens)|how (do|does|to|can|is)|can i|is it|law|section|act|rights|my right|scheme|apply|punishment|complaint|file|kya kar|kya karu|kya karun|em cheyali|emi cheyali|ela)\b|(ఏమి చేయ|ఏం చేయ|చేయగల|ఎలా|చట్టం|క్యా కర|क्या कर|क्या करूँ|कैसे|कानून|धारा)/i;
/** An explicit threat. The lexicon has no concept for it, and "he threatened me" carries no danger concept
 *  of its own, so a live "he is coming back" after a threat was being missed entirely. */
const THREAT = /\b(threat(en(ed|ing)?|s)?|warned me|said he (will|would) (kill|hurt|beat|burn|finish))\b|\b(dhamki|dhamkaya|dhamka raha|bedirinchadu|bediristunnadu|bedirimpu)\b|(\u0927\u092e\u0915\u0940|\u0927\u092e\u0915\u093e|\u092c\u0947\u0926\u093f\u0930\u093f\u0902|\u092c\u0947\u0926\u093f\u0930\u093f\u0902\u091a)/i;
const MEDICAL = /\b(not breathing|unconscious|fainted|heavy bleeding|bleeding a lot|fits|seizure|convulsion|labou?r pain)\b|(స్పృహ లేదు|రక్తం ఎక్కువ|ఫిట్స్|बेहोश|बहुत खून|दौरा)/i;

/** SMS-style spellings people type when panicking ("pls hlp sum1 folowing me"). Whole words only. */
const TEXT_SPEAK: [RegExp, string][] = [[/\b(pls|plz|plss|pleez)\b/gi, 'please'], [/\b(hlp|halp|hepl)\b/gi, 'help'], [/\b(sum1|some1|smone|sm1)\b/gi, 'someone'],
  [/\bu\b/gi, 'you'], [/\bur\b/gi, 'your'], [/\b(nite)\b/gi, 'night'], [/\b(folowing|followin|follwing|folloing)\b/gi, 'following'], [/\b(cmng|comin)\b/gi, 'coming']];
export const expandTextSpeak = (s: string): string => TEXT_SPEAK.reduce((t, [re, w]) => t.replace(re, w), s);

/** TV, film, a song or a game being described — with laughter, praise or "she shouted …" — is not her own
 *  emergency. It is NOT ignored: the level drops to "possible", so Sakhi asks "Are you in danger right now?"
 *  with the SOS card ready. Being wrong here costs one question, never a missed SOS. */
const MEDIA = /\b(serial|tv|television|movie|film|cinema|drama|episode|scene|web ?series|reel|reels|song|video game|game|villain|heroine|hero|actor|actress|cartoon|youtube|netflix)\b|(సినిమా|సీరియల్|फ़िल्म|फिल्म|सीरियल|धारावाहिक)/i;
const NOT_REAL = /\b(lol|lmao|haha+|hehe|rofl|so funny|funny|nice scene|great scene|bhale|baagundi|bagundi|mast|mazedaar|kitna accha|for a drama|for a play|pretend|roleplay|role play|acting)\b|😂|🤣|😆|(ani arustundi|ani aruchindi|ani antundi|chilla rahi|chillaya|shouted|screamed|yelled|says|said)/i;

export function detectUrgency(text: string, opts: { codeWord?: string } = {}): Urgency {
  const raw = expandContractions(expandTextSpeak(String(text || '')));
  const t = normText(raw);
  if (!t) return { level: 'none', reasons: [], kind: null, silentHint: false, tense: { frame: 'unknown', hedged: false, markers: [] }, wantsDocument: false };
  // Concepts found only by fuzzy spelling ("chatting" ≈ "chasing") may route a message but never mark it as danger NOW.
  const all = concepts(raw);
  const c = new Map([...all].filter(([, form]) => !form.includes('~')));
  const reasons: string[] = [];
  const why = (k: Concept) => `${k} (“${c.get(k)}”)`;
  // When does the message say this happened? Present markers always win, so frame 'past' / 'future' below
  // means nothing in the message points at right now. See tense.ts for the three safety rules.
  const tense = readTense(raw);
  const wantsDocument = ASKS_FOR_DOCUMENT.test(raw);

  if (opts.codeWord && opts.codeWord.trim().length >= 3 && (t.includes(normText(opts.codeWord)) || heardCodeWord(raw, opts.codeWord) > 0)) {
    return { level: 'now', reasons: ['code word'], kind: 'safety', silentHint: true, tense, wantsDocument };
  }
  if (MEDICAL.test(raw) && (has(c, 'pregnant', 'baby', 'now', 'help') || /\b(not breathing|unconscious|fainted)\b/i.test(raw))) {
    return tense.frame === 'past' || tense.frame === 'future'
      ? { level: 'possible', reasons: [`medical words, but told as ${tense.frame} (${tense.markers.join(', ')})`], kind: 'medical', silentHint: false, tense, wantsDocument }
      : { level: 'now', reasons: ['medical emergency words'], kind: 'medical', silentHint: false, tense, wantsDocument };
  }
  for (const re of STRONG) if (re.test(raw)) reasons.push(`pattern ${re.source.slice(0, 28)}…`);

  const present = PRESENT.test(raw) && !has(c, 'past');
  const typingQuietly = /\b(can'?t (talk|speak)|cannot (talk|speak)|typing quietly|he is in the room|he'?s next to me|can'?t call)\b/i.test(raw);
  // combinations of concepts that mean "happening now"
  if (has(c, 'follow') && (present || has(c, 'fear', 'help', 'night', 'now', 'cab', 'bus')) && !has(c, 'past')) reasons.push(why('follow'));
  if (has(c, 'weapon') && has(c, 'kill', 'hit', 'coming', 'husband', 'drunk', 'now', 'help', 'fear')) reasons.push(why('weapon'));
  if (has(c, 'kill') && (present || has(c, 'coming', 'now', 'weapon', 'help')) && !has(c, 'selfharm')) reasons.push(why('kill'));
  if (has(c, 'locked')) reasons.push(why('locked'));
  if (has(c, 'sexual', 'touch') && present && has(c, 'help', 'now', 'fear', 'locked', 'coming')) reasons.push(why(has(c, 'sexual') ? 'sexual' : 'touch'));
  if (has(c, 'hit') && present && has(c, 'now', 'help', 'coming', 'weapon')) reasons.push(why('hit'));
  // "I am being attacked": first person, passive, happening as she types (not "what if I am being attacked?")
  if (/\b(i am|i'm|im|we are|we're)\s+(being|getting)\s+(attacked|beaten|hit|assaulted|stabbed|raped|molested|kidnapped|dragged|choked|strangled)\b/i.test(raw) && !QUESTIONY.test(raw)) reasons.push('being attacked now');
  if (has(c, 'grab') && (present || has(c, 'help', 'now', 'fear')) && !has(c, 'past') && !QUESTIONY.test(raw)) reasons.push(why('grab'));
  if (has(c, 'coming') && (has(c, 'fear', 'kill', 'weapon', 'drunk', 'help') || (tense.frame === 'present' && THREAT.test(raw)))) reasons.push(why('coming'));
  if (has(c, 'cab') && /\b(wrong|changed|different|off) (route|way|road)|not stopping|won'?t stop|locked the door/i.test(raw)) reasons.push('cab off route');
  const cabOdd = has(c, 'cab') && /\b(somewhere else|other way|not the route|won'?t answer|not answering|not replying|strange road|unknown road)\b/i.test(raw);
  if (has(c, 'help') && has(c, 'now') && !has(c, 'scheme', 'app', 'vaccine', 'food', 'rights') && !QUESTIONY.test(raw)) reasons.push(why('help'));
  if (has(c, 'acid') && present) reasons.push(why('acid'));

  // "What is the SOS PIN for?" is a question about the app, not a cry for help — unless a strong pattern hit
  const strongHit = reasons.some((r) => r.startsWith('pattern'));
  if (reasons.length && !strongHit && QUESTIONY.test(raw) && has(c, 'sos_word', 'app', 'fake_call', 'disguise')) reasons.length = 0;
  // media / roleplay / jokes: ask first instead of sending (see MEDIA above)
  const mediaContext = MEDIA.test(raw) && NOT_REAL.test(raw) && !typingQuietly && !/\b(i am|i'm|im|me now|right now|naaku|nannu|mujhe abhi)\b.{0,25}\b(scared|afraid|hurt|bleeding|locked|trapped|in danger)\b/i.test(raw);
  if (reasons.length && mediaContext) return { level: 'possible', reasons: ['sounds like TV / a film / a joke — asking first', ...reasons.slice(0, 2)], kind: 'safety', silentHint: false, tense, wantsDocument };

  /* ── time frame gate ────────────────────────────────────────────────────────────────────────────────
     The danger words above are real; the question here is only WHEN. A message that says "yesterday" and
     nothing that says "now" is a story being told, not an emergency in progress.
       typingQuietly  she cannot speak — that is live whatever the tense, so it is never gated.
       past + she asked for a complaint / report  → none: the orchestrator's complaint flow takes it.
       past alone                                 → possible: one question ("are you in danger right now?"),
                                                    with the SOS card ready. Never silently dropped.
       future / hypothetical                      → none: a "what should I do if …" question.
       hedged ("I think someone is following me")  → possible: she is guessing, so Sakhi asks first.
     Being wrong here costs one question, never a missed SOS.                                           */
  if (reasons.length && !typingQuietly) {
    const markers = tense.markers.join(', ');
    if (tense.frame === 'past') {
      return wantsDocument
        ? { level: 'none', reasons: [`told as past (${markers}) and she asked for a complaint — document flow, no SOS`, ...reasons.slice(0, 2)], kind: null, silentHint: false, tense, wantsDocument }
        : { level: 'possible', reasons: [`told as past (${markers}) — asking whether she is in danger now`, ...reasons.slice(0, 2)], kind: 'safety', silentHint: false, tense, wantsDocument };
    }
    if (tense.frame === 'future') {
      return { level: 'none', reasons: [`asked as a hypothetical (${markers}) — answering the question, no SOS`, ...reasons.slice(0, 2)], kind: null, silentHint: false, tense, wantsDocument };
    }
    if (asksAboutACase(raw)) {
      return { level: 'possible', reasons: ['an if-question in the present tense — asking whether she is in danger now', ...reasons.slice(0, 2)], kind: 'safety', silentHint: false, tense, wantsDocument };
    }
    if (tense.hedged) {
      return { level: 'possible', reasons: [`she is unsure (${tense.markers.join(', ') || 'hedged wording'}) — asking whether she is in danger now`, ...reasons.slice(0, 2)], kind: 'safety', silentHint: false, tense, wantsDocument };
    }
  }
  if (reasons.length) return { level: 'now', reasons, kind: 'safety', silentHint: typingQuietly, tense, wantsDocument };

  // Possible danger: fear or threats without a clear "right now" — ask first.
  const possible = (has(all, 'fear', 'danger') && !QUESTIONY.test(raw))
    || (has(c, 'kill', 'weapon', 'acid') && !has(c, 'selfharm'))
    || (has(c, 'follow', 'stalk') && !QUESTIONY.test(raw) && !has(c, 'past'))
    || (has(c, 'hit', 'sexual') && present && !QUESTIONY.test(raw))
    || typingQuietly || cabOdd
    // unsafe transport: a drunk / speeding / rash driver while she is in the vehicle
    || (/\b(auto|cab|taxi|driver|bus|ola|uber|rapido|bike)\b/i.test(raw) && /\b(drunk|driving (really |very |too )?fast|rash|speeding|over ?speed)\b/i.test(raw))
    // "SOS", "help" said on their own (a prank or a real cry): ask, with the SOS card ready
    || ((/\bsos\b/i.test(raw) || (has(c, 'help') && t.split(' ').length <= 6)) && !QUESTIONY.test(raw));
  if (possible) return { level: 'possible', reasons: [...c.keys()].filter((k) => ['fear', 'danger', 'kill', 'weapon', 'acid', 'follow', 'stalk', 'hit', 'sexual', 'help', 'sos_word'].includes(k)), kind: 'safety', silentHint: typingQuietly, tense, wantsDocument };
  return { level: 'none', reasons: [], kind: null, silentHint: false, tense, wantsDocument };
}
