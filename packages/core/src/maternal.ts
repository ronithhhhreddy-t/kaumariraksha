// R2: Maternal & Child Care Tracker — deterministic pregnancy timeline, official MoHFW/NHM MCP card
// ANC visits, TT/Td schedule, IFA/Calcium supplements, child immunisation 2-day reminders, and
// deterministic maternal danger-sign rule engine (never uses an LLM for medical decisions).
import { DANGER_SIGNS, VACCINE_VISITS, visitDue } from './data/health.js';
import { HELP_POINTS } from './data/help-points.js';
import { haversine, formatDistance } from './geo.ts';
type L3 = { en: string; te: string; hi: string };

export type CareLang = 'en' | 'te' | 'hi';

export const MCP_CARD_SOURCE = {
  name: 'MoHFW / MWCD Mother and Child Protection (MCP) Card & NHM ANC Guidelines',
  version: 'MCP-Card-2018-NHM / NIS-2026',
  url: 'https://nhm.gov.in/New_Updates_2018/NHM_Components/Immunization/Guildelines_for_immunization/MCP_Card_English_version.pdf',
  verifiedOn: '2026-11-24',
  disclaimer: {
    en: 'Personal schedules must follow your doctor, ANM, or healthcare provider. This app is not a substitute for medical care.',
    te: 'వ్యక్తిగత షెడ్యూల్ కోసం మీ డాక్టర్ లేదా ANM సూచనలను పాటించండి. ఈ యాప్ వైద్య సంరక్షణకు ప్రత్యామ్నాయం కాదు.',
    hi: 'व्यक्तिगत समय-सारणी के लिए अपने डॉक्टर या ANM की सलाह मानें। यह ऐप चिकित्सकीय देखभाल का विकल्प नहीं है।',
  } as L3,
};

const DAY_MS = 86_400_000;

export interface AncVisitDef {
  id: string;
  title: L3;
  startWeek: number;
  endWeek: number;
  recommendedWeek: number;
  tests: L3;
}

export const ANC_SCHEDULE: AncVisitDef[] = [
  {
    id: 'anc-1',
    title: { en: 'ANC Visit 1 (Registration)', te: 'ANC సందర్శన 1 (నమోదు)', hi: 'ANC विज़िट 1 (पंजीकरण)' },
    startWeek: 4, endWeek: 12, recommendedWeek: 10,
    tests: { en: 'Weight, BP, Hb, Blood group/Rh, Urine albumin & sugar, HIV, Syphilis, Blood sugar', te: 'బరువు, BP, Hb, రక్త గ్రూప్/Rh, మూత్ర పరీక్ష, HIV, సిఫిలిస్, బ్లడ్ షుగర్', hi: 'वज़न, BP, Hb, ब्लड ग्रुप/Rh, यूरिन जांच, HIV, सिफ़लिस, ब्लड शुगर' },
  },
  {
    id: 'anc-2',
    title: { en: 'ANC Visit 2', te: 'ANC సందర్శన 2', hi: 'ANC विज़िट 2' },
    startWeek: 14, endWeek: 26, recommendedWeek: 20,
    tests: { en: 'Weight, BP, Hb, Fundal height, Fetal heart, Ultrasound (18–20 wks), GDM screen', te: 'బరువు, BP, Hb, కడుపు పెరుగుదల, శిశు హృదయ స్పందన, స్కాన్ (18–20 వారాలు)', hi: 'वज़न, BP, Hb, शिशु की धड़कन, अल्ट्रासाउंड (18–20 सप्ताह), GDM जांच' },
  },
  {
    id: 'anc-3',
    title: { en: 'ANC Visit 3', te: 'ANC సందర్శన 3', hi: 'ANC विज़िट 3' },
    startWeek: 28, endWeek: 34, recommendedWeek: 30,
    tests: { en: 'Weight, BP, Hb, Urine protein, Fetal movement & position, GDM repeat if advised', te: 'బరువు, BP, Hb, మూత్ర ప్రోటీన్, శిశు కదలికలు & స్థితి', hi: 'वज़न, BP, Hb, यूरिन प्रोटीन, शिशु की हलचल और स्थिति' },
  },
  {
    id: 'anc-4',
    title: { en: 'ANC Visit 4 (Birth Plan)', te: 'ANC సందర్శన 4 (ప్రసవ ప్రణాళిక)', hi: 'ANC विज़िट 4 (प्रसव योजना)' },
    startWeek: 36, endWeek: 40, recommendedWeek: 36,
    tests: { en: 'Weight, BP, Hb, Presentation check, Delivery facility & transport plan (102/108)', te: 'బరువు, BP, Hb, ప్రసవ ఆసుపత్రి & రవాణా ప్రణాళిక (102/108)', hi: 'वज़न, BP, Hb, प्रसव अस्पताल और एम्बुलेंस योजना (102/108)' },
  },
];

export interface MaternalVaccineDef {
  id: string;
  label: L3;
  recommendedWeek: number;
  note: L3;
}

export const MATERNAL_TD_SCHEDULE: MaternalVaccineDef[] = [
  {
    id: 'td-1',
    label: { en: 'Td-1 (formerly TT-1)', te: 'Td-1 (గతంలో TT-1)', hi: 'Td-1 (पहले TT-1)' },
    recommendedWeek: 12,
    note: { en: 'Early in pregnancy (as soon as registered)', te: 'గర్భం ప్రారంభంలో (నమోదు అయిన వెంటనే)', hi: 'गर्भावस्था की शुरुआत में (पंजीकरण होते ही)' },
  },
  {
    id: 'td-2',
    label: { en: 'Td-2 (4 weeks after Td-1)', te: 'Td-2 (Td-1 తర్వాత 4 వారాలకు)', hi: 'Td-2 (Td-1 के 4 सप्ताह बाद)' },
    recommendedWeek: 16,
    note: { en: 'Give 4 weeks after Td-1 dose', te: 'Td-1 ఇచ్చిన 4 వారాల తర్వాత', hi: 'Td-1 के 4 सप्ताह बाद दें' },
  },
  {
    id: 'td-booster',
    label: { en: 'Td-Booster (if applicable)', te: 'Td-బూస్టర్ (అవసరమైతే)', hi: 'Td-बूस्टर (यदि लागू हो)' },
    recommendedWeek: 14,
    note: { en: 'Only if 2 Td/TT doses were received in a pregnancy within the last 3 years', te: 'గత 3 ఏళ్లలో 2 డోసులు తీసుకున్నట్లయితే మాత్రమే బూస్టర్', hi: 'यदि पिछले 3 वर्षों में पिछली गर्भावस्था में 2 खुराक मिली हों' },
  },
];

export const SUPPLEMENTS_SCHEDULE = [
  {
    id: 'ifa',
    startWeek: 14,
    label: { en: 'Iron & Folic Acid (IFA)', te: 'ఐరన్ & ఫోలిక్ యాసిడ్ (IFA)', hi: 'आयरन और फ़ोलिक एसिड (IFA)' },
    note: { en: '1 tablet daily from 2nd trimester (follow your doctor/ANM advice)', te: 'రెండో త్రైమాసికం నుండి రోజుకు 1 మాత్ర (డాక్టర్ సూచన మేరకు)', hi: 'दूसरी तिमाही से रोज़ 1 गोली (डॉक्टर/ANM की सलाह अनुसार)' },
  },
  {
    id: 'calcium',
    startWeek: 14,
    label: { en: 'Calcium + Vitamin D3', te: 'కాల్షియం + విటమిన్ D3', hi: 'कैल्शियम + विटामिन D3' },
    note: { en: 'From 2nd trimester; take separately from IFA tablet (do not swallow together)', te: 'రెండో త్రైమాసికం నుండి; IFA మాత్రతో కలిపి వేసుకోకండి', hi: 'दूसरी तिमाही से; IFA गोली से अलग समय पर लें' },
  },
];

export interface PregnancyInput {
  lmpDate?: string | null; // YYYY-MM-DD
  dueDate?: string | null; // YYYY-MM-DD
  completedAnc?: Record<string, string>; // id -> YYYY-MM-DD
  completedTd?: Record<string, string>; // id -> YYYY-MM-DD
}

export interface TimelineItem {
  id: string;
  kind: 'anc' | 'td' | 'supplement';
  label: L3;
  detail: L3;
  targetWeek: number;
  dueDate: string;
  daysFromNow: number;
  status: 'completed' | 'due' | 'overdue' | 'upcoming';
  completedOn: string | null;
}

function parseIsoDay(iso?: string | null): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) return null;
  const d = new Date(`${iso.trim()}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function fmtIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export interface PregnancyProfileResult {
  valid: boolean;
  lmpDate: string | null;
  dueDate: string | null;
  gestationalWeeks: number;
  gestationalDays: number;
  totalDays: number;
  trimester: 1 | 2 | 3;
  daysRemaining: number;
  ancVisits: TimelineItem[];
  tdVaccines: TimelineItem[];
  supplements: TimelineItem[];
  upcomingCount: number;
  completedCount: number;
  source: typeof MCP_CARD_SOURCE;
}

export function calculatePregnancyProfile(input: PregnancyInput, nowMs = Date.now()): PregnancyProfileResult {
  // her calendar day (the phone's local date), as a UTC midnight to compare with the YYYY-MM-DD dates below: taking the
  // UTC day was a day behind in India before 05:30
  const local = new Date(nowMs);
  const today = new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()));

  let lmp = parseIsoDay(input.lmpDate);
  let edd = parseIsoDay(input.dueDate);
  if (lmp && !edd) edd = new Date(lmp.getTime() + 280 * DAY_MS);
  if (edd && !lmp) lmp = new Date(edd.getTime() - 280 * DAY_MS);

  if (!lmp || !edd) {
    return {
      valid: false, lmpDate: null, dueDate: null, gestationalWeeks: 0, gestationalDays: 0,
      totalDays: 0, trimester: 1, daysRemaining: 0, ancVisits: [], tdVaccines: [], supplements: [],
      upcomingCount: 0, completedCount: 0, source: MCP_CARD_SOURCE,
    };
  }

  const totalDays = Math.max(0, Math.min(300, Math.floor((today.getTime() - lmp.getTime()) / DAY_MS)));
  const gestationalWeeks = Math.floor(totalDays / 7);
  const gestationalDays = totalDays % 7;
  const trimester: 1 | 2 | 3 = gestationalWeeks < 14 ? 1 : gestationalWeeks < 28 ? 2 : 3;
  const daysRemaining = Math.max(0, Math.ceil((edd.getTime() - today.getTime()) / DAY_MS));

  const itemStatus = (dueMs: number, doneOn?: string | null): TimelineItem['status'] => {
    if (doneOn) return 'completed';
    const diff = Math.round((dueMs - today.getTime()) / DAY_MS);
    if (diff < -14) return 'overdue';
    if (diff <= 14) return 'due';
    return 'upcoming';
  };

  const ancVisits: TimelineItem[] = ANC_SCHEDULE.map((v) => {
    const due = new Date(lmp!.getTime() + v.recommendedWeek * 7 * DAY_MS);
    const doneOn = input.completedAnc?.[v.id] || null;
    return {
      id: v.id, kind: 'anc', label: v.title, detail: v.tests,
      targetWeek: v.recommendedWeek, dueDate: fmtIso(due),
      daysFromNow: Math.round((due.getTime() - today.getTime()) / DAY_MS),
      status: itemStatus(due.getTime(), doneOn), completedOn: doneOn,
    };
  });

  const tdVaccines: TimelineItem[] = MATERNAL_TD_SCHEDULE.map((v) => {
    const due = new Date(lmp!.getTime() + v.recommendedWeek * 7 * DAY_MS);
    const doneOn = input.completedTd?.[v.id] || null;
    return {
      id: v.id, kind: 'td', label: v.label, detail: v.note,
      targetWeek: v.recommendedWeek, dueDate: fmtIso(due),
      daysFromNow: Math.round((due.getTime() - today.getTime()) / DAY_MS),
      status: itemStatus(due.getTime(), doneOn), completedOn: doneOn,
    };
  });

  const supplements: TimelineItem[] = SUPPLEMENTS_SCHEDULE.map((s) => {
    const due = new Date(lmp!.getTime() + s.startWeek * 7 * DAY_MS);
    return {
      id: s.id, kind: 'supplement', label: s.label, detail: s.note,
      targetWeek: s.startWeek, dueDate: fmtIso(due),
      daysFromNow: Math.round((due.getTime() - today.getTime()) / DAY_MS),
      status: gestationalWeeks >= s.startWeek ? 'due' : 'upcoming',
      completedOn: null,
    };
  });

  const all = [...ancVisits, ...tdVaccines];
  return {
    valid: true,
    lmpDate: fmtIso(lmp),
    dueDate: fmtIso(edd),
    gestationalWeeks,
    gestationalDays,
    totalDays,
    trimester,
    daysRemaining,
    ancVisits,
    tdVaccines,
    supplements,
    upcomingCount: all.filter((x) => x.status !== 'completed').length,
    completedCount: all.filter((x) => x.status === 'completed').length,
    source: MCP_CARD_SOURCE,
  };
}

// ── Child immunisation & 2-day local reminder builder ──

export interface CareReminderItem {
  id: string;
  targetType: 'vaccine' | 'anc' | 'td';
  targetId: string;
  at: number;
  title: string;
  body: string;
  dueDate: string;
}

export function buildTwoDayVaccineReminders(
  child: { id: string; name: string; dob: string },
  given: Record<string, string | boolean> = {},
  lang: CareLang = 'en',
  nowMs = Date.now(),
  hour = 9,
): CareReminderItem[] {
  const out: CareReminderItem[] = [];
  for (const v of VACCINE_VISITS as { id: string; ageDays: number; label: L3; doses: string[] }[]) {
    if (given[`${child.id}:${v.id}`]) continue;
    const due = visitDue(child, v);
    const dueAt = new Date(due);
    dueAt.setHours(hour, 0, 0, 0);
    const twoDaysBefore = dueAt.getTime() - 2 * DAY_MS;
    if (twoDaysBefore > nowMs) {
      const title = lang === 'te' ? 'టీకా రిమైండర్ (2 రోజుల్లో)' : lang === 'hi' ? 'टीका रिमाइंडर (2 दिन बाद)' : 'Vaccination Reminder (in 2 days)';
      const body = lang === 'te'
        ? `${child.name}: ${v.label.te} టీకాలు (${v.doses.join(', ')}) 2 రోజుల్లో రానున్నాయి.`
        : lang === 'hi'
          ? `${child.name}: ${v.label.hi} के टीके (${v.doses.join(', ')}) 2 दिन बाद लगेंगे।`
          : `${child.name}: ${v.label.en} vaccines (${v.doses.join(', ')}) are due in 2 days.`;
      out.push({
        id: `vac:${child.id}:${v.id}:2d`,
        targetType: 'vaccine',
        targetId: `${child.id}:${v.id}`,
        at: twoDaysBefore,
        title,
        body,
        dueDate: fmtIso(due),
      });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

// ── R2.3: Deterministic Maternal Danger-Sign Rule Engine ──

export type SymptomAnswer = 'yes' | 'no' | 'unsure';
export type DangerSeverity = 'critical_emergency' | 'urgent_phc' | 'uncertain_check' | 'routine';

export interface DangerSignQuestion {
  id: string;
  tier: 'critical_emergency' | 'urgent_phc';
  text: L3;
  kw: string[];
}

const EMERGENCY_IDS = new Set(['p-bleed', 'p-fits', 'p-anaemia', 'p-water', 'p-labour']);

export const MATERNAL_DANGER_QUESTIONS: DangerSignQuestion[] = [
  ...(DANGER_SIGNS as { id: string; group: string; text: L3; kw: string[] }[])
    .filter((d) => d.group === 'pregnancy')
    .map((d) => ({
      id: d.id,
      tier: (EMERGENCY_IDS.has(d.id) ? 'critical_emergency' : 'urgent_phc') as 'critical_emergency' | 'urgent_phc',
      text: d.text,
      kw: d.kw,
    })),
  {
    id: 'p-vision',
    tier: 'critical_emergency',
    text: { en: 'Blurred vision or seeing spots', te: 'మసక చూపు లేదా చుక్కలు కనిపించడం', hi: 'धुंधला दिखना या आँखों के आगे तारे दिखना' },
    kw: ['blurred vision', 'blurred', 'vision', 'seeing spots', 'మసక చూపు', 'धुंधला'],
  },
  {
    id: 'p-breath',
    tier: 'critical_emergency',
    text: { en: 'Difficulty breathing / shortness of breath', te: 'శ్వాస తీసుకోవడంలో ఇబ్బంది / ఆయాసం', hi: 'साँस लेने में तकलीफ़ / साँस फूलना' },
    kw: ['breathing difficulty', 'shortness of breath', 'cannot breathe', 'breathless', 'శ్వాస', 'ఆయాసం', 'साँस'],
  },
];

export interface NearestPhcInfo {
  id: string;
  name: L3;
  phone: string;
  address?: L3;
  lat: number;
  lng: number;
  distanceLabel: string | null;
  verified: boolean;
}

export function findNearestPhc(userFix?: { lat: number; lng: number } | null): NearestPhcInfo | null {
  const phcs = (HELP_POINTS as { id: string; type: string; name: L3; phone?: string; address?: L3; lat: number; lng: number; verified?: boolean }[])
    .filter((p) => p.type === 'phc' || p.type === 'hospital');
  if (!phcs.length) return null;
  if (!userFix || !Number.isFinite(userFix.lat) || !Number.isFinite(userFix.lng)) {
    const p = phcs[0];
    return { id: p.id, name: p.name, phone: p.phone || '108', address: p.address, lat: p.lat, lng: p.lng, distanceLabel: null, verified: Boolean(p.verified) };
  }
  let best = phcs[0];
  let bestD = haversine(userFix, best);
  for (const p of phcs.slice(1)) {
    const d = haversine(userFix, p);
    if (d < bestD) { best = p; bestD = d; }
  }
  return { id: best.id, name: best.name, phone: best.phone || '108', address: best.address, lat: best.lat, lng: best.lng, distanceLabel: formatDistance(bestD), verified: Boolean(best.verified) };
}

export interface DangerAssessmentResult {
  severity: DangerSeverity;
  triggeredSigns: string[];
  unsureSigns: string[];
  callNumber: '108' | '102' | null;
  adviseGoToPhc: boolean;
  adviseEmergencyReferral: boolean;
  headline: L3;
  action: L3;
  spokenText: L3;
  nearestPhc: NearestPhcInfo | null;
  disclaimer: L3;
  source: string;
}

/**
 * Deterministic, medically structured danger-sign rule engine.
 * - Critical symptoms (bleeding, convulsions, blurred vision, breathing difficulty, water leaking, >12h labour)
 *   immediately advise emergency referral (108 / hospital) + go to nearest PHC/FRU now.
 * - Listed PHC danger signs (swelling, fever, reduced fetal movement, severe headache, severe belly pain)
 *   explicitly advise "Go to PHC now" and show the nearest PHC.
 * - Multiple urgent signs escalate to critical_emergency.
 * - Unsure answers NEVER produce false reassurance — they advise contacting ANM/PHC to check.
 */
export function assessDangerSigns(
  answers: Record<string, SymptomAnswer>,
  userFix?: { lat: number; lng: number } | null,
): DangerAssessmentResult {
  const triggered: string[] = [];
  const unsure: string[] = [];
  let hasCritical = false;

  for (const q of MATERNAL_DANGER_QUESTIONS) {
    const a = answers[q.id];
    if (a === 'yes') {
      triggered.push(q.id);
      if (q.tier === 'critical_emergency') hasCritical = true;
    } else if (a === 'unsure') {
      unsure.push(q.id);
    }
  }

  // Combined severe headache + swelling is a preeclampsia emergency
  if (answers['p-head'] === 'yes' && answers['p-swell'] === 'yes') hasCritical = true;
  // 2 or more urgent symptoms escalate to emergency referral
  if (triggered.length >= 2) hasCritical = true;

  const phc = findNearestPhc(userFix);
  // name a facility only when it is a verified record: the bundled list is a demo seed for one city and may be far away
  const phcLabel = phc?.verified ? `${phc.name.en}${phc.distanceLabel ? ` (${phc.distanceLabel})` : ''}` : 'your nearest PHC';

  if (hasCritical) {
    return {
      severity: 'critical_emergency',
      triggeredSigns: triggered,
      unsureSigns: unsure,
      callNumber: '108',
      adviseGoToPhc: true,
      adviseEmergencyReferral: true,
      headline: {
        en: 'EMERGENCY — Call 108 & go to PHC / hospital now',
        te: 'అత్యవసరం — వెంటనే 108 కి కాల్ చేసి PHC / ఆసుపత్రికి వెళ్లండి',
        hi: 'आपातकाल — तुरंत 108 पर कॉल करें और PHC / अस्पताल जाएँ',
      },
      action: {
        en: `Serious pregnancy danger sign detected. Call 108 for emergency ambulance or go to ${phcLabel} / nearest FRU hospital immediately. Do not wait at home.`,
        te: `తీవ్రమైన గర్భ ప్రమాద సంకేతం కనిపించింది. వెంటనే 108 అంబులెన్స్‌కు కాల్ చేయండి లేదా దగ్గరి PHC / ఆసుపత్రికి వెళ్లండి. ఇంట్లో వేచి ఉండకండి.`,
        hi: `गर्भावस्था का गंभीर खतरे का संकेत मिला है। तुरंत 108 एम्बुलेंस बुलाएँ या नज़दीकी PHC / अस्पताल जाएँ। घर पर इंतज़ार न करें।`,
      },
      spokenText: {
        en: `Emergency. Please call 108 right now and go to ${phcLabel} or the nearest referral hospital immediately.`,
        te: `అత్యవసరం. దయచేసి వెంటనే 108 కి కాల్ చేసి దగ్గరి PHC లేదా ఆసుపత్రికి వెళ్లండి.`,
        hi: `आपातकाल। कृपया तुरंत 108 पर कॉल करें और नज़दीकी PHC या अस्पताल जाएँ।`,
      },
      nearestPhc: phc,
      disclaimer: MCP_CARD_SOURCE.disclaimer,
      source: MCP_CARD_SOURCE.url,
    };
  }

  if (triggered.length > 0) {
    return {
      severity: 'urgent_phc',
      triggeredSigns: triggered,
      unsureSigns: unsure,
      callNumber: '102',
      adviseGoToPhc: true,
      adviseEmergencyReferral: false,
      headline: {
        en: 'Go to PHC now',
        te: 'వెంటనే PHC కి వెళ్లండి',
        hi: 'अभी PHC जाएँ',
      },
      action: {
        en: `Danger sign reported. Go to PHC now (${phcLabel}) or call 102/108 for pregnancy transport. Carry your MCP card.`,
        te: `ప్రమాద సంకేతం నమోదైంది. వెంటనే PHC కి వెళ్లండి లేదా 102/108 కు కాల్ చేయండి. మీ MCP కార్డు తీసుకెళ్లండి.`,
        hi: `खतरे का संकेत मिला है। अभी PHC जाएँ या 102/108 पर कॉल करें। अपना MCP कार्ड साथ रखें।`,
      },
      spokenText: {
        en: `Warning. Please go to PHC now at ${phcLabel}. Call 102 if you need transport.`,
        te: `హెచ్చరిక. దయచేసి వెంటనే దగ్గరి PHC కి వెళ్లండి. రవాణా కోసం 102 కు కాల్ చేయండి.`,
        hi: `चेतावनी। कृपया अभी नज़दीकी PHC जाएँ। वाहन के लिए 102 पर कॉल करें।`,
      },
      nearestPhc: phc,
      disclaimer: MCP_CARD_SOURCE.disclaimer,
      source: MCP_CARD_SOURCE.url,
    };
  }

  if (unsure.length > 0) {
    return {
      severity: 'uncertain_check',
      triggeredSigns: [],
      unsureSigns: unsure,
      callNumber: '102',
      adviseGoToPhc: true,
      adviseEmergencyReferral: false,
      headline: {
        en: 'Check with your ANM / PHC to be safe',
        te: 'సురక్షితంగా ఉండటానికి మీ ANM / PHC ని సంప్రదించండి',
        hi: 'सुरक्षा के लिए अपनी ANM / PHC से जाँच कराएँ',
      },
      action: {
        en: `You answered "unsure" for ${unsure.length} symptom(s). When unsure in pregnancy, do not ignore it — contact your ANM, ASHA worker, or visit ${phcLabel}.`,
        te: `మీరు ${unsure.length} లక్షణాలకు "తెలియదు" అన్నారు. గర్భంలో అనుమానం ఉన్నప్పుడు నిర్లక్ష్యం చేయకండి — మీ ANM / PHC ని సంప్రదించండి.`,
        hi: `आपने ${unsure.length} लक्षण के लिए "पता नहीं" चुना है। अनिश्चित होने पर नज़रअंदाज़ न करें — ANM / PHC से मिलें।`,
      },
      spokenText: {
        en: `You are unsure about a symptom. To stay safe, please contact your ANM or visit ${phcLabel}.`,
        te: `ఒక లక్షణంపై మీకు సందేహం ఉంది. సురక్షితంగా ఉండటానికి మీ ANM లేదా PHC ని సంప్రదించండి.`,
        hi: `आपको एक लक्षण पर संदेह है। सुरक्षित रहने के लिए कृपया अपनी ANM या PHC से संपर्क करें।`,
      },
      nearestPhc: phc,
      disclaimer: MCP_CARD_SOURCE.disclaimer,
      source: MCP_CARD_SOURCE.url,
    };
  }

  return {
    severity: 'routine',
    triggeredSigns: [],
    unsureSigns: [],
    callNumber: null,
    adviseGoToPhc: false,
    adviseEmergencyReferral: false,
    headline: {
      en: 'No danger signs selected — continue routine ANC care',
      te: 'ప్రమాద సంకేతాలు లేవు — సాధారణ ANC తనిఖీలు కొనసాగించండి',
      hi: 'कोई खतरे का संकेत नहीं — नियमित ANC देखभाल जारी रखें',
    },
    action: {
      en: 'Keep attending your scheduled ANC visits, take IFA and calcium as advised, and return here if any new symptom starts.',
      te: 'మీ ANC సందర్శనలకు క్రమం తప్పకుండా వెళ్లండి. ఏదైనా కొత్త లక్షణం వస్తే వెంటనే తనిఖీ చేసుకోండి.',
      hi: 'अपनी निर्धारित ANC विज़िट जारी रखें। कोई भी नया लक्षण दिखने पर तुरंत जाँच कराएँ।',
    },
    spokenText: {
      en: 'No danger signs selected. Continue your scheduled ANC visits and call 108 or go to PHC if any symptom appears.',
      te: 'ప్రమాద సంకేతాలు ఎంచుకోలేదు. మీ సాధారణ ANC తనిఖీలు కొనసాగించండి.',
      hi: 'कोई खतरे का संकेत नहीं चुना गया। अपनी नियमित ANC विज़िट जारी रखें।',
    },
    nearestPhc: phc,
    disclaimer: MCP_CARD_SOURCE.disclaimer,
    source: MCP_CARD_SOURCE.url,
  };
}

/** Matches a free-text/voice symptom description (en/te/hi) into structured danger-sign answers. */
export function matchDangerSignText(text: string): string[] {
  const s = String(text || '').toLowerCase();
  if (!s.trim()) return [];
  return MATERNAL_DANGER_QUESTIONS
    .filter((q) => q.kw.some((k) => s.includes(k.toLowerCase())))
    .map((q) => q.id);
}
