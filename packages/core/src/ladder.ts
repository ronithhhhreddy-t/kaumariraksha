// Escalation ladder: contact 1 → contact 2 → contact 3 → 112, every 2 minutes (20 s in fast demo) until
// somebody acknowledges ("I'm on it"). Pure functions over a small state object so the phone, the watch
// and the server edge function all compute the same schedule.

export interface LadderContact { name: string; phone: string; order?: number }
export interface LadderState { index: number; startedAt: number; lastStepAt: number; ackBy: string | null; ackAt?: number | null; history: { index: number; t: number }[] }
export interface LadderTarget { index: number; kind: 'contact' | 'emergency'; name: string; phone: string }

export const LADDER_INTERVAL_MS = 120_000;
export const LADDER_DEMO_INTERVAL_MS = 20_000;
export const intervalMs = (fastDemo: boolean): number => (fastDemo ? LADDER_DEMO_INTERVAL_MS : LADDER_INTERVAL_MS);

export const sortContacts = <T extends LadderContact>(c: T[]): T[] => [...c].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

export function startLadder(now: number): LadderState {
  return { index: 0, startedAt: now, lastStepAt: now, ackBy: null, ackAt: null, history: [{ index: 0, t: now }] };
}

/** Who is being alerted at a given ladder index (index == contacts.length means the emergency number). */
export function targetAt(index: number, contacts: LadderContact[], emergency = '112'): LadderTarget {
  const sorted = sortContacts(contacts);
  if (index < sorted.length) return { index, kind: 'contact', name: sorted[index].name, phone: sorted[index].phone };
  return { index: sorted.length, kind: 'emergency', name: emergency, phone: emergency };
}

/** Advance if the interval has passed with no acknowledgement. Returns the same object when nothing changes. */
export function tickLadder(s: LadderState, contacts: LadderContact[], now: number, interval: number): LadderState {
  if (s.ackBy) return s;
  if (s.index >= contacts.length) return s; // already at 112
  if (now - s.lastStepAt < interval) return s;
  const index = s.index + 1;
  return { ...s, index, lastStepAt: now, history: [...s.history, { index, t: now }] };
}

export function acknowledge(s: LadderState, by: string, now: number): LadderState {
  return s.ackBy ? s : { ...s, ackBy: by, ackAt: now };
}

/** Milliseconds until the next step, or null when acknowledged / at the end. */
export function ladderEta(s: LadderState, contacts: LadderContact[], now: number, interval: number): number | null {
  if (s.ackBy || s.index >= contacts.length) return null;
  return Math.max(0, s.lastStepAt + interval - now);
}

/** The whole planned schedule from the start, for the status sheet ("21:44 Ravi · 21:46 112"). */
export function schedule(contacts: LadderContact[], startedAt: number, interval: number, emergency = '112'): { at: number; target: LadderTarget }[] {
  const out: { at: number; target: LadderTarget }[] = [];
  for (let i = 0; i <= contacts.length; i++) out.push({ at: startedAt + i * interval, target: targetAt(i, contacts, emergency) });
  return out;
}
