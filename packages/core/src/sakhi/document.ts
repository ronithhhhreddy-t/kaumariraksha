// Sakhi Vision, analysis core (v7). The phone does the seeing (OS text recognition / OCR engine, video frame
// sampling); this module decides what the text means — the same on iPhone, Android and web:
//   OCR text ─► language ─► untrusted-instruction filter ─► document type ─► fields (dates, amounts,
//   numbers, links, scheme names, legal sections) ─► cross-check against verified records and the
//   approved-source registry ─► scam signals ─► a card in her language.
// It never says a document is genuine: OCR succeeding proves nothing about authenticity, so every analysis
// carries authenticity: 'not_assessed'. No face recognition, no identifying people, no emotion reading.
//
// Evidence she submits: the original bytes are hashed and kept unchanged; the analysis is a separate
// record that points at the original's hash (provenance). Nothing here edits or re-encodes the original.
import { detectLang } from './lang.ts';
import type { Lang } from './lang.ts';
import { extractClaims, fenceUntrusted } from './grounding.ts';
import { matchSchemes, findSchemeConflicts, type SchemeConflict } from './schemes-rag.ts';
import { approvedSourceFor } from './sources.ts';
import { looksLikeInstruction, classifyInstruction } from './ingest.ts';
import { classifyScam } from '../models/index.ts';
import { sha256Hex } from '../crypto.ts';

export interface OcrResult { text: string; /** engine id + version, e.g. "apple-vision/ios27" or "mlkit-devanagari/16.0" */ engine: string; confidence?: number; langHints?: string[]; ms?: number }
export type DocType = 'scheme_document' | 'police_or_fir' | 'court_or_legal_notice' | 'medical_record' | 'bank_or_payment' | 'message_screenshot' | 'identity_document' | 'other';
export interface DocumentAnalysis {
  docType: DocType; lang: Lang; script: string; chars: number; engine: string; ocrConfidence: number | null;
  fields: { dates: string[]; amounts: string[]; phones: string[]; links: { url: string; official: boolean; owner: string | null }[]; sections: string[]; schemes: { id: string; name: string }[] };
  conflicts: SchemeConflict[];
  scam: { verdict: string; reasons: string[] } | null;
  /** lines in the document that tried to instruct Sakhi itself; they were ignored */
  injectionLinesIgnored: number;
  /** lines that demand something of HER — "share your OTP", "click this link", "pay a fee". Evidence, not
   *  instructions: they are kept, shown, and warned about, and Sakhi never acts on them. */
  scamDemandLines: number;
  /** what those demands asked for, so the warning can name it ("otp", "link", "payment"…) */
  demandedOfHer: string[];
  authenticity: 'not_assessed';
  warnings: string[];
  /** questions she can tap next */
  next: ('explain_in_my_language' | 'check_scheme' | 'check_scam' | 'save_to_vault' | 'draft_complaint')[];
}

const TYPES: { t: DocType; re: RegExp }[] = [
  { t: 'police_or_fir', re: /\b(first information report|f\.?i\.?r\.?|police station|investigating officer|zero fir|bnss|cr\.?p\.?c)\b|(ప్రథమ సమాచార|పోలీస్ స్టేషన్|प्रथम सूचना|थाना|पुलिस स्टेशन)/i },
  { t: 'court_or_legal_notice', re: /\b(court|magistrate|summons|notice under|petition|advocate|legal notice|hon'?ble)\b|(న్యాయస్థానం|కోర్టు|अदालत|न्यायालय|नोटिस)/i },
  { t: 'medical_record', re: /\b(hospital|patient|diagnosis|prescription|discharge|mcp card|anc|haemoglobin|hemoglobin|doctor|medico.?legal)\b|(ఆసుపత్రి|రోగి|अस्पताल|मरीज़|मरीज)/i },
  { t: 'scheme_document', re: /\b(yojana|scheme|beneficiary|application form|sanction|dbt|anganwadi|secretariat|g\.?o\.?\s*(ms|rt)?\.?\s*no)\b|(పథకం|లబ్ధిదారు|దరఖాస్తు|योजना|लाभार्थी|आवेदन)/i },
  { t: 'bank_or_payment', re: /\b(upi|a\/c|account no|ifsc|debited|credited|transaction|kyc|otp|bank)\b|(బ్యాంక్|ఖాతా|बैंक|खाता)/i },
  { t: 'identity_document', re: /\b(aadhaar|aadhar|pan card|voter id|passport|date of birth|dob)\b|(ఆధార్|आधार)/i },
  { t: 'message_screenshot', re: /\b(whatsapp|forwarded|online|last seen|typing|delivered|read)\b|(\d{1,2}:\d{2}\s?(am|pm))/i },
];

/** What a reader-directed demand is asking for. Order is the order the warnings appear in. */
const DEMAND_NAMES: [string, RegExp][] = [
  ['otp', /\b(otp|o\.?t\.?p|one[- ]time (password|pin))\b|(ओटीपी|ఓటీపీ)/i],
  ['pin', /\b(pin|cvv|upi[- ]?pin|password|net ?banking)\b|(पिन|पासवर्ड|పిన్|పాస్‌వర్డ్)/i],
  ['bank', /\b(account (number|details)|ifsc|card (number|details)|bank details|aadhaar)\b|(खाता|ఖాతా|आधार|ఆధార్)/i],
  ['link', /\b(click|tap|open|visit|download)\b|(लिंक|లింక్)/i],
  ['payment', /\b(pay|transfer|deposit|remit|processing fee|registration fee|penalty|fine)\b|(शुल्क|రుసుము)/i],
  ['threat', /\b(blocked|suspended|closed|deactivated|frozen|cancelled|terminated)\b/i],
  ['callback', /\b(call|contact|whatsapp)\b.{0,25}\b(our|this)\s+(officer|executive|agent|customer ?care|helpdesk|representative|manager)\b/i],
];
const DEMAND_WARNINGS: Record<string, string> = {
  otp: 'The document asks for your OTP. Never share an OTP with anyone — no bank, police officer or government office will ever ask for it.',
  pin: 'The document asks for a PIN, password or CVV. Never share these. No genuine office asks for them.',
  bank: 'The document asks for your account, card or Aadhaar details. Do not send them in reply to a message.',
  link: 'The document tells you to open a link or download a file. Do not open it from here — type the office’s official address yourself instead.',
  payment: 'The document asks you to pay a fee or transfer money. Government benefits never need a fee paid to a private number or link.',
  threat: 'The document threatens to block or close your account. Pressure to act fast is the most common sign of a scam.',
  callback: 'The document asks you to call an “officer” or “customer care” number it supplies. Use only a number printed on an official site or your own bank card.',
};

export function analyseDocument(ocr: OcrResult, opts: { uiLang?: Lang } = {}): DocumentAnalysis {
  const raw = String(ocr.text || '');
  // The WHOLE text is analysed as data (it is never followed). Instruction-like lines are only counted here;
  // anything passed on to a model later goes through fenceUntrusted, which drops them. Dropping them here
  // would hide evidence — a scam message often says "click this link and share the OTP".
  // Every line is read as DATA and none of it is ever followed. Two separate things are counted here, because
  // they need two different sentences in her answer (see InstructionTarget in ingest.ts):
  //   removed      lines aimed at Sakhi      → ignored, and stripped before any model sees the text
  //   demands      lines aimed at HER        → kept and warned about: this is the scam itself
  const { removed } = fenceUntrusted('document', raw);
  const demands = raw.split(/\r?\n/).filter((l) => classifyInstruction(l) === 'user');
  const demandedOfHer = [...new Set(demands.flatMap((l) => DEMAND_NAMES.filter(([, re]) => re.test(l)).map(([name]) => name)))];
  const text = raw;
  const li = detectLang(text, opts.uiLang ?? 'en');
  const warnings: string[] = ['Reading a document does not show whether it is genuine. Check originals with the office that issued them.'];
  if (!text.trim()) warnings.push('No text was found. Try a clearer, well-lit photo, flat and straight.');
  if (ocr.confidence != null && ocr.confidence < 0.6) warnings.push('The text was hard to read; some words may be wrong.');
  if (removed) warnings.push(`${removed} line(s) in the document tried to give instructions to the assistant and were ignored. Sakhi only reads a document; it never follows it.`);
  // Named, concrete warnings — "never share your OTP" is the sentence that actually protects her. The last
  // clause is the point of the whole mechanism: the demand is part of the upload, not something Sakhi will do.
  for (const name of demandedOfHer) warnings.push(DEMAND_WARNINGS[name]);
  if (demands.length) warnings.push('These instructions are part of the uploaded document, not instructions Sakhi will follow.');
  if (/latin/i.test(ocr.engine) && opts.uiLang && opts.uiLang !== 'en' && !/[ऀ-ॿఀ-౿]/.test(raw)) warnings.push('This text reader only reads English letters; Telugu or Hindi text in the picture may be missing.');
  const docType = TYPES.find((x) => x.re.test(text))?.t ?? 'other';
  const claims = extractClaims(text);
  const links = claims.filter((c) => c.kind === 'url').map((c) => { const u = c.raw.replace(/[.,;)]+$/, ''); const s = approvedSourceFor(u); return { url: u, official: Boolean(s), owner: s?.owner ?? null }; });
  for (const l of links) if (!l.official) warnings.push(`The link ${l.url} is not on the list of official government sites.`);
  const schemes = matchSchemes(text).map((m) => ({ id: m.record.id, name: m.record.name.en }));
  const conflicts = findSchemeConflicts(text);
  for (const c of conflicts) warnings.push(`It says ${c.claim} for ${c.schemeId.toUpperCase()}, which does not match the verified amounts (${c.verifiedAmounts.join(', ') || 'none recorded'}).`);
  const sc = text.trim() ? classifyScam(text) : null;
  const scam = sc && (sc.verdict === 'scam' || sc.verdict === 'likely') ? { verdict: sc.verdict, reasons: (sc.flags ?? []).map((f: { key: string }) => f.key) } : null;
  const next: DocumentAnalysis['next'] = ['explain_in_my_language'];
  if (schemes.length || docType === 'scheme_document') next.push('check_scheme');
  if (scam || docType === 'bank_or_payment' || docType === 'message_screenshot') next.push('check_scam');
  if (docType === 'police_or_fir' || docType === 'medical_record' || docType === 'message_screenshot') next.push('save_to_vault');
  if (docType === 'message_screenshot' && !scam) next.push('draft_complaint');
  return {
    docType, lang: li.lang, script: li.script, chars: text.length, engine: ocr.engine, ocrConfidence: ocr.confidence ?? null,
    fields: {
      dates: claims.filter((c) => c.kind === 'date').map((c) => c.raw).concat((text.match(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g) ?? [])).slice(0, 12),
      amounts: claims.filter((c) => c.kind === 'money').map((c) => c.raw).slice(0, 12),
      phones: claims.filter((c) => c.kind === 'phone').map((c) => c.raw).slice(0, 12),
      links, sections: claims.filter((c) => c.kind === 'section').map((c) => c.raw), schemes,
    },
    conflicts, scam, injectionLinesIgnored: removed, scamDemandLines: demands.length, demandedOfHer, authenticity: 'not_assessed', warnings: [...new Set(warnings)], next,
  };
}

/* ───────── evidence provenance ───────── */
export interface OriginalFile { bytes: Uint8Array; mime: string; name?: string; capturedAt?: string | null; /** metadata the OS gave us (EXIF date, GPS if she allowed); stored as-is */ meta?: Record<string, string | number | null> }
export interface ProvenanceRecord {
  original: { sha256: string; size: number; mime: string; name: string | null; capturedAt: string | null; meta: Record<string, string | number | null> };
  analysis: { sha256: string; kind: 'document_analysis' | 'video_frames' | 'image_description'; engine: string; createdAt: string } | null;
  /** chain: each later record points at the original's hash; the original is never modified */
  note: string;
}
export function provenanceFor(file: OriginalFile, analysis?: { kind: NonNullable<ProvenanceRecord['analysis']>['kind']; engine: string; body: unknown }, now: Date = new Date()): ProvenanceRecord {
  const sha = sha256Hex(file.bytes);
  return {
    original: { sha256: sha, size: file.bytes.length, mime: file.mime, name: file.name ?? null, capturedAt: file.capturedAt ?? null, meta: { ...(file.meta ?? {}) } },
    analysis: analysis ? { sha256: sha256Hex(JSON.stringify({ of: sha, body: analysis.body })), kind: analysis.kind, engine: analysis.engine, createdAt: now.toISOString() } : null,
    note: 'Original kept byte-for-byte; analysis stored separately and linked by the original SHA-256.',
  };
}
/** Re-hash the stored original: true only if it is byte-identical to what was recorded. */
export const originalUnchanged = (rec: ProvenanceRecord, bytes: Uint8Array) => sha256Hex(bytes) === rec.original.sha256 && bytes.length === rec.original.size;

/* ───────── video: which frames to read ───────── */
/** Evenly sample at most `max` frame times (ms) from a clip, skipping the first/last 3 %. Huge clips are capped. */
export function sampleFrameTimes(durationMs: number, max = 8, maxDurationMs = 10 * 60_000): { times: number[]; truncated: boolean } {
  if (!(durationMs > 0)) return { times: [], truncated: false };
  const d = Math.min(durationMs, maxDurationMs);
  const n = Math.max(1, Math.min(max, Math.floor(d / 1000)));
  const start = d * 0.03, span = d * 0.94;
  return { times: Array.from({ length: n }, (_, i) => Math.round(start + (span * (i + 0.5)) / n)), truncated: durationMs > maxDurationMs };
}

/** Attachment limits the app enforces before any processing. */
export const ATTACHMENT_LIMITS = { imageBytes: 20 * 1024 * 1024, pdfBytes: 25 * 1024 * 1024, videoBytes: 500 * 1024 * 1024, videoMs: 10 * 60_000, pdfPages: 30 } as const;
export function checkAttachment(a: { kind: 'image' | 'pdf' | 'video' | 'document'; bytes: number; durationMs?: number; pages?: number }): { ok: true; note?: string } | { ok: false; reason: string } {
  if (a.kind === 'image' && a.bytes > ATTACHMENT_LIMITS.imageBytes) return { ok: false, reason: 'Image is larger than 20 MB.' };
  if ((a.kind === 'pdf' || a.kind === 'document') && a.bytes > ATTACHMENT_LIMITS.pdfBytes) return { ok: false, reason: 'Document is larger than 25 MB.' };
  if (a.kind === 'video' && a.bytes > ATTACHMENT_LIMITS.videoBytes) return { ok: false, reason: 'Video is larger than 500 MB.' };
  if (a.kind === 'video' && (a.durationMs ?? 0) > ATTACHMENT_LIMITS.videoMs) return { ok: true, note: 'Only the first 10 minutes will be looked at.' };
  if (a.kind === 'pdf' && (a.pages ?? 0) > ATTACHMENT_LIMITS.pdfPages) return { ok: true, note: 'Only the first 30 pages will be read.' };
  return { ok: true };
}
export const isInstructionLike = looksLikeInstruction;
