// Arrival timer ("dead man's switch", zero-signal layer 1): if you don't check in by ETA + grace, your
// contacts are alerted. Pure state functions; the phone ticks them and the optional server mirrors them.

export interface ArrivalTimer { startedAt: number; endsAt: number; minutes: number; dest: string; status: 'running' | 'arrived' | 'alerted' | 'cancelled'; arrivedAt?: number; alertedAt?: number }

export const GRACE_MS = 10 * 60_000;
export const DEMO_GRACE_MS = 20_000;
/** In fast demo, 1 minute of ETA is 6 seconds. */
export const etaMs = (minutes: number, fastDemo: boolean): number => (fastDemo ? minutes * 6_000 : minutes * 60_000);

export function startArrival(minutes: number, dest: string, now: number, fastDemo = false): ArrivalTimer {
  return { startedAt: now, endsAt: now + etaMs(minutes, fastDemo), minutes, dest, status: 'running' };
}
export const checkInArrival = (t: ArrivalTimer, now: number): ArrivalTimer => (t.status === 'running' ? { ...t, status: 'arrived', arrivedAt: now } : t);
export const cancelArrival = (t: ArrivalTimer): ArrivalTimer => ({ ...t, status: 'cancelled' });

/** Returns 'alert' exactly once, when ETA + grace has passed without a check-in. */
export function tickArrival(t: ArrivalTimer, now: number, fastDemo = false): { timer: ArrivalTimer; action: 'none' | 'remind' | 'alert' } {
  if (t.status !== 'running') return { timer: t, action: 'none' };
  const grace = fastDemo ? DEMO_GRACE_MS : GRACE_MS;
  if (now > t.endsAt + grace) return { timer: { ...t, status: 'alerted', alertedAt: now }, action: 'alert' };
  if (now > t.endsAt) return { timer: t, action: 'remind' };
  return { timer: t, action: 'none' };
}
export const remainingMs = (t: ArrivalTimer, now: number): number => Math.max(0, t.endsAt - now);
