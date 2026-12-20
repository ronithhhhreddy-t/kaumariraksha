// Location for every screen. A position is only ever one this phone really measured: with no permission and no
// earlier fix the answer is null ("location unknown"), never an invented place. GPS never blocks an SOS: the last
// known fix is used at once, labelled with its age and accuracy, and a better one follows.
// Simulated positions exist only in the internal test build (settings.demo, see src/platform/test-build.ts).
import * as Location from 'expo-location';
import type { Fix } from '@mother/core';
import { getState } from '../state/store';
import { log } from './log';

let last: Fix | null = null;
let sim: Fix | null = null;

const demoFix = (): Fix => ({ lat: 17.7231, lng: 83.3012, acc: 15, t: Date.now(), demo: true, src: 'demo' });
export const usingDemo = () => getState().settings.demo && getState().settings.useDemoLocation;
export function setSimulated(f: { lat: number; lng: number } | null) { sim = f ? { ...f, acc: 15, demo: true, t: Date.now(), src: 'demo' } : null; }

const toFix = (p: Location.LocationObject, src: 'gps' | 'last'): Fix => ({
  lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy == null ? undefined : Math.round(p.coords.accuracy), t: p.timestamp,
  heading: p.coords.heading, speed: p.coords.speed, src,
});

export async function ensurePermission(background = false): Promise<boolean> {
  const fg = await Location.getForegroundPermissionsAsync();
  let ok = fg.granted || (await Location.requestForegroundPermissionsAsync()).granted;
  if (ok && background) {
    const bg = await Location.getBackgroundPermissionsAsync();
    ok = bg.granted || (await Location.requestBackgroundPermissionsAsync()).granted || ok;
  }
  return ok;
}

/** The newest real position already in memory (no waiting). */
export const cachedFix = (maxAgeMs = 120_000): Fix | null => (usingDemo() ? demoFix() : last && Date.now() - (last.t ?? 0) <= maxAgeMs ? last : null);

/** What Android / iOS already knows, in a few milliseconds. null when nothing is known or permission is off. */
export async function lastKnownFix(maxAgeMs = 30 * 60_000): Promise<Fix | null> {
  if (usingDemo()) return demoFix();
  try {
    if (!(await Location.getForegroundPermissionsAsync()).granted) return null;
    const lk = await Location.getLastKnownPositionAsync({ maxAge: maxAgeMs });
    return lk ? toFix(lk, Date.now() - lk.timestamp < 20_000 ? 'gps' : 'last') : null;
  } catch { return null; }
}

/** A current position within the time limit, else the last known one, else null (never a made-up place). */
export async function currentFix(timeoutMs = 6000): Promise<Fix | null> {
  if (usingDemo()) return { ...(sim || demoFix()), t: Date.now() };
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted) return last ? { ...last, src: 'last' } : null;
    const p = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((r) => setTimeout(() => r(null), timeoutMs)),
    ]);
    if (p) { last = toFix(p, 'gps'); return last; }
  } catch (e) { log.warn('location', 'current position failed', e); }
  return (await lastKnownFix()) ?? (last ? { ...last, src: 'last' } : null);
}

/** For screens: what the phone already knows at once, then the current position. `cb(null)` only when there is none at all. */
export async function quickFix(cb: (f: Fix | null) => void, timeoutMs = 8000): Promise<void> {
  const first = cachedFix() ?? (await lastKnownFix());
  if (first) cb(first);
  const now = await currentFix(timeoutMs).catch(() => null);
  if (now || !first) cb(now);
}

/** Watch position at an interval; returns a stop function. It never opens a permission dialog: during an SOS a
 *  system dialog (or Android's settings page for "Allow all the time") would cover the screen she needs. */
export async function watchFixes(intervalMs: number, cb: (f: Fix) => void): Promise<() => void> {
  if (usingDemo()) {
    cb({ ...(sim || demoFix()), t: Date.now() });
    const iv = setInterval(() => cb({ ...(sim || demoFix()), t: Date.now() }), intervalMs);
    return () => clearInterval(iv);
  }
  if (!(await Location.getForegroundPermissionsAsync()).granted) { if (last) cb({ ...last, src: 'last' }); return () => {}; }
  const sub = await Location.watchPositionAsync({ accuracy: intervalMs <= 5000 ? Location.Accuracy.BestForNavigation : Location.Accuracy.Balanced, timeInterval: intervalMs, distanceInterval: 0 }, (p) => {
    last = toFix(p, 'gps');
    cb(last);
  });
  return () => sub.remove();
}
