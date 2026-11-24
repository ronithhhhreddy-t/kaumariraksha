// Location for every screen. Demo mode simulates a position in Visakhapatnam so the map, score and compass
// make sense anywhere. GPS never blocks an SOS: last known / network fix is used and its accuracy is shown.
import * as Location from 'expo-location';
import { PILOT_CITY, type Fix } from '@mother/core';
import { getState } from '../state/store';

let last: Fix | null = null;
let sim: Fix | null = null;

export const demoFix = (): Fix => ({ lat: 17.7231, lng: 83.3012, acc: 15, t: Date.now(), demo: true, src: 'demo' });
export const usingDemo = () => getState().settings.demo && getState().settings.useDemoLocation;
export function setSimulated(f: { lat: number; lng: number } | null) { sim = f ? { ...f, acc: 15, demo: true, t: Date.now(), src: 'demo' } : null; }

export async function ensurePermission(background = false): Promise<boolean> {
  const fg = await Location.getForegroundPermissionsAsync();
  let ok = fg.granted || (await Location.requestForegroundPermissionsAsync()).granted;
  if (ok && background) {
    const bg = await Location.getBackgroundPermissionsAsync();
    ok = bg.granted || (await Location.requestBackgroundPermissionsAsync()).granted || ok;
  }
  return ok;
}

export async function currentFix(timeoutMs = 6000): Promise<Fix> {
  if (usingDemo()) return { ...(sim || demoFix()), t: Date.now() };
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted) return last || { ...demoFix(), src: 'last' };
    const p = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((r) => setTimeout(() => r(null), timeoutMs)),
    ]);
    if (p) { last = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy ?? 0), t: p.timestamp, heading: p.coords.heading, speed: p.coords.speed, src: 'gps' }; return last; }
    const lk = await Location.getLastKnownPositionAsync();
    if (lk) return { lat: lk.coords.latitude, lng: lk.coords.longitude, acc: Math.round(lk.coords.accuracy ?? 999), t: lk.timestamp, src: 'last' };
  } catch { /* fall through */ }
  return last || { ...PILOT_CITY, acc: 5000, t: Date.now(), src: 'last' };
}

/** Watch position at an interval; returns a stop function. */
export async function watchFixes(intervalMs: number, cb: (f: Fix) => void): Promise<() => void> {
  if (usingDemo()) {
    cb({ ...(sim || demoFix()), t: Date.now() });
    const iv = setInterval(() => cb({ ...(sim || demoFix()), t: Date.now() }), intervalMs);
    return () => clearInterval(iv);
  }
  const ok = await ensurePermission(true);
  if (!ok) { cb(await currentFix()); return () => {}; }
  const sub = await Location.watchPositionAsync({ accuracy: intervalMs <= 5000 ? Location.Accuracy.BestForNavigation : Location.Accuracy.Balanced, timeInterval: intervalMs, distanceInterval: 0 }, (p) => {
    last = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy ?? 0), t: p.timestamp, src: 'gps' };
    cb(last);
  });
  return () => sub.remove();
}
