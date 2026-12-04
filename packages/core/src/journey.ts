// Protected journey monitor: compares each location fix with the planned route and decides, conservatively, when to
// ask "Are you safe?". Pure functions (the phone ticks them; tests run them). It NEVER starts an SOS: its strongest
// output is 'escalate', which the app turns into the coordinator's existing check-in → countdown flow, where she can
// still answer. Built to ignore GPS noise: inaccurate fixes, single outliers and short excursions do nothing.
import { distanceToPolyline, haversine, type LatLng } from './geo.ts';

export type JourneyMode = 'walk' | 'auto' | 'cab' | 'bus' | 'own';
export interface JourneyFix extends LatLng { acc?: number; t: number }
export interface JourneyPlan { mode: JourneyMode; route: LatLng[]; dest: LatLng; startedAt: number; etaMs: number; /** how long to wait for her answer before the check-in flow (default ANSWER_MS) */ answerMs?: number }
export type JourneyStatus = 'on_route' | 'off_route' | 'asking' | 'detour' | 'arrived' | 'ended';
export interface JourneyState {
  status: JourneyStatus;
  offSince: number | null; offSamples: number; maxOff: number;
  askedAt: number | null; askReason: string | null;
  detourUntil: number | null;
  bestDistToDest: number; lastProgressAt: number;
  overdueAsked: boolean;
}
export type JourneyAction = { kind: 'none' } | { kind: 'arrived' } | { kind: 'ask'; reason: string } | { kind: 'escalate'; reason: string };

/** How far from the route still counts as "on it", by mode (vehicles take parallel roads; buses detour). */
export const CORRIDOR_M: Record<JourneyMode, number> = { walk: 60, auto: 150, cab: 150, own: 150, bus: 220 };
/** How long she must be continuously off the corridor before we ask. */
export const OFF_FOR_MS: Record<JourneyMode, number> = { walk: 90_000, auto: 60_000, cab: 60_000, own: 60_000, bus: 120_000 };
/** No progress towards the destination for this long (and not arrived) → ask (e.g. a cab parked somewhere). */
export const STALL_MS: Record<JourneyMode, number> = { walk: 10 * 60_000, auto: 8 * 60_000, cab: 8 * 60_000, own: 8 * 60_000, bus: 12 * 60_000 };
export const MIN_OFF_SAMPLES = 3;
export const MAX_USEFUL_ACC_M = 100;   // fixes worse than this are ignored for deviation
export const ARRIVE_M = 75;
export const PROGRESS_M = 25;          // getting this much closer to the destination counts as progress
export const ANSWER_MS = 120_000;      // no answer to "are you safe?" within 2 min → escalate to the check-in flow
export const DETOUR_MS = 10 * 60_000;  // she said "I'm fine, taking a detour" → quiet for 10 min (or until back on route)
export const OVERDUE_FACTOR = 1.5;     // ask once when the trip takes 1.5 × ETA + 10 min

export function startJourney(plan: JourneyPlan, from: LatLng): JourneyState {
  return { status: 'on_route', offSince: null, offSamples: 0, maxOff: 0, askedAt: null, askReason: null, detourUntil: null, bestDistToDest: haversine(from, plan.dest), lastProgressAt: plan.startedAt, overdueAsked: false };
}

/** Her answer to the "are you safe?" question. 'safe' = legitimate detour / stop; 'help' = escalate now. */
export function answerJourney(s: JourneyState, answer: 'safe' | 'help', now: number): { state: JourneyState; action: JourneyAction } {
  if (answer === 'help') return { state: { ...s, status: 'asking', askedAt: s.askedAt ?? now }, action: { kind: 'escalate', reason: 'She asked for help during the journey' } };
  return { state: { ...s, status: 'detour', askedAt: null, askReason: null, detourUntil: now + DETOUR_MS, offSince: null, offSamples: 0, lastProgressAt: now }, action: { kind: 'none' } };
}

export function endJourney(s: JourneyState): JourneyState { return { ...s, status: 'ended' }; }

/** Feed every location fix (and call with fix = null on a timer so "no answer" can be noticed). */
export function tickJourney(s: JourneyState, plan: JourneyPlan, fix: JourneyFix | null, now: number): { state: JourneyState; action: JourneyAction } {
  if (s.status === 'arrived' || s.status === 'ended') return { state: s, action: { kind: 'none' } };
  // an open question with no answer → hand over to the coordinator's check-in flow (once)
  if (s.status === 'asking') {
    if (s.askedAt != null && now - s.askedAt > (plan.answerMs ?? ANSWER_MS)) return { state: { ...s, askedAt: null }, action: { kind: 'escalate', reason: `No answer to "are you safe?" (${s.askReason})` } };
    return { state: s, action: { kind: 'none' } };
  }
  if (!fix) return { state: s, action: { kind: 'none' } };

  const toDest = haversine(fix, plan.dest);
  if (toDest <= ARRIVE_M + Math.min(fix.acc ?? 0, 50)) return { state: { ...s, status: 'arrived' }, action: { kind: 'arrived' } };

  let next = { ...s };
  if (toDest < s.bestDistToDest - PROGRESS_M) { next.bestDistToDest = toDest; next.lastProgressAt = now; }
  if (next.status === 'detour' && next.detourUntil != null && now > next.detourUntil) next = { ...next, status: 'on_route', detourUntil: null };

  // deviation: use the most favourable reading of an inaccurate fix; ignore very inaccurate ones
  const usable = (fix.acc ?? 0) <= MAX_USEFUL_ACC_M;
  const off = usable ? Math.max(0, distanceToPolyline(fix, plan.route) - (fix.acc ?? 0)) : 0;
  const corridor = CORRIDOR_M[plan.mode];
  if (usable && off > corridor) {
    next.offSince = next.offSince ?? now; next.offSamples += 1; next.maxOff = Math.max(next.maxOff, off);
    if (next.status !== 'detour') next.status = 'off_route';
  } else if (usable) {
    next.offSince = null; next.offSamples = 0; next.maxOff = 0;
    if (next.status === 'off_route' || next.status === 'detour') next.status = 'on_route';
    if (next.status === 'on_route') next.detourUntil = null;
  }

  const ask = (reason: string) => ({ state: { ...next, status: 'asking' as const, askedAt: now, askReason: reason }, action: { kind: 'ask' as const, reason } });
  if (next.status === 'off_route' && next.offSince != null && next.offSamples >= MIN_OFF_SAMPLES && now - next.offSince >= OFF_FOR_MS[plan.mode]) {
    return ask(`Off the planned route by about ${Math.round(next.maxOff)} m for ${Math.round((now - next.offSince) / 60_000) || 1} min`);
  }
  if (next.status !== 'detour' && now - next.lastProgressAt >= STALL_MS[plan.mode]) {
    return ask(`No progress towards the destination for ${Math.round((now - next.lastProgressAt) / 60_000)} min`);
  }
  if (!next.overdueAsked && now > plan.startedAt + plan.etaMs * OVERDUE_FACTOR + 10 * 60_000) {
    next.overdueAsked = true;
    return ask('The journey is taking much longer than planned');
  }
  return { state: next, action: { kind: 'none' } };
}
