// When did it happen? The urgency rules (urgency.ts) fire on danger WORDS; this module reads the TIME FRAME
// those words sit in, so that telling the story of an old incident does not start an emergency.
//
//   "a man followed me yesterday, help me write a complaint"  → past    → complaint flow, no SOS
//   "a man is following me right now"                         → present → emergency workflow
//   "what should I do if a man follows me at night?"           → future  → library answer, no SOS
//   "I think someone is following me"                          → hedged  → ask "are you in danger right now?"
//   "he beat me yesterday and he is outside now"               → present → PRESENT WINS over the past marker
//
// Safety rules this module is built around:
//   1. PRESENT ALWAYS WINS. If anything in the message says "now", the frame is present, whatever else it says.
//      A past marker can never suppress a live cry for help.
//   2. NO MARKER = NO OPINION. With no time word at all the frame is 'unknown' and urgency.ts keeps its
//      existing behaviour unchanged. This module only ever acts on evidence it can point at.
//   3. It returns a reading, never a decision. urgency.ts decides what to do with it.
import { normText } from '../models/featurize.ts';

export type TimeFrame = 'past' | 'present' | 'future' | 'unknown';
export interface TenseRead {
  frame: TimeFrame;
  /** she is guessing, not reporting: "I think", "maybe", "it feels like" */
  hedged: boolean;
  /** the time words that decided it, for the trace / audit line */
  markers: string[];
}

/** "Right now" in every form we accept. Any one of these makes the frame present, rule 1 above. */
const PRESENT: [RegExp, string][] = [
  [/\b(right now|just now|at this moment|as i (type|write|speak)|this (very )?(minute|second))\b/i, 'right now'],
  [/\b(currently|presently)\b/i, 'currently'],
  [/\b(is|are|am)\s+(still\s+)?(following|chasing|coming|banging|knocking|standing|waiting|shouting|hitting|beating|dragging|grabbing|forcing|breaking)\b/i, 'is …ing'],
  [/\b(i am|i'?m|we are|we'?re)\s+(being|getting)\s+\w+/i, 'I am being …'],
  [/\b(he|she|they|someone|somebody)\s+(is|are)\s+(here|outside|inside|at (the|my) (door|gate|window)|in (the|my) (room|house))\b/i, 'is here'],
  [/\b(abhi|abhi abhi|ippudu|ippude|ikkada|yahan|idhar)\b/i, 'abhi / ippudu'],
  [/(ఇప్పుడు|ఇప్పుడే|ఇక్కడ|अभी|अभी अभी|यहाँ|यहां|इधर)/, 'ఇప్పుడు / अभी'],
  [/(తున్నాడు|తున్నారు|తున్నాడు|స్తున్నాడు|స్తున్నారు|వస్తున్నాడు)/, 'Telugu present continuous'],
  [/(रहा है|रहे हैं|रही है|रहा हूँ|रही हूं)/, 'Hindi present continuous'],
  [/\b(kar raha hai|kar rahe hain|kar rahi hai|aa raha hai|aa rahe hain|peeche aa raha)\b/i, 'kar raha hai'],
  [/\b(chestunnadu|chestunnaru|vastunnadu|vastunnaru|unnadu|unnaru|venakale vastunnadu)\b/i, 'chestunnadu'],
];

/** Already happened. Only consulted when nothing above matched. */
const PAST: [RegExp, string][] = [
  [/\b(yesterday|last night|last evening|last week|last month|last year|the other day|day before yesterday)\b/i, 'yesterday / last …'],
  [/\b(a|one|two|three|four|five|six|\d+)\s+(minutes?|hours?|days?|weeks?|months?|years?)\s+(ago|back|earlier)\b/i, 'N … ago'],
  [/\b(ago|previously|formerly|back then|at that time|in the past|happened before|used to)\b/i, 'ago / in the past'],
  [/\b(on|last)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i, 'on <weekday>'],
  [/\b(it|this|that|the incident|everything)\s+(happened|occurred|took place)\b/i, 'it happened'],
  [/\b(had|has)\s+(been\s+)?(followed|chased|attacked|beaten|hit|threatened|grabbed|locked|harassed|touched|molested)\b/i, 'had been …'],
  [/\b(was|were)\s+(being\s+)?(followed|chased|attacked|beaten|hit|threatened|grabbed|locked|harassed|touched|molested|stalking|following)\b/i, 'was …ed'],
  // NOTE: bare "gaya" / "gayi" is a perfective auxiliary, NOT a time word — "ghus gaya hai" means "has
  // entered", a live intrusion. Only the pluperfect ("gaya tha", "hua tha") marks past time. Do not add back.
  [/\b(kal|parson|pichle|pichhle|pehle|us din)\b|\b(gaya|gayi|hua|hui|aaya|aayi)\s+th[aiey]\b/i, 'kal / pichle'],
  [/\b(ninna|monna|gatha|gatamlo|aa roju|appudu|nenu ninna)\b/i, 'ninna / gatha'],
  [/(నిన్న|మొన్న|గత|గతంలో|ఆ రోజు|అప్పుడు|జరిగింది)/, 'నిన్న / జరిగింది'],
  [/(कल|परसों|पिछले|पिछली|उस दिन|तब|हुआ था|हुई थी|किया था|गया था)/, 'कल / हुआ था'],
];

/** Hasn't happened: a question about what to do, a hypothetical, a fear about later. */
const FUTURE: [RegExp, string][] = [
  [/\b(what (if|should i do if|happens if)|in case|suppose|supposing|imagine|hypothetical(ly)?|for example|e\.?g\.?)\b/i, 'what if / suppose'],
  [/^\s*if\b|\bif\s+(a|an|some|any|my|the|he|she|they|someone|somebody)\b.{0,60}\b(what|how|should|would|can|do i)\b/i, 'if …'],
  [/\b(tomorrow|tonight i will|next week|next month|later|afterwards|someday|one day)\b/i, 'tomorrow / later'],
  [/\b(will|would|might|may|could)\s+(he|she|they|someone|somebody|a man|men)\b/i, 'will he …'],
  [/\b(i am|i'?m)\s+(afraid|scared|worried)\s+(that\s+)?(he|she|they|someone|somebody)\s+(will|might|may|could|is going to)\b/i, 'afraid that he will'],
  [/\b(agar|yadi|agar koi|kya karu agar|kal hoga)\b/i, 'agar / yadi'],
  [/\b(okavela|repu|elaa cheyali|emi cheyali)\b/i, 'okavela / repu'],
  [/(ఒకవేళ|రేపు|ఉంటే ఏమి|ఉంటే ఏం)/, 'ఒకవేళ / రేపు'],
  [/(अगर|यदि|कल होगा|तो क्या करूँ|तो क्या करूं)/, 'अगर / यदि'],
];

/** She is guessing. Not a frame of its own — a present guess still needs the "are you in danger now?" question. */
const HEDGE: [RegExp, string][] = [
  [/\b(i think|i guess|it seems|seems like|looks like|maybe|may be|might be|probably|possibly|not sure|i'?m not sure|could be|i wonder)\b/i, 'I think / maybe'],
  [/\b(shayad|shaayad|mujhe lagta hai|aisa lagta hai)\b/i, 'shayad'],
  [/\b(emo|aa laaga undi|anumanam ga undi)\b/i, 'emo / anumanam'],
  [/(शायद|ऐसा लगता|मुझे लगता)/, 'शायद'],
  [/(అనుమానం|ఏమో)/, 'అనుమానం'],
];
// Deliberately NOT hedges: "डर लग रहा है", "dar lag raha hai" and "bhayam anipistundi" all mean "I FEEL
// AFRAID" — a statement of fear, not of uncertainty. Matching them turned "someone is following me, I am
// scared" into a clarifying question instead of an SOS. "i feel" / "it feels like" are out for the same
// reason ("I feel scared"). A missed hedge only costs the clarifying question; a false hedge costs an SOS.

/** "he's coming" must read the same as "he is coming", or a live threat looks like no threat at all. */
const CONTRACTIONS: [RegExp, string][] = [
  [/\b(he|she|it|that|there|who)'s\b/gi, '$1 is'],
  [/\b(they|we|you)'re\b/gi, '$1 are'],
  [/\bi'm\b/gi, 'i am'],
  [/\b(he|she|they|we|you|i)'ll\b/gi, '$1 will'],
  [/\b(he|she|they|we|you|i)'d\b/gi, '$1 would'],
  [/\b(is|are|was|were|has|have|had|do|does|did|can|could|would|should|wo|ai)n'?t\b/gi, '$1 not'],
];
/** iOS smart punctuation sends a curly apostrophe; normalise it before anything else looks at the text. */
export const expandContractions = (s: string): string =>
  CONTRACTIONS.reduce((t, [re, w]) => t.replace(re, w), s.replace(/[\u2018\u2019\u02bc]/g, "'"));

/** "What should I do if someone is following me?": the danger sits inside an if-question, and nothing says now or here. */
const IF_QUESTION = /\bwhat (should|can|do|must|would|shall) (i|we|you|one) do (if|when)\b|\bwhat (if|happens if)\b|\bwhat to do (if|when)\b|\b(if|when)\b.{3,70}\bwhat (should|can|do|shall|must) (i|we) do\b|\bhow (can|do|should) (i|we) .{3,40}\b(if|when)\b|(ఒకవేళ|अगर|यदि)|\b(okavela|agar|yadi)\b/i;
const REALLY_NOW = /\b(now|right now|just now|still|here|outside|behind me|near me|help( me)?|please|scared|afraid|ippudu|ippude|ikkada|abhi|yahan)\b|(ఇప్పుడు|ఇప్పుడే|ఇక్కడ|వెనక|अभी|यहाँ|यहां|पीछे|डर|భయం)/i;
/** Present-tense words inside a question about a case. urgency.ts then asks "are you in danger now?" instead of starting
 *  the countdown: she may be asking in general, or she may mean this minute, and one question tells them apart. */
export const asksAboutACase = (raw: string): boolean => IF_QUESTION.test(raw) && !REALLY_NOW.test(raw);

const hits = (table: [RegExp, string][], raw: string): string[] => table.filter(([re]) => re.test(raw)).map(([, name]) => name);

/**
 * Read the time frame of a message. `raw` is the message as she typed it (not normalised): the patterns need
 * the original spacing and scripts.
 */
export function readTense(text: string): TenseRead {
  const raw = expandContractions(String(text || ''));
  if (!normText(raw)) return { frame: 'unknown', hedged: false, markers: [] };
  const hedged = HEDGE.some(([re]) => re.test(raw));

  // Rule 1: present always wins.
  const now = hits(PRESENT, raw);
  if (now.length) return { frame: 'present', hedged, markers: now };

  const future = hits(FUTURE, raw);
  const past = hits(PAST, raw);
  // A hypothetical wins over a past marker: "what should I do if he follows me like last time".
  if (future.length) return { frame: 'future', hedged, markers: future };
  if (past.length) return { frame: 'past', hedged, markers: past };
  // Rule 2: no time word at all → no opinion.
  return { frame: 'unknown', hedged, markers: [] };
}

/** She is asking for help writing something up, not reporting a live emergency. */
export const ASKS_FOR_DOCUMENT = /\b(prepare|draft|write|make|create|file|help me with|how do i file)\b.{0,40}\b(complaint|fir|police complaint|cyber ?complaint|report|letter|application|case|statement)\b|\b(police complaint|file an fir|file a case)\b|(ఫిర్యాదు.{0,15}(రాయ|తయారు|సిద్ధం|చేయ)|शिकायत.{0,15}(लिख|बना|तैयार|दर्ज))/i;
