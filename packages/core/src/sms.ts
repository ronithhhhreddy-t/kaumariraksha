// SOS SMS builder. The first message is plain GSM-7 English / transliterated text that fits ONE 160-char
// SMS on any phone and network. A second message in Telugu or Hindi (UCS-2, 70-char segments) follows,
// with the medical line for a medical SOS. Mirrored in Swift (WatchCore/SosMessageBuilder.swift) and
// checked with shared test vectors.
//
// Note: "±" is NOT in the GSM-7 alphabet (it would force UCS-2 and cut the limit to 70), so accuracy is
// written as "acc12m".
import type { Fix } from './geo.ts';

// GSM 03.38 basic character set (+ the extension table, which costs 2 septets each).
const GSM_BASIC = '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const GSM_EXT = '^{}\\[~]|€\f';

export function isGsm7(text: string): boolean {
  for (const ch of text) if (!GSM_BASIC.includes(ch) && !GSM_EXT.includes(ch)) return false;
  return true;
}

/** Septet length (extension characters count twice). */
export function gsm7Length(text: string): number {
  let n = 0;
  for (const ch of text) n += GSM_EXT.includes(ch) ? 2 : 1;
  return n;
}

export interface SmsInfo { encoding: 'GSM-7' | 'UCS-2'; units: number; segments: number; perSegment: number }

/** How many SMS segments a text needs. GSM-7: 160 single / 153 per part. UCS-2: 70 single / 67 per part. */
export function smsSegments(text: string): SmsInfo {
  if (isGsm7(text)) {
    const units = gsm7Length(text);
    return { encoding: 'GSM-7', units, segments: units <= 160 ? 1 : Math.ceil(units / 153), perSegment: units <= 160 ? 160 : 153 };
  }
  const units = [...text].reduce((n, ch) => n + (ch.codePointAt(0)! > 0xffff ? 2 : 1), 0);
  return { encoding: 'UCS-2', units, segments: units <= 70 ? 1 : Math.ceil(units / 67), perSegment: units <= 70 ? 70 : 67 };
}

/** Strip a name down to GSM-7 safe ASCII ("Srāvaṇi" → "Sravani"); falls back to "MOTHER001 user". */
export function asciiName(name: string): string {
  const s = String(name || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .'-]/g, '').trim();
  return s || 'MOTHER001 user';
}

export interface SosSmsInput {
  name: string;
  fix?: Fix | null;
  /** 0..1 */
  battery?: number | null;
  date?: Date;
  kind?: 'safety' | 'medical';
  /** short medical line, e.g. "B+ve, pregnant 32w, asthma" */
  medical?: string;
  /** live-tracking short link, when the backend is configured */
  trackUrl?: string | null;
  demo?: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** First message: GSM-7, ≤ 160 characters, always. */
export function buildSosSms(i: SosSmsInput): string {
  const d = i.date || new Date();
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const who = asciiName(i.name).slice(0, 24);
  const head = i.kind === 'medical' ? `MEDICAL SOS ${who}: need ambulance.` : `SOS ${who}: need help.`;
  const parts: string[] = [head];
  if (i.fix) {
    parts.push(`${i.fix.lat.toFixed(5)},${i.fix.lng.toFixed(5)}`);
    if (i.fix.acc != null) parts.push(`acc${Math.round(i.fix.acc)}m`);
  } else parts.push('location unknown');
  parts.push(time);
  if (i.battery != null) parts.push(`bat${Math.round(i.battery * 100)}%`);
  const link = i.trackUrl || (i.fix ? `maps.google.com/?q=${i.fix.lat.toFixed(4)},${i.fix.lng.toFixed(4)}` : '');
  let msg = parts.join(' ');
  if (i.demo) msg = `[DEMO] ${msg}`;
  // Keep the link whole: drop optional fields if needed so the result is a single SMS.
  const withLink = link ? `${msg} ${link}` : msg;
  if (gsm7Length(withLink) <= 160) return withLink;
  const short = [head, i.fix ? `${i.fix.lat.toFixed(5)},${i.fix.lng.toFixed(5)}` : '', time].filter(Boolean).join(' ');
  const s2 = link ? `${i.demo ? '[DEMO] ' : ''}${short} ${link}` : short;
  return s2.slice(0, 160);
}

const LOCAL: Record<'te' | 'hi', { safety: string; medical: string; where: string; med: string }> = {
  te: { safety: 'అత్యవసరం: {name}కి సహాయం కావాలి. దయచేసి వెంటనే కాల్ చేయండి.', medical: 'వైద్య అత్యవసరం: {name}కి అంబులెన్స్ కావాలి (108).', where: 'స్థానం పై మెసేజ్‌లో ఉంది.', med: 'వైద్య వివరాలు: ' },
  hi: { safety: 'आपातकाल: {name} को मदद चाहिए। कृपया तुरंत कॉल करें।', medical: 'चिकित्सा आपातकाल: {name} को एम्बुलेंस चाहिए (108)।', where: 'स्थान ऊपर वाले संदेश में है।', med: 'चिकित्सा जानकारी: ' },
};

/** Second message in Telugu or Hindi (UCS-2). Returns null for English. */
export function buildLocalSms(lang: 'te' | 'hi' | 'en', i: SosSmsInput): string | null {
  if (lang === 'en') return i.kind === 'medical' && i.medical ? `Medical: ${i.medical}`.slice(0, 160) : null;
  const L = LOCAL[lang];
  const name = i.name || 'MOTHER001';
  let s = (i.kind === 'medical' ? L.medical : L.safety).replace('{name}', name) + ' ' + L.where;
  if (i.kind === 'medical' && i.medical) s += ' ' + L.med + i.medical;
  return s;
}

/** Short medical line from the Medical ID, for responders. */
export function medicalLine(m: { blood?: string; conditions?: string; allergies?: string; medicines?: string; pregnant?: boolean; weeks?: number | null } | null | undefined): string {
  if (!m) return '';
  const parts: string[] = [];
  if (m.blood) parts.push(`Blood ${m.blood}`);
  if (m.pregnant) parts.push(m.weeks ? `pregnant ${m.weeks}w` : 'pregnant');
  if (m.conditions) parts.push(m.conditions);
  if (m.allergies) parts.push(`allergy: ${m.allergies}`);
  if (m.medicines) parts.push(`meds: ${m.medicines}`);
  return parts.join(', ').slice(0, 120);
}
