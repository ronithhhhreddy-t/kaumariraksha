// Is her finger on a hold-for-SOS button? A page that swaps the button for something else once the SOS runs must wait for
// the lift: a button removed under a finger never hears it, and the next tap is lost.
import { useSyncExternalStore } from 'react';

let down = false;
const subs = new Set<() => void>();
export function setFinger(on: boolean) { if (down === on) return; down = on; [...subs].forEach((f) => f()); }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useFingerDown = () => useSyncExternalStore(subscribe, () => down, () => down);
