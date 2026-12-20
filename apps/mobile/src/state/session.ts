// In-memory session lock (never persisted). With a disguise on, MOTHER:001 opens as the decoy and only the
// normal PIN unlocks the real app. The app re-locks after 60 s in the background, or at once when the phone
// is flipped face-down (panic close).
let unlocked = false;
let backgroundAt = 0;
const subs = new Set<() => void>();
export const isUnlocked = () => unlocked;
export function setUnlocked(v: boolean) { unlocked = v; subs.forEach((f) => f()); }
export const onSession = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const markBackground = () => { backgroundAt = Date.now(); };
export const shouldRelock = () => backgroundAt > 0 && Date.now() - backgroundAt > 60_000;

/** Phone lying on its screen. The two systems report gravity with opposite signs: lying on its back, Android reads
 *  z = +1 and iOS z = −1. (Reading Android with the iOS sign locked the app whenever the phone lay normally on a table,
 *  so the decoy came back right after every correct PIN.) */
export const faceDown = (a: { x: number; y: number; z: number }, os: string): boolean =>
  (os === 'android' ? -a.z : a.z) > 0.92 && Math.abs(a.x) < 0.3 && Math.abs(a.y) < 0.3;
