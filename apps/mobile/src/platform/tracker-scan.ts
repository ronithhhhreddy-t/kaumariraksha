// Tracker Scan session: keeps scanning while she moves between screens ("Watch while I travel"), records where she
// was when each tag was seen, and lets the screen subscribe. The native scanners only report Bluetooth adverts;
// @mother/core's tracker.ts decides what is a tracker and whether it is following her.
import { PermissionsAndroid, Platform } from 'react-native';
import { tracker } from '@mother/core';
import { ble, type BleState } from '../../modules/mother-native';
import { getState, update } from '../state/store';
import { currentFix, watchFixes } from './location';

type Fix = { lat: number; lng: number };
export interface ScanSnapshot {
  running: boolean;
  travel: boolean;
  state: BleState | 'no-native';
  error: string | null;
  startedAt: number | null;
  /** Bluetooth devices heard in this session (all kinds), to show the scan is really working */
  heard: number;
  reports: tracker.TrackerReport[];
  /** every other Bluetooth device heard, strongest first: shown with its real name, or "Unknown Bluetooth device" */
  others: Other[];
  example: boolean;
}
export interface Other { id: string; info: tracker.AdvertInfo; rssi: number; firstAt: number; lastAt: number }

let sightings: tracker.Sighting[] = [];
const heardIds = new Set<string>();
const others = new Map<string, Other>();
let fix: Fix | null = null;
let snap: ScanSnapshot = { running: false, travel: false, state: ble ? 'unknown' : 'no-native', error: null, startedAt: null, heard: 0, reports: [], others: [], example: false };
const subs = new Set<(s: ScanSnapshot) => void>();
let unsub: (() => void)[] = [];
let stopFixes: (() => void) | null = null;

const ignored = () => getState().trackerIgnore ?? [];
function emit(p: Partial<ScanSnapshot> = {}) {
  const trackers = new Set(sightings.map((x) => x.key));
  const list = [...others.values()].filter((o) => !trackers.has(o.id)).sort((a, b) => b.rssi - a.rssi).slice(0, 25);
  snap = { ...snap, ...p, heard: heardIds.size, reports: tracker.assessTrackers(sightings, ignored()), others: list };
  subs.forEach((f) => f(snap));
}
export const scanSnapshot = () => snap;
export function subscribeScan(fn: (s: ScanSnapshot) => void) { subs.add(fn); fn(snap); return () => { subs.delete(fn); }; }

async function androidPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const P = PermissionsAndroid.PERMISSIONS;
  const want = Number(Platform.Version) >= 31 ? [P.BLUETOOTH_SCAN, P.ACCESS_FINE_LOCATION] : [P.ACCESS_FINE_LOCATION];
  const r = await PermissionsAndroid.requestMultiple(want);
  return want.every((p) => r[p] === PermissionsAndroid.RESULTS.GRANTED);
}

export async function startScan(travel = snap.travel): Promise<ScanSnapshot> {
  if (!ble) { emit({ state: 'no-native', error: null }); return snap; }
  if (!(await androidPermissions())) { emit({ state: 'denied', running: false }); return snap; }
  if (!snap.running) {
    unsub.forEach((u) => u()); unsub = [];
    const a = ble.onAdverts((list) => {
      const at = Date.now();
      let changed = false;
      for (const adv of list) {
        heardIds.add(adv.id);
        const s = tracker.toSighting(adv, at, fix);
        if (s) { sightings = tracker.addSighting(sightings, s); changed = true; }
        else {
          const o = others.get(adv.id);
          const info = tracker.describeAdvert(adv);
          others.set(adv.id, { id: adv.id, info: o && info.confidence === 'low' ? o.info : info, rssi: o && at - o.lastAt < 15_000 ? Math.max(o.rssi, adv.rssi) : adv.rssi, firstAt: o?.firstAt ?? at, lastAt: at });
        }
      }
      if (changed || list.length) emit();
    });
    const b = ble.onState((s) => emit({ state: s.state, running: s.running, error: s.error ?? null }));
    if (a) unsub.push(() => a.remove());
    if (b) unsub.push(() => b.remove());
  }
  fix = await currentFix(4000).catch(() => null);
  const r = await ble.start();
  emit({ running: r.running, state: r.state ?? 'unknown', startedAt: snap.startedAt ?? Date.now(), error: null });
  await setTravel(travel);
  return snap;
}

/** "Watch while I travel": also follow her location (every 30 s) so the app can tell a tag that MOVES with her. */
export async function setTravel(on: boolean) {
  stopFixes?.(); stopFixes = null;
  if (on && snap.running) stopFixes = await watchFixes(30_000, (f) => { fix = { lat: f.lat, lng: f.lng }; });
  emit({ travel: on });
}

export async function stopScan() {
  stopFixes?.(); stopFixes = null;
  if (ble) await ble.stop();
  unsub.forEach((u) => u()); unsub = [];
  emit({ running: false, travel: false });
}

/** Forget this session's sightings (a fresh start). */
export function clearScan() { sightings = []; heardIds.clear(); others.clear(); emit({ startedAt: snap.running ? Date.now() : null, example: false }); }

export function markMine(key: string) {
  update((s) => ({ trackerIgnore: [...new Set([...(s.trackerIgnore ?? []), key])] }));
  emit();
}
export function forgetMine() { update(() => ({ trackerIgnore: [] })); emit(); }

/** Demo mode only: fill the list with an example of what a following tag looks like (clearly marked "Example"). */
export function loadExample() {
  const now = Date.now();
  const at = (min: number) => now - min * 60_000;
  sightings = [
    ...[0, 4, 9, 14, 18].map((m, i) => ({ key: 'example-follow', brand: 'apple' as const, at: at(18 - m), rssi: -60 + i, fix: { lat: 17.7231 + i * 0.003, lng: 83.3012 + i * 0.002 } })),
    ...[0, 5].map((m) => ({ key: 'example-watch', brand: 'tile' as const, at: at(6 - m), rssi: -78, fix: null })),
    { key: 'example-nearby', brand: 'samsung' as const, at: at(0), rssi: -88, fix: null },
  ];
  emit({ example: true });
}

/** Plain-text evidence for the vault or a complaint. */
export function evidenceText(r: tracker.TrackerReport): string {
  const t = (ms: number) => new Date(ms).toLocaleString('en-IN');
  return [
    `Tracker found by MOTHER:001 Tracker Scan`,
    `Type: ${r.info?.label ?? tracker.TRACKER_BRANDS[r.brand].en}`,
    r.info ? `Maker: ${r.info.maker ?? 'not broadcast'} · identification confidence: ${r.info.confidence}${r.info.detail ? ` · ${r.info.detail}` : ''}` : '',
    `Device id seen by this phone: ${r.key}`,
    `First seen: ${t(r.firstAt)} · last seen: ${t(r.lastAt)} (${r.minutes} separate minutes)`,
    r.movedM ? `I moved about ${r.movedM} m while it kept appearing.` : 'Location movement not recorded.',
    `Strongest signal ${r.strongestRssi} dBm (${r.proximity}).`,
  ].filter(Boolean).join('\n');
}
