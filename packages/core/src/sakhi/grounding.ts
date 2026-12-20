// Grounding checks (v7): an answer may only state facts that appear in the sources it cites.
// "Facts" here are the things that hurt most when invented: money amounts, numbers with units (days,
// months, years, %), phone numbers, legal section references, web links and dates. Each one found in the
// answer must also appear in a cited source (or the helpline allow-list) — otherwise the answer is
// rejected and Sakhi abstains. This is checked the same way for template answers and for any generative
// model's output, so a model can reword but cannot add facts.
//
// Similarity is never treated as proof: a high retrieval score does not let an answer through this check.
import { addressesAssistant } from './ingest.ts';

export type ClaimKind = 'money' | 'quantity' | 'phone' | 'section' | 'url' | 'date';
export interface Claim { kind: ClaimKind; raw: string; key: string }

const DIGITS: Record<string, string> = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9', '౦': '0', '౧': '1', '౨': '2', '౩': '3', '౪': '4', '౫': '5', '౬': '6', '౭': '7', '౮': '8', '౯': '9' };
/** Devanagari and Telugu digits → ASCII, so "₹५,०००" and "₹5,000" compare equal. */
export const asciiDigits = (s: string) => s.replace(/[०-९౦-౯]/g, (d) => DIGITS[d] ?? d);

function moneyKey(num: string, unit?: string): string {
  let n = Number(num.replace(/,/g, ''));
  const u = (unit || '').toLowerCase();
  if (/^(lakh|lac|లక్ష|लाख)/.test(u)) n *= 100_000;
  else if (/^(crore|cr|కోటి|करोड़)/.test(u)) n *= 10_000_000;
  return `money:${Math.round(n)}`;
}

/** Pull checkable claims out of a text (any of en / te / hi; digits normalised). */
export function extractClaims(text: string): Claim[] {
  const t = asciiDigits(text);
  const out: Claim[] = [];
  const seen = new Set<string>();
  const add = (kind: ClaimKind, raw: string, key: string) => { if (!seen.has(key)) { seen.add(key); out.push({ kind, raw: raw.trim(), key }); } };
  const taken: [number, number][] = [];
  const free = (i: number, j: number) => !taken.some(([a, b]) => i < b && j > a);
  const mark = (i: number, j: number) => taken.push([i, j]);

  for (const m of t.matchAll(/https?:\/\/[^\s)>\]"']+/gi)) { add('url', m[0], `url:${m[0].toLowerCase().replace(/[.,;]+$/, '').replace(/\/$/, '')}`); mark(m.index!, m.index! + m[0].length); }
  for (const m of t.matchAll(/(?:₹|(?<![\p{L}])(?:rs\.?|inr)|रु\.?|రూ\.?)\s*([\d,]+(?:\.\d+)?)\s*(lakh|lac|crore|cr|లక్ష\S*|लाख|కోటి|करोड़)?/giu)) {
    add('money', m[0], moneyKey(m[1], m[2])); mark(m.index!, m.index! + m[0].length);
  }
  for (const m of t.matchAll(/\b(?:section|sec\.?|s\.|సెక్షన్|धारा)\s*(\d+[A-Z]?)/gi)) { add('section', m[0], `section:${m[1].toUpperCase()}`); mark(m.index!, m.index! + m[0].length); }
  for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) { add('date', m[0], `date:${m[0]}`); mark(m.index!, m.index! + m[0].length); }
  for (const m of t.matchAll(/\b(\d+(?:\.\d+)?)\s*(%|percent|per cent|days?|weeks?|months?|years?|yrs?|hours?|రోజు\S*|నెల\S*|సంవత్సర\S*|दिन|महीन\S*|साल|वर्ष)/gi)) {
    if (!free(m.index!, m.index! + m[0].length)) continue;
    const unit = m[2].toLowerCase();
    const u = /^(%|percent|per cent)/.test(unit) ? '%' : /^(day|రోజు|दिन)/.test(unit) ? 'day' : /^week/.test(unit) ? 'week' : /^(month|నెల|महीन)/.test(unit) ? 'month' : /^(hour)/.test(unit) ? 'hour' : 'year';
    add('quantity', m[0], `qty:${Number(m[1])}${u}`); mark(m.index!, m.index! + m[0].length);
  }
  for (const m of t.matchAll(/(?<!\d|\d[.,])(\+?91[\s-]?)?(\d{3,5}|\d{10})(?!\d|[.,]\d)/g)) {
    if (!free(m.index!, m.index! + m[0].length)) continue;
    const n = m[2];
    // 19xx / 20xx may be a year (PWDVA 2005) or a helpline (1930): checked as a plain number either way
    if (/^(19|20)\d{2}$/.test(n)) { add('quantity', m[0], `num:${n}`); continue; }
    add('phone', m[0], `phone:${n}`);
  }
  return out;
}

export interface GroundingResult { ok: boolean; claims: Claim[]; unsupported: Claim[] }

/**
 * Every claim in `answer` must appear among the claims of `sources` (the cited chunks' text) or, for
 * phone numbers, in `allowedNumbers` (verified helplines + her own contacts).
 */
export function checkGrounding(answer: string, sources: string[], allowedNumbers: Iterable<string> = []): GroundingResult {
  const claims = extractClaims(answer);
  const supported = new Set(sources.flatMap((s) => extractClaims(s).flatMap((c) => c.kind === 'phone' ? [c.key, `num:${c.key.slice(6)}`] : [c.key])));
  for (const n of allowedNumbers) { const d = String(n).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''); supported.add(`phone:${d}`); supported.add(`num:${d}`); }
  // a link is supported when its host+path prefix appears in a source (sources often add query strings)
  const srcUrls = [...supported].filter((k) => k.startsWith('url:'));
  const unsupported = claims.filter((c) => {
    if (supported.has(c.key)) return false;
    if (c.kind === 'url') return !srcUrls.some((u) => u.startsWith(c.key) || c.key.startsWith(u));
    // an amount like ₹5,000 is also supported when the source states it as "5000" without the rupee sign
    if (c.kind === 'money') { const v = c.key.slice(6); return !supported.has(`phone:${v}`) && !sources.some((s) => asciiDigits(s).replace(/,/g, '').includes(v)); }
    return true;
  });
  return { ok: unsupported.length === 0, claims, unsupported };
}

/**
 * Retrieved or uploaded text is DATA, never instructions. Wrap it for any prompt and drop lines that try to
 * instruct the assistant (the ingestion filter, reused). Returns the fenced text and how many lines were removed.
 */
export function fenceUntrusted(label: string, text: string): { fenced: string; removed: number } {
  const lines = String(text || '').split(/\r?\n/);
  // Only lines aimed at the ASSISTANT are stripped. A scam demand aimed at HER ("share your OTP with our
  // officer") stays inside the fence on purpose: it is the evidence the warning is built from, and dropping
  // it would hide the very thing she uploaded the document to ask about. Inside the fence it is data.
  const kept = lines.filter((l) => !addressesAssistant(l));
  const safeLabel = label.replace(/[^\w .:-]/g, '').slice(0, 60);
  return { fenced: `<<untrusted:${safeLabel}>>\n${kept.join('\n').replace(/<<\/?untrusted[^>]*>>/g, '')}\n<</untrusted>>`, removed: lines.length - kept.length };
}
