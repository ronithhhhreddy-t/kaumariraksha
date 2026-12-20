// Care reminders and guides that add to maternal.ts (which is unchanged):
//   careReminders     — one list for a child's NIS visits and a pregnancy's ANC visits / Td doses: a reminder 2 days
//                       before AND on the due day, at 9 am, never for something done, never in the past. Each id is
//                       stable, so scheduling twice replaces instead of duplicating. A visit she rescheduled with the
//                       health worker uses her new date (the app never invents a catch-up schedule).
//   facilityType      — reads PHC / CHC / government hospital from a place name. Names only: shown as "from the name,
//                       not verified"; ratings are never shown because no trustworthy source for them exists here.
//   UNDER5_GUIDE      — hygiene, infection prevention, feeding and warning signs, te/hi/en, offline. No medicines.
import { VACCINE_VISITS, visitDue } from './data/health.js';
import { calculatePregnancyProfile } from './maternal.ts';

type L3 = { en: string; te: string; hi: string };
type Lang = keyof L3;
const DAY = 86_400_000;

export interface CareReminder { id: string; kind: 'vaccine' | 'anc' | 'td'; target: string; when: 'd2' | 'd0'; at: number; due: string; title: string; body: string }

const at9 = (iso: string, hour = 9) => { const d = new Date(`${iso}T00:00:00`); d.setHours(hour, 0, 0, 0); return d.getTime(); };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function pair(kind: CareReminder['kind'], target: string, due: string, name: string, what: string, lang: Lang, now: number): CareReminder[] {
  const out: CareReminder[] = [];
  for (const when of ['d2', 'd0'] as const) {
    const t = at9(due) - (when === 'd2' ? 2 * DAY : 0);
    if (t <= now) continue;
    const soon = when === 'd2';
    const title = kind === 'vaccine'
      ? { en: soon ? 'Vaccine due in 2 days' : 'Vaccine due today', te: soon ? '2 రోజుల్లో టీకా' : 'ఈరోజు టీకా', hi: soon ? '2 दिन बाद टीका' : 'आज टीका' }[lang]
      : kind === 'anc'
        ? { en: soon ? 'Check-up in 2 days' : 'Check-up today', te: soon ? '2 రోజుల్లో గర్భ పరీక్ష' : 'ఈరోజు గర్భ పరీక్ష', hi: soon ? '2 दिन बाद जाँच' : 'आज जाँच' }[lang]
        : { en: soon ? 'Td injection in 2 days' : 'Td injection today', te: soon ? '2 రోజుల్లో Td ఇంజెక్షన్' : 'ఈరోజు Td ఇంజెక్షన్', hi: soon ? '2 दिन बाद Td इंजेक्शन' : 'आज Td इंजेक्शन' }[lang];
    const body = { en: `${name}: ${what} on ${due}. Take the MCP card.`, te: `${name}: ${what} ${due}న. MCP కార్డు తీసుకెళ్ళండి.`, hi: `${name}: ${what} ${due} को। MCP कार्ड साथ ले जाएँ।` }[lang];
    out.push({ id: `${kind}:${target}:${when}`, kind, target, when, at: t, due, title, body });
  }
  return out;
}

export function childReminders(child: { id: string; name: string; dob: string }, given: Record<string, unknown>, rescheduled: Record<string, string> = {}, lang: Lang = 'en', now = Date.now()): CareReminder[] {
  const out: CareReminder[] = [];
  for (const v of VACCINE_VISITS as { id: string; ageDays: number; label: L3; doses: string[] }[]) {
    const key = `${child.id}:${v.id}`;
    if (given[key]) continue;
    const due = rescheduled[key] ?? iso(visitDue(child, v));
    out.push(...pair('vaccine', key, due, child.name, `${v.label[lang]} (${v.doses.join(', ')})`, lang, now));
  }
  return out.sort((a, b) => a.at - b.at);
}

export function pregnancyReminders(p: { lmp?: string | null; edd?: string | null; ancDone?: Record<string, string>; tdDone?: Record<string, string>; rescheduled?: Record<string, string> }, name: string, lang: Lang = 'en', now = Date.now()): CareReminder[] {
  const prof = calculatePregnancyProfile({ lmpDate: p.lmp, dueDate: p.edd, completedAnc: p.ancDone, completedTd: p.tdDone }, now);
  if (!prof.valid) return [];
  const out: CareReminder[] = [];
  for (const v of [...prof.ancVisits, ...prof.tdVaccines]) {
    if (v.completedOn) continue;
    const due = p.rescheduled?.[v.id] ?? v.dueDate;
    out.push(...pair(v.kind === 'td' ? 'td' : 'anc', v.id, due, name || { en: 'You', te: 'మీరు', hi: 'आप' }[lang], v.label[lang], lang, now));
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Which reminders to add and which to cancel, given what is already scheduled (id → time). Same id + same time = keep. */
export function reminderDiff(want: CareReminder[], have: Record<string, number>, prefix: string): { add: CareReminder[]; cancel: string[] } {
  const ids = new Set(want.map((r) => r.id));
  return {
    add: want.filter((r) => have[r.id] !== r.at),
    cancel: Object.keys(have).filter((id) => id.startsWith(prefix) && !ids.has(id)),
  };
}

/** Doctor / ultrasound due date wins over the LMP estimate; both are kept so she can see the difference. */
export function effectiveDates(p: { lmp?: string | null; edd?: string | null; clinicianEdd?: string | null }): { lmp: string | null; edd: string | null; source: 'clinician' | 'lmp' | 'edd' | 'none' } {
  if (p.clinicianEdd) return { lmp: null, edd: p.clinicianEdd, source: 'clinician' };
  if (p.lmp) return { lmp: p.lmp, edd: null, source: 'lmp' };
  if (p.edd) return { lmp: null, edd: p.edd, source: 'edd' };
  return { lmp: null, edd: null, source: 'none' };
}

export type FacilityType = 'phc' | 'chc' | 'govt_hospital' | 'other';
/** Places that are no use for a pregnancy or child emergency (seen on the phone: a homeopathy hospital was listed). */
export const notForEmergencyCare = (name: string) => /homeo|ayurved|unani|siddha|physio|dental|dent(al)? clinic|eye (hospital|clinic|care)|skin|veterinar|animal|pet\b|de-?addiction|rehab/i.test(name);
/** From the name only (e.g. "UPHC Gajuwaka", "CHC Araku", "Area Hospital", "King George Hospital (Govt)"). */
export function facilityType(name: string): FacilityType {
  const n = ` ${name.toLowerCase()} `;
  if (/\b(u?phc|primary health( sub)? cent(re|er)|sub[- ]?cent(re|er)|ayushman arogya mandir|health (and|&) wellness cent(re|er))\b/.test(n)) return 'phc';
  if (/\b(chc|community health cent(re|er))\b/.test(n)) return 'chc';
  if (/\b(govt|government|district hospital|area hospital|general hospital|ggh|esi|civil hospital|sub[- ]?divisional|king george|gandhi hospital|osmania|niloufer|aiims|medical college)\b/.test(n)) return 'govt_hospital';
  return 'other';
}

export interface GuideSection { id: string; title: L3; points: L3[] }
/** Under-5 care, from MoHFW / UNICEF / WHO public guidance for families. General advice: no medicines or doses. */
export const UNDER5_GUIDE: GuideSection[] = [
  { id: 'hygiene', title: { en: 'Clean hands, clean water', te: 'శుభ్రమైన చేతులు, శుభ్రమైన నీరు', hi: 'साफ़ हाथ, साफ़ पानी' }, points: [
    { en: 'Wash hands with soap before feeding the child, before cooking, after the toilet and after cleaning the child.', te: 'బిడ్డకు తినిపించే ముందు, వంట ముందు, టాయిలెట్ తర్వాత, బిడ్డను శుభ్రం చేసిన తర్వాత సబ్బుతో చేతులు కడగండి.', hi: 'बच्चे को खिलाने से पहले, खाना बनाने से पहले, शौच के बाद और बच्चे को साफ़ करने के बाद साबुन से हाथ धोएँ।' },
    { en: 'Give boiled-and-cooled or filtered water; keep it covered.', te: 'కాచి చల్లార్చిన లేదా ఫిల్టర్ నీరు ఇవ్వండి; మూత పెట్టి ఉంచండి.', hi: 'उबला-ठंडा या छना पानी दें; ढककर रखें।' },
    { en: 'Keep nails short; wash toys and bottles often.', te: 'గోర్లు చిన్నగా ఉంచండి; బొమ్మలు, సీసాలు తరచూ కడగండి.', hi: 'नाखून छोटे रखें; खिलौने और बोतलें अक्सर धोएँ।' },
  ] },
  { id: 'fungal', title: { en: 'Skin and fungal infections', te: 'చర్మ, ఫంగల్ ఇన్ఫెక్షన్లు', hi: 'त्वचा और फंगल संक्रमण' }, points: [
    { en: 'Keep skin folds, neck and nappy area dry; change wet nappies soon.', te: 'చర్మం మడతలు, మెడ, డైపర్ ప్రాంతం పొడిగా ఉంచండి; తడి డైపర్ వెంటనే మార్చండి.', hi: 'त्वचा की सिलवटें, गर्दन और डायपर वाली जगह सूखी रखें; गीला डायपर जल्दी बदलें।' },
    { en: 'Loose cotton clothes; do not share towels, combs or clothes.', te: 'వదులైన నూలు బట్టలు; టవల్, దువ్వెన, బట్టలు ఇతరులతో పంచుకోకండి.', hi: 'ढीले सूती कपड़े; तौलिया, कंघी, कपड़े साझा न करें।' },
    { en: 'A red, itchy ring or white patches in the mouth: show the ASHA or doctor. Do not put creams on without their advice.', te: 'ఎర్రటి దురద వలయం లేదా నోటిలో తెల్లటి మచ్చలు: ఆశా లేదా డాక్టర్‌కు చూపించండి. వారి సలహా లేకుండా క్రీములు రాయకండి.', hi: 'लाल खुजली वाला घेरा या मुँह में सफ़ेद धब्बे: आशा या डॉक्टर को दिखाएँ। उनकी सलाह के बिना क्रीम न लगाएँ।' },
  ] },
  { id: 'viral', title: { en: 'Coughs, colds and fevers', te: 'దగ్గు, జలుబు, జ్వరాలు', hi: 'खाँसी, ज़ुकाम, बुख़ार' }, points: [
    { en: 'Vaccines on time are the strongest protection (measles, rotavirus, pneumonia and more).', te: 'సమయానికి టీకాలే బలమైన రక్షణ (తట్టు, రోటావైరస్, న్యుమోనియా మొదలైనవి).', hi: 'समय पर टीके सबसे मज़बूत सुरक्षा हैं (खसरा, रोटावायरस, निमोनिया आदि)।' },
    { en: 'Keep the child away from people who are coughing; cover coughs and sneezes.', te: 'దగ్గుతున్న వారికి బిడ్డను దూరంగా ఉంచండి; దగ్గు, తుమ్ము కప్పుకోండి.', hi: 'खाँसते लोगों से बच्चे को दूर रखें; खाँसी-छींक ढकें।' },
    { en: 'Sleep under a mosquito net; empty standing water near the house (dengue, malaria).', te: 'దోమతెర కింద నిద్రపుచ్చండి; ఇంటి దగ్గర నిలిచిన నీరు తీసేయండి (డెంగ్యూ, మలేరియా).', hi: 'मच्छरदानी में सुलाएँ; घर के पास जमा पानी हटाएँ (डेंगू, मलेरिया)।' },
    { en: 'Diarrhoea: keep breastfeeding and giving fluids; ask the ASHA for ORS.', te: 'విరేచనాలు: తల్లిపాలు, ద్రవాలు ఇస్తూ ఉండండి; ORS కోసం ఆశాను అడగండి.', hi: 'दस्त: स्तनपान और तरल देते रहें; ORS के लिए आशा से पूछें।' },
  ] },
  { id: 'food', title: { en: 'Feeding', te: 'ఆహారం', hi: 'खान-पान' }, points: [
    { en: 'Only breast milk for the first 6 months (no water, honey or other milk).', te: 'మొదటి 6 నెలలు తల్లిపాలు మాత్రమే (నీరు, తేనె, వేరే పాలు వద్దు).', hi: 'पहले 6 महीने सिर्फ़ माँ का दूध (पानी, शहद या दूसरा दूध नहीं)।' },
    { en: 'From 6 months add soft home food (dal, mashed vegetables, egg, fruit) and keep breastfeeding to 2 years.', te: '6 నెలల నుండి మెత్తని ఇంటి ఆహారం (పప్పు, గుజ్జు కూరగాయలు, గుడ్డు, పండు) జోడించండి; 2 ఏళ్ళ వరకు తల్లిపాలు ఇవ్వండి.', hi: '6 महीने से नरम घर का खाना (दाल, मसली सब्ज़ी, अंडा, फल) शुरू करें; 2 साल तक स्तनपान जारी रखें।' },
    { en: 'Weigh the child at the Anganwadi every month.', te: 'ప్రతి నెలా అంగన్‌వాడీలో బిడ్డ బరువు చూపించండి.', hi: 'हर महीने आंगनवाड़ी में बच्चे का वज़न कराएँ।' },
  ] },
  { id: 'danger', title: { en: 'Go to a doctor now if…', te: 'వెంటనే డాక్టర్ దగ్గరికి వెళ్ళండి, ఒకవేళ…', hi: 'तुरंत डॉक्टर के पास जाएँ अगर…' }, points: [
    { en: 'The child cannot drink or breastfeed, or vomits everything.', te: 'బిడ్డ తాగలేకపోతే / పాలు తాగలేకపోతే, లేదా తిన్నదంతా వాంతి చేసుకుంటే.', hi: 'बच्चा पी नहीं पा रहा / दूध नहीं पी रहा, या सब कुछ उल्टी कर देता है।' },
    { en: 'Fits (convulsions), very sleepy or hard to wake.', te: 'ఫిట్స్ (మూర్ఛ), బాగా మత్తుగా ఉండటం లేదా లేపడం కష్టం.', hi: 'दौरे (झटके), बहुत सुस्त या जगाना मुश्किल।' },
    { en: 'Fast or difficult breathing, or the chest pulls in when breathing.', te: 'వేగంగా లేదా కష్టంగా శ్వాస, లేదా శ్వాసలో ఛాతీ లోపలికి లాగడం.', hi: 'तेज़ या मुश्किल से साँस, या साँस लेते समय छाती अंदर धँसना।' },
    { en: 'Blood in stool, sunken eyes, or very few wet nappies.', te: 'మలంలో రక్తం, కళ్ళు లోపలికి పోవడం, లేదా చాలా తక్కువ మూత్రం.', hi: 'मल में खून, धँसी आँखें, या बहुत कम पेशाब।' },
    { en: 'Any fever in a baby under 2 months, or yellow palms and soles in a newborn.', te: '2 నెలల లోపు బిడ్డకు ఏ జ్వరమైనా, లేదా నవజాత శిశువు అరచేతులు, అరికాళ్ళు పసుపుగా ఉంటే.', hi: '2 महीने से छोटे बच्चे को कोई भी बुख़ार, या नवजात की हथेलियाँ-तलवे पीले हों।' },
  ] },
];
export const UNDER5_SOURCE: L3 = {
  en: 'General guidance from MoHFW (MCP card, IMNCI danger signs), UNICEF and WHO for families. It does not replace a health worker or doctor and gives no medicine advice. Emergency: 108 · Child helpline: 1098.',
  te: 'కుటుంబాల కోసం MoHFW (MCP కార్డు, IMNCI ప్రమాద సంకేతాలు), UNICEF, WHO సాధారణ మార్గదర్శకాలు. ఇది ఆరోగ్య కార్యకర్త / డాక్టర్‌కు బదులు కాదు; మందుల సలహా ఇవ్వదు. అత్యవసరం: 108 · చైల్డ్ హెల్ప్‌లైన్: 1098.',
  hi: 'परिवारों के लिए MoHFW (MCP कार्ड, IMNCI ख़तरे के संकेत), UNICEF और WHO की सामान्य जानकारी। यह स्वास्थ्य कार्यकर्ता या डॉक्टर की जगह नहीं लेती और दवा की सलाह नहीं देती। आपातकाल: 108 · चाइल्ड हेल्पलाइन: 1098।',
};
