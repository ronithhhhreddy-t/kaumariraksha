// Tracker Scan logic (shared by the iPhone, Android and web apps). The native side only reports Bluetooth LE
// advertisements; this file decides (1) whether an advertisement comes from a known item tracker and (2) whether
// a tracker seems to be MOVING WITH HER, the pattern that matters for stalking, instead of merely being nearby
// (cafés and buses are full of other people's tags).
//
// Signatures (public specs and published research):
//   • Apple Find My (AirTag and Find My accessories away from their owner): manufacturer 0x004C, type byte 0x12
//   • Detecting Unwanted Location Trackers (DULT, the Apple–Google standard): service 0xFCB2
//   • Samsung SmartTag (offline finding): service 0xFD5A
//   • Tile: service 0xFEED or 0xFEEC
//   • Chipolo: service 0xFE33
//   • Google Find My Device network tags: Eddystone service 0xFEAA with frame type 0x40 / 0x41
// A tag that keeps rotating its address cannot be followed across rotations; within one scan session the address
// is stable (AirTags away from their owner rotate about once a day), which is enough for "is it following me now".
import { haversine } from './geo.ts';

export type TrackerBrand = 'apple' | 'dult' | 'samsung' | 'tile' | 'chipolo' | 'google' | 'pebblebee';
export type L3 = { en: string; te: string; hi: string };

export const TRACKER_BRANDS: Record<TrackerBrand, L3> = {
  apple: { en: 'AirTag / Find My tracker', te: 'AirTag / Find My ట్రాకర్', hi: 'AirTag / Find My ट्रैकर' },
  dult: { en: 'Item tracker (Apple–Google standard)', te: 'ఐటమ్ ట్రాకర్', hi: 'आइटम ट्रैकर' },
  samsung: { en: 'Samsung SmartTag', te: 'Samsung SmartTag', hi: 'Samsung SmartTag' },
  tile: { en: 'Tile tracker', te: 'Tile ట్రాకర్', hi: 'Tile ट्रैकर' },
  chipolo: { en: 'Chipolo tracker', te: 'Chipolo ట్రాకర్', hi: 'Chipolo ट्रैकर' },
  google: { en: 'Google Find My tag', te: 'Google Find My ట్యాగ్', hi: 'Google Find My टैग' },
  pebblebee: { en: 'Pebblebee tracker', te: 'Pebblebee ట్రాకర్', hi: 'Pebblebee ट्रैकर' },
};

/** One advertisement as the native scanners report it. UUIDs may be 16-bit ("FEED") or full 128-bit strings. */
export interface BleAdvert {
  id: string;
  name?: string | null;
  rssi: number;
  serviceUuids?: string[];
  /** service UUID → payload as hex */
  serviceData?: Record<string, string>;
  /** manufacturer-specific data: company id + payload as hex (without the company id) */
  manufacturer?: { id: number; hex: string }[];
}

const BASE = '-0000-1000-8000-00805f9b34fb';
/** "0000feed-0000-1000-8000-00805f9b34fb" / "FEED" / "0xFEED" → "feed" (16-bit form when it is a base UUID). */
export function shortUuid(u: string): string {
  const s = u.trim().toLowerCase().replace(/^0x/, '');
  if (s.length === 36 && s.endsWith(BASE) && s.startsWith('0000')) return s.slice(4, 8);
  return s;
}

/** Which tracker brand an advertisement belongs to, or null if it is not a known item tracker. */
export function trackerBrand(a: BleAdvert): TrackerBrand | null {
  const uuids = new Set([...(a.serviceUuids ?? []), ...Object.keys(a.serviceData ?? {})].map(shortUuid));
  for (const m of a.manufacturer ?? []) if (m.id === 0x004c && m.hex.toLowerCase().startsWith('12')) return 'apple';
  if (uuids.has('fcb2')) return 'dult';
  if (uuids.has('fd5a')) return 'samsung';
  if (uuids.has('feed') || uuids.has('feec')) return 'tile';
  if (uuids.has('fe33')) return 'chipolo';
  if (uuids.has('fa25')) return 'pebblebee'; // service UUID as used by AirGuard (seemoo-lab, Apache-2.0)
  const ed = Object.entries(a.serviceData ?? {}).find(([k]) => shortUuid(k) === 'feaa')?.[1]?.toLowerCase();
  if (ed && (ed.startsWith('40') || ed.startsWith('41'))) return 'google';
  return null;
}

export interface Sighting { key: string; brand: TrackerBrand; at: number; rssi: number; fix?: { lat: number; lng: number } | null; info?: AdvertInfo }

/** Bluetooth SIG company identifiers of makers whose devices are common around her (assigned numbers list). */
const COMPANY: Record<number, string> = { 0x004c: 'Apple', 0x0006: 'Microsoft', 0x0075: 'Samsung', 0x00e0: 'Google', 0x012d: 'Sony', 0x009e: 'Bose', 0x0087: 'Garmin', 0x038f: 'Xiaomi' };

/** What the scan can honestly say about one advertisement. */
export interface AdvertInfo {
  /** what to call it on screen: the device's own name, a tracker type, or "Unknown Bluetooth device" */
  label: string;
  /** the name the device broadcasts, if any */
  name: string | null;
  maker: string | null;
  /** high: a published tracker signature; medium: a maker id or a broadcast name; low: nothing identifying */
  confidence: 'high' | 'medium' | 'low';
  /** technical summary for evidence: company id, service UUIDs, Find My status */
  detail: string;
}

/** Apple Find My ("offline finding") adverts carry a status byte whose bits 4–5 say what kind of device sent it
 *  (as read by AirGuard, seemoo-lab, Apache-2.0): 1 AirTag, 2 third-party Find My accessory, 3 AirPods, 0 an Apple
 *  phone / tablet / computer. Only the first two are item trackers; the others are someone's own gadgets. */
export function appleFindMyKind(a: BleAdvert): 'airtag' | 'accessory' | 'airpods' | 'apple-device' | null {
  const m = (a.manufacturer ?? []).find((x) => x.id === 0x004c && x.hex.toLowerCase().startsWith('12'));
  if (!m) return null;
  const status = parseInt(m.hex.slice(4, 6), 16);
  if (Number.isNaN(status)) return 'apple-device';
  return (['apple-device', 'airtag', 'accessory', 'airpods'] as const)[(status & 0x30) >> 4];
}

const APPLE_LABEL = { airtag: 'Apple AirTag', accessory: 'Find My accessory (non-Apple tag)', airpods: 'AirPods (Find My mode)', 'apple-device': 'Apple phone / tablet / computer (Find My mode)' } as const;

export function describeAdvert(a: BleAdvert): AdvertInfo {
  const name = a.name?.trim() || null;
  const maker = (a.manufacturer ?? []).map((m) => COMPANY[m.id]).find(Boolean) ?? null;
  const uuids = [...new Set([...(a.serviceUuids ?? []), ...Object.keys(a.serviceData ?? {})].map(shortUuid))];
  const ids = (a.manufacturer ?? []).map((m) => `0x${m.id.toString(16).padStart(4, '0')}`);
  const apple = appleFindMyKind(a);
  const detail = [ids.length ? `company ${ids.join(', ')}` : '', uuids.length ? `services ${uuids.slice(0, 4).join(', ')}` : '',
    apple ? `Find My status 0x${(a.manufacturer ?? []).find((x) => x.id === 0x004c)!.hex.slice(4, 6) || '??'}` : ''].filter(Boolean).join(' · ');
  const brand = trackerBrand(a);
  if (apple) return { label: name ? `${APPLE_LABEL[apple]}: ${name}` : APPLE_LABEL[apple], name, maker: apple === 'accessory' ? null : 'Apple', confidence: 'high', detail };
  if (brand) return { label: name ? `${TRACKER_BRANDS[brand].en}: ${name}` : TRACKER_BRANDS[brand].en, name, maker: maker ?? ({ dult: null, samsung: 'Samsung', tile: 'Tile', chipolo: 'Chipolo', google: null, apple: 'Apple', pebblebee: 'Pebblebee' } as const)[brand], confidence: 'high', detail };
  if (name) return { label: name, name, maker, confidence: 'medium', detail };
  if (maker) return { label: `${maker} device (no name broadcast)`, name, maker, confidence: 'medium', detail };
  return { label: 'Unknown Bluetooth device', name: null, maker: null, confidence: 'low', detail };
}
export type TrackerVerdict = 'following' | 'watch' | 'nearby';
export interface TrackerReport {
  key: string;
  brand: TrackerBrand;
  firstAt: number;
  lastAt: number;
  /** separate minutes in which it was seen */
  minutes: number;
  /** how far SHE moved while this tag kept appearing (metres; 0 without location) */
  movedM: number;
  strongestRssi: number;
  verdict: TrackerVerdict;
  /** rough distance from signal strength */
  proximity: 'very close' | 'close' | 'in the area';
  /** latest description of the device (name, maker, confidence) */
  info?: AdvertInfo;
}

export const FOLLOW_RULES = { minSpanMs: 10 * 60_000, minMinutes: 3, minMovedM: 300, longSpanMs: 30 * 60_000, watchSpanMs: 4 * 60_000 } as const;

/**
 * Group sightings per tag and decide:
 *   following — seen in ≥ 3 separate minutes over ≥ 10 min AND (she moved ≥ 300 m OR it lasted ≥ 30 min)
 *   watch     — seen in ≥ 2 separate minutes over ≥ 4 min (keep scanning)
 *   nearby    — everything else (most tags around you belong to other people)
 * Tags she marked as her own are skipped. Most worrying first.
 */
export function assessTrackers(sightings: Sighting[], ignore: Iterable<string> = []): TrackerReport[] {
  const skip = new Set(ignore);
  const by = new Map<string, Sighting[]>();
  for (const s of sightings) if (!skip.has(s.key)) by.set(s.key, [...(by.get(s.key) ?? []), s]);
  const out: TrackerReport[] = [];
  for (const [key, list] of by) {
    list.sort((a, b) => a.at - b.at);
    const firstAt = list[0].at;
    const lastAt = list[list.length - 1].at;
    const minutes = new Set(list.map((s) => Math.floor(s.at / 60_000))).size;
    const fixes = list.map((s) => s.fix).filter((f): f is { lat: number; lng: number } => Boolean(f));
    let movedM = 0;
    for (let i = 0; i < fixes.length; i++) for (let j = i + 1; j < fixes.length; j++) movedM = Math.max(movedM, haversine(fixes[i], fixes[j]));
    const span = lastAt - firstAt;
    const strongestRssi = Math.max(...list.map((s) => s.rssi));
    const R = FOLLOW_RULES;
    const verdict: TrackerVerdict = span >= R.minSpanMs && minutes >= R.minMinutes && (movedM >= R.minMovedM || span >= R.longSpanMs) ? 'following'
      : span >= R.watchSpanMs && minutes >= 2 ? 'watch' : 'nearby';
    out.push({ key, brand: list[0].brand, info: [...list].reverse().find((x) => x.info)?.info, firstAt, lastAt, minutes, movedM: Math.round(movedM), strongestRssi, verdict,
      proximity: strongestRssi >= -55 ? 'very close' : strongestRssi >= -72 ? 'close' : 'in the area' });
  }
  const rank = { following: 0, watch: 1, nearby: 2 } as const;
  return out.sort((a, b) => rank[a.verdict] - rank[b.verdict] || b.strongestRssi - a.strongestRssi);
}

/** Turn an advertisement into a sighting (null when it is not a tracker). */
export function toSighting(a: BleAdvert, at: number, fix?: { lat: number; lng: number } | null): Sighting | null {
  const brand = trackerBrand(a);
  if (!brand) return null;
  // an iPhone / iPad / Mac in Find My mode is someone's own gadget, not an item tracker: listed with other devices.
  // AirPods stay: Apple's own unwanted-tracking alerts cover them too.
  if (appleFindMyKind(a) === 'apple-device') return null;
  return { key: a.id, brand, at, rssi: a.rssi, fix: fix ?? null, info: describeAdvert(a) };
}

/** Keep the last `keepMs` of sightings and at most one per tag per 15 s (scanners report the same tag many times a second). */
export function addSighting(list: Sighting[], s: Sighting, keepMs = 3 * 60 * 60_000): Sighting[] {
  const recent = list.filter((x) => s.at - x.at <= keepMs);
  const last = recent.findLast?.((x) => x.key === s.key) ?? [...recent].reverse().find((x) => x.key === s.key);
  if (last && s.at - last.at < 15_000) { if (s.rssi > last.rssi) last.rssi = s.rssi; if (s.info) last.info = s.info; return recent; }
  return [...recent, s];
}
