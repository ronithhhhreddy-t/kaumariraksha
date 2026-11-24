// PIN rules, throttling and the dual-PIN (normal / SOS) check. Same rules on web, phone and watch.
//
// Normal PIN opens the app. SOS (duress) PIN opens it too — the disguise behaves exactly as after a correct
// PIN — but silently starts an SOS. Throttling: 5 free tries, then 30 s doubling up to 1 h (persisted).
// The SOS PIN NEVER locks out: during a lock-out only the SOS PIN is checked, so a coercer forcing tries
// can still be answered with a silent SOS, and the normal PIN cannot be brute-forced.
import { checkPin, type PinRecord } from './crypto.ts';

export interface PinRules { birthYear?: number | string | null; other?: string | null; allowDemo?: boolean }
export type PinProblem = 'length' | 'digits' | 'common' | 'repeat' | 'sequence' | 'birthyear' | 'same';

const COMMON = new Set(['1234', '0000', '1111', '1212', '7777', '1004', '2000', '4444', '2222', '6969', '9999', '3333', '5555', '6666', '1122', '1313', '8888', '4321', '2001', '1010', '123456', '000000', '111111', '654321', '121212', '123123', '112233', '159753', '147258', '2580', '0852']);
export const DEMO_PINS = { normal: '1234', sos: '9999' } as const;

export function isSequence(pin: string): boolean {
  const d = pin.split('').map(Number);
  const up = d.every((x, i) => i === 0 || x === (d[i - 1] + 1) % 10);
  const down = d.every((x, i) => i === 0 || x === (d[i - 1] + 9) % 10);
  return up || down;
}

export function pinProblems(pin: string, rules: PinRules = {}): PinProblem[] {
  const p: PinProblem[] = [];
  if (!/^\d*$/.test(pin)) p.push('digits');
  if (pin.length < 4 || pin.length > 6) p.push('length');
  if (p.length) return p;
  if (rules.allowDemo && (pin === DEMO_PINS.normal || pin === DEMO_PINS.sos)) return rules.other && rules.other === pin ? ['same'] : [];
  if (/^(\d)\1+$/.test(pin)) p.push('repeat');
  else if (isSequence(pin)) p.push('sequence');
  else if (COMMON.has(pin)) p.push('common');
  const by = rules.birthYear != null ? String(rules.birthYear) : '';
  if (by && (pin.includes(by) || (by.length === 4 && pin === by.slice(2) + by.slice(2)))) p.push('birthyear');
  if (rules.other && rules.other === pin) p.push('same');
  return p;
}

export const PIN_PROBLEM_TEXT: Record<PinProblem, { en: string; te: string; hi: string }> = {
  length: { en: 'Use 4 to 6 digits', te: '4 నుండి 6 అంకెలు వాడండి', hi: '4 से 6 अंक रखें' },
  digits: { en: 'Digits only', te: 'అంకెలు మాత్రమే', hi: 'केवल अंक' },
  common: { en: 'This PIN is too common', te: 'ఈ PIN చాలా సాధారణం', hi: 'यह PIN बहुत आम है' },
  repeat: { en: 'Avoid repeated digits like 0000', te: '0000 లాంటి ఒకే అంకెలు వద్దు', hi: '0000 जैसे दोहराए अंक न रखें' },
  sequence: { en: 'Avoid sequences like 1234', te: '1234 లాంటి వరుసలు వద్దు', hi: '1234 जैसे क्रम न रखें' },
  birthyear: { en: 'Do not use your birth year', te: 'మీ పుట్టిన సంవత్సరం వద్దు', hi: 'अपना जन्म वर्ष न रखें' },
  same: { en: 'The normal PIN and the SOS PIN must be different', te: 'సాధారణ PIN, SOS PIN వేర్వేరుగా ఉండాలి', hi: 'सामान्य PIN और SOS PIN अलग होने चाहिए' },
};

/* ── throttling ── */
export interface PinGuard { fails: number; until: number }
export const FREE_TRIES = 5;
export const MAX_LOCK_MS = 3600_000;
export const freshGuard = (): PinGuard => ({ fails: 0, until: 0 });
export const lockedFor = (g: PinGuard | null | undefined, now: number = Date.now()): number => Math.max(0, (g?.until || 0) - now);
export function recordFailure(g: PinGuard | null | undefined, now: number = Date.now()): PinGuard {
  const fails = (g?.fails || 0) + 1;
  const until = fails >= FREE_TRIES ? now + Math.min(MAX_LOCK_MS, 30_000 * 2 ** (fails - FREE_TRIES)) : 0;
  return { fails, until };
}

export interface PinRecords { real?: PinRecord | null; duress?: PinRecord | null }
export type PinResult = 'real' | 'duress' | 'wrong' | 'locked' | 'nopin';

/** Check a PIN against both records with throttling. Returns the result and the new guard to persist. */
export async function verifyPin(pin: string, records: PinRecords | null | undefined, guard: PinGuard | null | undefined, now: number = Date.now()): Promise<{ result: PinResult; guard: PinGuard }> {
  const g = guard || freshGuard();
  if (!records?.real) return { result: 'nopin', guard: g };
  const locked = lockedFor(g, now) > 0;
  // Always check the duress PIN first and in every state (it never locks out).
  if (records.duress && (await checkPin(pin, records.duress))) return { result: 'duress', guard: locked ? g : freshGuard() };
  if (locked) return { result: 'locked', guard: g };
  if (await checkPin(pin, records.real)) return { result: 'real', guard: freshGuard() };
  return { result: 'wrong', guard: recordFailure(g, now) };
}
