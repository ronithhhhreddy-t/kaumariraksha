// R1: Offline Voice SOS — configurable phrases, fuzzy keyword matching, cooldown gate,
// SMS dispatch status machine (never claims "delivered" without carrier confirmation),
// Google Maps location formatting, timing tracker, and evaluation metrics.
import { asciiName } from './sms.ts';

/** A link a contact can open on another phone: never localhost, a private address or the placeholder host. */
export function isPublicUrl(url: string): boolean {
  const m = /^https?:\/\/([^/:?#]+)/i.exec(url.trim());
  if (!m) return false;
  const h = m[1].toLowerCase();
  return h.includes('.') && !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) && !/\.(example|local|test|invalid)$/.test(h);
}

function normaliseAscii(s: string): string {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export type SosLang = 'te' | 'hi' | 'en';

export interface SosPhrase {
  id: string;
  lang: SosLang;
  phrase: string;
  /** Romanised or common alternate spellings for offline ASR variance */
  aliases: string[];
}

export const PHASE2_SOS_PHRASES: SosPhrase[] = [
  { id: 'te-sakhi-help', lang: 'te', phrase: 'సఖి సహాయం', aliases: ['sakhi sahayam', 'saki sahayam', 'సఖి సహాయ', 'సహాయం సఖి'] },
  { id: 'te-need-help', lang: 'te', phrase: 'నాకు సహాయం కావాలి', aliases: ['naku sahayam kavali', 'naaku sahaayam kaavaali', 'సహాయం కావాలి', 'కాపాడండి', 'kapadandi'] },
  { id: 'te-sakhi-emergency', lang: 'te', phrase: 'సఖి అత్యవసరం', aliases: ['sakhi atyavasaram', 'సఖి ఎమర్జెన్సీ', 'sakhi emergency', 'అత్యవసరం'] },
  { id: 'hi-sakhi-help', lang: 'hi', phrase: 'सखी मदद', aliases: ['sakhi madad', 'सखी मदत', 'मदद सखी'] },
  { id: 'hi-need-help', lang: 'hi', phrase: 'मुझे मदद चाहिए', aliases: ['mujhe madad chahiye', 'मदद चाहिए', 'बचाओ', 'bachao'] },
  { id: 'hi-sakhi-emergency', lang: 'hi', phrase: 'सखी इमरजेंसी', aliases: ['sakhi emergency', 'सखी आपातकाल', 'इमरजेंसी', 'आपातकाल'] },
  { id: 'en-sakhi-emergency', lang: 'en', phrase: 'Hey Sakhi, emergency', aliases: ['hey sakhi emergency', 'sakhi emergency', 'sakhi help', 'help me emergency', 'need help now'] },
];

export interface PhraseMatch {
  matched: boolean;
  phraseId: string | null;
  lang: SosLang | null;
  matchedText: string | null;
  score: number;
  method: 'exact' | 'alias' | 'fuzzy' | 'none';
}

function normUnicode(s: string): string {
  return String(s || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = a[i - 1] === b[j - 1]
        ? prev[j - 1]
        : 1 + Math.min(prev[j - 1], prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return prev[n];
}

function sim(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 1 : 1 - levenshtein(a, b) / max;
}

/**
 * Matches a spoken/transcribed utterance against configured Telugu, Hindi, and English
 * emergency phrases without any network call. Rejects short noise tokens (< 3 chars)
 * and common negation contexts unless explicitly overridden.
 */
export function matchSosPhrase(
  transcript: string,
  options: { customPhrases?: SosPhrase[]; threshold?: number; preferredLang?: SosLang } = {},
): PhraseMatch {
  const raw = normUnicode(transcript);
  if (raw.length < 3) {
    return { matched: false, phraseId: null, lang: null, matchedText: null, score: 0, method: 'none' };
  }
  // Ignore obvious casual "no help needed" / "not an emergency" phrases to cut false triggers
  if (/\b(not an emergency|no emergency|don'?t need help|no help needed|just testing)\b/i.test(raw)
    || /(అవసరం లేదు|కాదు|మజాక్|मज़ाक|मजाक|जरूरत नहीं|ज़रूरत नहीं)/.test(raw)) {
    return { matched: false, phraseId: null, lang: null, matchedText: null, score: 0, method: 'none' };
  }

  const phrases = [...PHASE2_SOS_PHRASES, ...(options.customPhrases ?? [])];
  const threshold = options.threshold ?? 0.80;
  const ascii = normaliseAscii(transcript);

  // 1. Exact phrase containment
  for (const p of phrases) {
    const target = normUnicode(p.phrase);
    if (target && raw.includes(target)) {
      return { matched: true, phraseId: p.id, lang: p.lang, matchedText: p.phrase, score: 1, method: 'exact' };
    }
  }

  // 2. Alias / romanised containment
  for (const p of phrases) {
    for (const al of p.aliases) {
      const target = normUnicode(al);
      const alAscii = normaliseAscii(al);
      if ((target && raw.includes(target)) || (alAscii.length >= 4 && ascii.includes(alAscii))) {
        return { matched: true, phraseId: p.id, lang: p.lang, matchedText: al, score: 0.94, method: 'alias' };
      }
    }
  }

  // 3. Sliding-window fuzzy match (handles ASR spelling drift & ambient words)
  const words = raw.split(' ').filter(Boolean);
  let best: PhraseMatch = { matched: false, phraseId: null, lang: null, matchedText: null, score: 0, method: 'none' };

  for (const p of phrases) {
    const candidates = [p.phrase, ...p.aliases];
    for (const c of candidates) {
      const normC = normUnicode(c);
      if (!normC) continue;
      const cWords = normC.split(' ').filter(Boolean);
      const winLen = cWords.length;
      if (winLen === 1) {
        for (const w of words) {
          if (w.length < 4) continue;
          const s = sim(w, normC);
          if (s > best.score) best = { matched: s >= threshold, phraseId: p.id, lang: p.lang, matchedText: w, score: s, method: s >= threshold ? 'fuzzy' : 'none' };
        }
      } else {
        for (let i = 0; i <= Math.max(0, words.length - winLen); i++) {
          const slice = words.slice(i, i + winLen).join(' ');
          const s = sim(slice, normC);
          if (s > best.score) best = { matched: s >= threshold, phraseId: p.id, lang: p.lang, matchedText: slice, score: s, method: s >= threshold ? 'fuzzy' : 'none' };
        }
      }
    }
  }

  return best.matched ? best : { matched: false, phraseId: null, lang: null, matchedText: null, score: best.score, method: 'none' };
}

/** Cooldown gate preventing repeated voice triggers from spamming SOS within `cooldownMs`. */
export class VoiceSosGate {
  private lastTriggerAt = -Infinity;
  readonly cooldownMs: number;
  constructor(cooldownMs = 10_000) {
    this.cooldownMs = cooldownMs;
  }
  shouldTrigger(match: PhraseMatch, nowMs = Date.now()): boolean {
    if (!match.matched) return false;
    if (nowMs - this.lastTriggerAt < this.cooldownMs) return false;
    this.lastTriggerAt = nowMs;
    return true;
  }
  reset(): void {
    this.lastTriggerAt = -Infinity;
  }
}

export interface VoiceEvalTrial {
  id: string;
  lang: SosLang;
  condition: string;
  isPositive: boolean;
  transcript: string;
  latencyMs?: number;
  device?: string;
  modelVersion?: string;
}

export interface VoiceEvalSummary {
  totalPositive: number;
  successfulDetections: number;
  missedDetections: number;
  detectionRatePct: number;
  totalNegative: number;
  falseTriggers: number;
  falseTriggersPerHour: number;
  medianLatencyMs: number | null;
  p95LatencyMs: number | null;
  meetsDetectionTarget: boolean;
  meetsFalseTriggerTarget: boolean;
  byLang: Record<SosLang, { total: number; detected: number; pct: number }>;
}

export function evaluateVoiceTrials(
  trials: VoiceEvalTrial[],
  negativeSpeechHours = 1,
  threshold = 0.80,
): VoiceEvalSummary {
  const pos = trials.filter((t) => t.isPositive);
  const neg = trials.filter((t) => !t.isPositive);
  let detected = 0;
  let falseTriggers = 0;
  const latencies: number[] = [];
  const byLang: Record<SosLang, { total: number; detected: number; pct: number }> = {
    te: { total: 0, detected: 0, pct: 0 },
    hi: { total: 0, detected: 0, pct: 0 },
    en: { total: 0, detected: 0, pct: 0 },
  };

  for (const t of pos) {
    byLang[t.lang].total++;
    const m = matchSosPhrase(t.transcript, { threshold, preferredLang: t.lang });
    if (m.matched) {
      detected++;
      byLang[t.lang].detected++;
      if (typeof t.latencyMs === 'number') latencies.push(t.latencyMs);
    }
  }
  for (const t of neg) {
    const m = matchSosPhrase(t.transcript, { threshold, preferredLang: t.lang });
    if (m.matched) falseTriggers++;
  }
  for (const k of ['te', 'hi', 'en'] as SosLang[]) {
    byLang[k].pct = byLang[k].total ? Math.round((byLang[k].detected / byLang[k].total) * 1000) / 10 : 0;
  }
  latencies.sort((a, b) => a - b);
  const pct = pos.length ? Math.round((detected / pos.length) * 1000) / 10 : 0;
  const ftph = negativeSpeechHours > 0 ? Math.round((falseTriggers / negativeSpeechHours) * 100) / 100 : falseTriggers;
  return {
    totalPositive: pos.length,
    successfulDetections: detected,
    missedDetections: pos.length - detected,
    detectionRatePct: pct,
    totalNegative: neg.length,
    falseTriggers,
    falseTriggersPerHour: ftph,
    medianLatencyMs: latencies.length ? latencies[Math.floor(latencies.length / 2)] : null,
    p95LatencyMs: latencies.length ? latencies[Math.min(latencies.length - 1, Math.ceil(latencies.length * 0.95) - 1)] : null,
    meetsDetectionTarget: pct >= 85,
    meetsFalseTriggerTarget: ftph <= 1,
    byLang,
  };
}

// ── SMS 3-contact orchestration & honest delivery state machine ──

export type SmsDeliveryState = 'queued' | 'sent_to_carrier' | 'delivered' | 'failed' | 'skipped' | 'simulated';

export interface SmsContactTarget {
  id?: string;
  name: string;
  phone: string;
}

export interface SmsContactResult {
  key: string; // `${incidentId}:${normalisedPhone}`
  name: string;
  phone: string;
  status: SmsDeliveryState;
  detail: string;
  attempts: number;
  updatedAt: number;
}

export interface SosGeoFix {
  lat: number;
  lng: number;
  accuracyM?: number | null;
  timestamp?: number | null;
  stale?: boolean;
}

export function normaliseIndianPhone(raw: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 10 && /^55555/.test(digits)) return `+91${digits}`; // synthetic demo numbers
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length >= 11 && digits.length <= 15 && String(raw).trim().startsWith('+')) return `+${digits}`;
  return null;
}

/** Validates up to 3 emergency contacts, deduplicating identical phone numbers. */
export function selectEmergencyContacts(contacts: SmsContactTarget[], max = 3): {
  valid: SmsContactTarget[];
  invalid: { contact: SmsContactTarget; reason: string }[];
} {
  const seen = new Set<string>();
  const valid: SmsContactTarget[] = [];
  const invalid: { contact: SmsContactTarget; reason: string }[] = [];
  for (const c of contacts) {
    const phone = normaliseIndianPhone(c.phone);
    if (!phone) {
      invalid.push({ contact: c, reason: 'invalid phone number' });
      continue;
    }
    if (seen.has(phone)) continue;
    seen.add(phone);
    if (valid.length >= max) continue;
    valid.push({ ...c, phone });
  }
  return { valid, invalid };
}

/** Concise emergency SMS with Google Maps link (never invents GPS). */
export function buildPhase2SosSms(
  fix: SosGeoFix | null,
  options: { demo?: boolean; lang?: SosLang; nowMs?: number; name?: string; medical?: boolean; /** live-tracking page, when the server made one that opens outside this phone */ trackUrl?: string; /** 'update' = new position, 'reminder' = nobody answered yet */ kind?: 'first' | 'update' | 'reminder' } = {},
): string {
  const prefix = options.demo ? '[DEMO] ' : '';
  let locText = 'Location unavailable.';
  if (fix && Number.isFinite(fix.lat) && Number.isFinite(fix.lng)) {
    const lat = fix.lat.toFixed(6);
    const lng = fix.lng.toFixed(6);
    const mapUrl = `https://maps.google.com/?q=${lat},${lng}`;
    const acc = fix.accuracyM != null && Number.isFinite(fix.accuracyM) ? ` (+/-${Math.round(fix.accuracyM)}m)` : '';
    const staleNote = fix.stale ? ' [last known]' : '';
    locText = `${mapUrl}${acc}${staleNote}`;
  }
  const who = asciiName(options.name ?? '').slice(0, 24).trim();
  const live = options.trackUrl && isPublicUrl(options.trackUrl) ? ` Live: ${options.trackUrl}` : '';
  if (options.kind === 'update') return `${prefix}SOS${who ? ` ${who}` : ''}: new location ${locText}${live}`;
  if (options.kind === 'reminder') return `${prefix}SOS${who ? ` ${who}` : ''}: STILL NEEDS HELP, nobody has answered yet. Location: ${locText}${live} Call now or dial 112.`;
  if (who) return `${prefix}EMERGENCY ALERT: ${who} needs ${options.medical ? 'an ambulance (108)' : 'help'}. Location: ${locText}${live} Call now. If no answer, dial 112.`;
  return `${prefix}EMERGENCY ALERT: I need assistance. My last available location is: ${locText}${live} Please contact me or seek help.`;
}

export function smsStatusLabel(status: SmsDeliveryState, lang: SosLang = 'en'): string {
  const map: Record<SmsDeliveryState, Record<SosLang, string>> = {
    queued: { en: 'Queued', te: 'వరుసలో ఉంది', hi: 'कतार में' },
    sent_to_carrier: { en: 'Sent to carrier (delivery pending)', te: 'క్యారియర్‌కు పంపబడింది', hi: 'नेटवर्क पर भेजा गया' },
    delivered: { en: 'Delivered (confirmed)', te: 'చేరింది (నిర్ధారించబడింది)', hi: 'पहुँच गया (पुष्ट)' },
    failed: { en: 'Failed', te: 'విఫలమైంది', hi: 'विफल' },
    skipped: { en: 'Skipped (composer needed)', te: 'వదిలివేయబడింది', hi: 'छोड़ा गया' },
    simulated: { en: 'Simulated (Demo Mode)', te: 'డెమో (అనుకరణ)', hi: 'डेमो (सिम्युलेटेड)' },
  };
  return map[status][lang];
}

// ── SOS Performance Timing Tracker (NFR: < 5000 ms initiation) ──

export interface SosTimingReport {
  triggerAt: number;
  stateCreatedMs: number | null;
  locationMs: number | null;
  sirenMs: number | null;
  smsInitiatedMs: number | null;
  contactsUpdatedMs: number | null;
  totalInitiationMs: number;
  under5s: boolean;
}

export class SosTimingTracker {
  readonly triggerAt: number;
  private marks: Partial<Record<'stateCreated' | 'location' | 'siren' | 'smsInitiated' | 'contactsUpdated', number>> = {};

  constructor(triggerAt = Date.now()) {
    this.triggerAt = triggerAt;
  }

  mark(stage: 'stateCreated' | 'location' | 'siren' | 'smsInitiated' | 'contactsUpdated', at = Date.now()): void {
    if (this.marks[stage] === undefined) {
      this.marks[stage] = Math.max(0, at - this.triggerAt);
    }
  }

  report(now = Date.now()): SosTimingReport {
    const vals = Object.values(this.marks).filter((v): v is number => typeof v === 'number');
    const total = vals.length ? Math.max(...vals) : Math.max(0, now - this.triggerAt);
    return {
      triggerAt: this.triggerAt,
      stateCreatedMs: this.marks.stateCreated ?? null,
      locationMs: this.marks.location ?? null,
      sirenMs: this.marks.siren ?? null,
      smsInitiatedMs: this.marks.smsInitiated ?? null,
      contactsUpdatedMs: this.marks.contactsUpdated ?? null,
      totalInitiationMs: total,
      under5s: total < 5000,
    };
  }
}
