// Complaint drafting (v7 document agent). A draft is built ONLY from what she said or typed:
//   1. collect facts from her messages, each kept with the exact words it came from;
//   2. list what is missing for this kind of complaint and ask for it one question at a time;
//   3. keep facts (her words) apart from anything uncertain ("I think", "maybe") — marked as her belief;
//   4. build a structured draft; anything still missing is a visible "[to fill: …]", never a guess;
//   5. render HTML for a PDF on the phone. Nothing is ever submitted from here.
// No names, dates, places, evidence or events are invented. Templates only arrange her words.
import type { Lang } from './lang.ts';

export type ComplaintKind = 'police' | 'cyber' | 'dv' | 'posh' | 'legal_aid';
export type FactField = 'when' | 'where' | 'what' | 'who' | 'evidence' | 'injury' | 'money_lost' | 'platform' | 'account' | 'witness' | 'organisation' | 'relief';
export interface Fact { field: FactField; value: string; quote: string; certainty: 'stated' | 'belief' }

const SENT = /[^.!?।\n]+[.!?।]?/g;
const UNCERTAIN = /\b(i think|maybe|perhaps|probably|not sure|might be|i guess)\b|(అనుకుంటా|ఏమో|शायद|लगता है)/i;
const PATTERNS: { field: FactField; re: RegExp }[] = [
  { field: 'when', re: /\b(yesterday|today|last (night|week|month)|this morning|tonight|on \d{1,2}(st|nd|rd|th)? \w+|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|at \d{1,2}(:\d{2})?\s?(am|pm)|since \w+|every (day|night)|(monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b|(నిన్న|ఈ రోజు|రాత్రి|రోజూ|कल|आज|रात|रोज़|रोज)/i },
  { field: 'where', re: /\b(at|near|in|outside|inside|on)\s+(the\s+)?(bus|train|metro|office|home|house|college|school|market|road|street|station|stop|park|mall|hostel|auto|cab|[A-Z][a-z]+(\s[A-Z][a-z]+)?)\b|(బస్సు|ఆఫీసు|ఇంట్లో|రోడ్డు|बस|दफ़्तर|दफ्तर|घर में|सड़क)/ },
  { field: 'who', re: /\b(my (husband|boss|manager|colleague|neighbour|neighbor|ex|boyfriend|father-in-law|mother-in-law|in-laws|brother-in-law|landlord)|a (man|stranger|group of men)|an unknown (man|person|number)|someone)\b|(భర్త|బాస్|మేనేజర్|అత్తమామ|పతి|बॉस|मैनेजर|ससुराल|अनजान)/i },
  { field: 'what', re: /\b(hit|beat|slapped|pushed|touched|groped|followed|stalked|threatened|abused|harass\w*|blackmail\w*|posted|shared|leaked|morphed|took my|snatched|cheated|scammed|demanded dowry|locked me|called me|messaged me)\b|(కొట్ట|తాక|వెంబడి|బెదిరి|వేధి|मार|छू|पीछा|धमक|परेशान|दहेज)/i },
  { field: 'evidence', re: /\b(screenshots?|photos?|videos?|recordings?|messages?|chats?|call logs?|medical (report|certificate)|cctv|witness(es)?|bills?)\b|(స్క్రీన్‌షాట్|ఫోటో|వీడియో|సందేశ|स्क्रीनशॉट|फ़ोटो|फोटो|वीडियो|मैसेज)/i },
  { field: 'injury', re: /\b(bruise|bleeding|injur\w+|wound|fracture|pain|swollen|burn)\b|(గాయం|రక్తం|चोट|खून)/i },
  { field: 'money_lost', re: /(₹\s?[\d,]+|rs\.?\s?[\d,]+|\b[\d,]+\s?(rupees|rs)\b)/i },
  { field: 'platform', re: /\b(instagram|facebook|whatsapp|telegram|snapchat|youtube|x\.com|twitter|upi|phonepe|paytm|gpay|google pay|sms)\b/i },
  { field: 'account', re: /(@[\w.]{3,30}|https?:\/\/\S+|\b[6-9]\d{9}\b|\b\w+@\w+\b)/ },
  { field: 'witness', re: /\b(my (friend|sister|brother|colleague|mother)\s+(saw|was there|heard)|witness)\b/i },
  { field: 'organisation', re: /\b(at my (office|company|workplace|college)|in (my|our) (office|company|team))\b|\b(company|office|organisation|organization)\b/i },
];

/** Facts she stated, with the sentence each came from. Sentences addressed to Sakhi ("prepare a complaint") are skipped. */
export function extractFacts(messages: string[]): Fact[] {
  const out: Fact[] = [];
  const seen = new Set<string>();
  for (const msg of messages) {
    for (const s of msg.match(SENT) ?? []) {
      const sentence = s.trim();
      if (!sentence || /\b(sakhi|prepare|draft|write|make)\b.{0,30}\b(complaint|fir|letter|pdf)\b/i.test(sentence)) continue;
      for (const { field, re } of PATTERNS) {
        const m = sentence.match(re);
        if (!m) continue;
        // "what" keeps her whole sentence; time and place keep every matching phrase ("Yesterday, at 9 pm")
        const all = field === 'when' || field === 'where' ? [...sentence.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`))].map((x) => x[0].trim()) : [m[0]];
        const value = (field === 'what' ? sentence : [...new Set(all)].join(', ')).trim();
        const k = `${field}|${value.toLowerCase()}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ field, value, quote: sentence, certainty: UNCERTAIN.test(sentence) ? 'belief' : 'stated' });
      }
    }
  }
  return out;
}

const REQUIRED: Record<ComplaintKind, FactField[]> = {
  police: ['what', 'when', 'where', 'who'],
  cyber: ['what', 'when', 'platform', 'account'],
  dv: ['what', 'who', 'when'],
  posh: ['what', 'who', 'when', 'organisation'],
  legal_aid: ['what'],
};
const OPTIONAL: Record<ComplaintKind, FactField[]> = {
  police: ['evidence', 'injury', 'witness'], cyber: ['evidence', 'money_lost'], dv: ['evidence', 'injury', 'relief'], posh: ['evidence', 'witness'], legal_aid: ['who', 'when'],
};
const Q: Record<FactField, Record<Lang, string>> = {
  what: { en: 'In your own words, what happened?', te: 'మీ మాటల్లో, ఏమి జరిగింది?', hi: 'अपने शब्दों में बताइए, क्या हुआ?' },
  when: { en: 'When did it happen (date and roughly what time)? If it keeps happening, since when?', te: 'ఇది ఎప్పుడు జరిగింది (తేదీ, సుమారు సమయం)? పదే పదే జరుగుతుంటే, ఎప్పటి నుంచి?', hi: 'यह कब हुआ (तारीख़ और लगभग समय)? अगर बार-बार होता है, तो कब से?' },
  where: { en: 'Where did it happen (place, area, or bus / route)?', te: 'ఎక్కడ జరిగింది (స్థలం, ప్రాంతం, బస్సు / మార్గం)?', hi: 'यह कहाँ हुआ (जगह, इलाका, या बस / रूट)?' },
  who: { en: 'Who did it? A name if you know it, or how you know them (husband, manager, stranger).', te: 'ఎవరు చేశారు? పేరు తెలిస్తే, లేదా మీకు ఎలా తెలుసు (భర్త, మేనేజర్, అపరిచితుడు).', hi: 'यह किसने किया? नाम पता हो तो, या आप उन्हें कैसे जानती हैं (पति, मैनेजर, अनजान)।' },
  evidence: { en: 'Do you have anything that shows it — screenshots, photos, messages, medical papers? (You can skip.)', te: 'దీనికి ఆధారం ఏమైనా ఉందా — స్క్రీన్‌షాట్లు, ఫోటోలు, సందేశాలు, వైద్య పత్రాలు? (దాటవేయవచ్చు.)', hi: 'क्या कोई सबूत है — स्क्रीनशॉट, फ़ोटो, मैसेज, मेडिकल काग़ज़? (छोड़ सकती हैं।)' },
  injury: { en: 'Were you hurt? (You can skip.)', te: 'మీకు గాయాలయ్యాయా? (దాటవేయవచ్చు.)', hi: 'क्या आपको चोट लगी? (छोड़ सकती हैं।)' },
  money_lost: { en: 'Did you lose money? How much, and the transaction ID if you have it. (You can skip.)', te: 'డబ్బు పోయిందా? ఎంత, లావాదేవీ ID ఉంటే. (దాటవేయవచ్చు.)', hi: 'क्या पैसे गए? कितने, और ट्रांज़ैक्शन ID हो तो। (छोड़ सकती हैं।)' },
  platform: { en: 'Which app or website was it on (Instagram, WhatsApp, UPI…)?', te: 'ఏ యాప్ లేదా వెబ్‌సైట్‌లో (Instagram, WhatsApp, UPI…)?', hi: 'किस ऐप या वेबसाइट पर (Instagram, WhatsApp, UPI…)?' },
  account: { en: 'The account, number or link of the person (if you have it).', te: 'ఆ వ్యక్తి ఖాతా, నంబర్ లేదా లింక్ (ఉంటే).', hi: 'उस व्यक्ति का अकाउंट, नंबर या लिंक (अगर है)।' },
  witness: { en: 'Did anyone see or hear it? (You can skip.)', te: 'ఎవరైనా చూశారా లేదా విన్నారా? (దాటవేయవచ్చు.)', hi: 'क्या किसी ने देखा या सुना? (छोड़ सकती हैं।)' },
  organisation: { en: 'Which organisation or workplace is this?', te: 'ఇది ఏ సంస్థ లేదా పని ప్రదేశం?', hi: 'यह कौन-सी संस्था या कार्यस्थल है?' },
  relief: { en: 'What do you want — protection, to stay in the home, money for expenses, custody of children? (You can skip.)', te: 'మీకు ఏమి కావాలి — రక్షణ, ఇంట్లో ఉండటం, ఖర్చుల డబ్బు, పిల్లల సంరక్షణ? (దాటవేయవచ్చు.)', hi: 'आप क्या चाहती हैं — सुरक्षा, घर में रहना, ख़र्च का पैसा, बच्चों की कस्टडी? (छोड़ सकती हैं।)' },
};
export function missingFields(kind: ComplaintKind, facts: Fact[]): { required: FactField[]; optional: FactField[] } {
  const have = new Set(facts.map((f) => f.field));
  return { required: REQUIRED[kind].filter((f) => !have.has(f)), optional: OPTIONAL[kind].filter((f) => !have.has(f)) };
}
export const questionFor = (field: FactField, lang: Lang) => Q[field][lang];

export interface Complainant { name?: string; phone?: string; address?: string }
export interface ComplaintDraft {
  id: string; kind: ComplaintKind; lang: Lang; to: string; subject: string; createdAt: string;
  sections: { heading: string; lines: string[] }[];
  toFill: string[]; facts: Fact[]; disclaimer: string; submitted: false;
}
const TO: Record<ComplaintKind, string> = {
  police: 'The Station House Officer, [to fill: police station name]',
  cyber: 'National Cyber Crime Reporting Portal (cybercrime.gov.in) / Cyber Crime Police Station, [to fill: district]',
  dv: 'The Protection Officer / Magistrate, [to fill: district] (Protection of Women from Domestic Violence Act, 2005)',
  posh: 'The Presiding Officer, Internal Committee, [to fill: organisation]',
  legal_aid: 'The Secretary, District Legal Services Authority, [to fill: district]',
};
const SUBJECT: Record<ComplaintKind, string> = {
  police: 'Complaint regarding the incident described below',
  cyber: 'Complaint regarding online harassment / cyber fraud',
  dv: 'Application regarding domestic violence',
  posh: 'Complaint of sexual harassment at the workplace',
  legal_aid: 'Request for free legal aid',
};
const HEAD: Record<FactField, string> = { what: 'What happened', when: 'When', where: 'Where', who: 'Person(s) responsible', evidence: 'Evidence I have', injury: 'Injuries', money_lost: 'Money lost', platform: 'App / website', account: 'Account / number / link', witness: 'Witnesses', organisation: 'Organisation', relief: 'What I am asking for' };

/** Build the draft. `answers` are her replies to the missing-field questions (field → her words, or 'skip'). */
export function buildDraft(kind: ComplaintKind, facts: Fact[], answers: Partial<Record<FactField, string>>, me: Complainant, opts: { lang?: Lang; now?: Date; id?: string } = {}): ComplaintDraft {
  const lang = opts.lang ?? 'en';
  const now = opts.now ?? new Date();
  const all: Fact[] = [...facts];
  for (const [field, value] of Object.entries(answers) as [FactField, string][]) {
    if (value && value.trim().toLowerCase() !== 'skip') all.push({ field, value: value.trim(), quote: value.trim(), certainty: UNCERTAIN.test(value) ? 'belief' : 'stated' });
  }
  const toFill: string[] = [];
  const fill = (what: string) => { toFill.push(what); return `[to fill: ${what}]`; };
  const by = (f: FactField) => all.filter((x) => x.field === f);
  const sections: ComplaintDraft['sections'] = [];
  sections.push({ heading: 'Complainant', lines: [`Name: ${me.name?.trim() || fill('your full name')}`, `Phone: ${me.phone?.trim() || fill('your phone number')}`, `Address: ${me.address?.trim() || fill('your address')}`] });
  for (const f of [...REQUIRED[kind], ...OPTIONAL[kind]]) {
    const items = by(f);
    if (!items.length) { if (REQUIRED[kind].includes(f)) sections.push({ heading: HEAD[f], lines: [fill(HEAD[f].toLowerCase())] }); continue; }
    sections.push({ heading: HEAD[f], lines: items.map((x) => (x.certainty === 'belief' ? `(As I believe) ${x.value}` : x.value)) });
  }
  sections.push({ heading: 'Request', lines: [kind === 'legal_aid' ? 'I request free legal aid and advice.' : kind === 'dv' ? 'I request help under the Protection of Women from Domestic Violence Act, 2005.' : 'I request that this complaint be registered and acted upon, and that I be given a copy / acknowledgement.'] });
  sections.push({ heading: 'Declaration', lines: ['The facts above are true to the best of my knowledge.', `Date: ${now.toISOString().slice(0, 10)}`, 'Signature: ____________________'] });
  return {
    id: opts.id ?? `cd_${now.getTime().toString(36)}`, kind, lang, to: TO[kind], subject: SUBJECT[kind], createdAt: now.toISOString(),
    sections, toFill: [...new Set(toFill), ...(TO[kind].includes('[to fill') ? [TO[kind].match(/\[to fill: ([^\]]+)\]/)![1]] : [])], facts: all,
    disclaimer: 'Draft prepared with Sakhi from what you told it. It has NOT been submitted anywhere. Read every line and change anything that is not exactly right before you sign or file it.',
    submitted: false,
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** HTML for expo-print / the browser. [to fill] parts are highlighted so she sees what is missing. */
export function draftToHtml(d: ComplaintDraft): string {
  const mark = (s: string) => esc(s).replace(/\[to fill: ([^\]]+)\]/g, '<span class="fill">[to fill: $1]</span>');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:-apple-system,'Noto Sans','Noto Sans Telugu','Noto Sans Devanagari',sans-serif;color:#2b1a2e;margin:36px;font-size:13px;line-height:1.5}
h1{font-size:17px;margin:0 0 4px} .meta{color:#6e5a72;font-size:11px} h2{font-size:13px;margin:16px 0 4px;color:#c2185b}
.fill{background:#fce4ee;color:#c2185b;font-weight:600;padding:0 3px} .note{margin-top:24px;padding:10px;border:1px solid #e3d3de;border-radius:6px;font-size:11px;color:#6e5a72}
</style></head><body>
<p>To,<br>${mark(d.to)}</p><h1>Subject: ${esc(d.subject)}</h1><p class="meta">Draft ${esc(d.id)} · ${esc(d.createdAt.slice(0, 10))} · not submitted</p>
${d.sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.lines.map((l) => `<div>${mark(l)}</div>`).join('')}`).join('\n')}
<div class="note">${esc(d.disclaimer)}</div></body></html>`;
}
