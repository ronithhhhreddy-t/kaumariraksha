// Nearby safety alerts: which REAL records apply to where she is now, worded with where each came from.
// Sources (never invented, never demo-seeded):
//   official_bulletin  · a district bulletin a district admin published (bulletins.status = 'live'); area-wide
//   community_report   · a route report from a user that a moderator approved (safe_route_reports 'approved');
//                        shown as "reported by users, reviewed" — NEVER as police or official information
// Rules: expired / not-yet-started / old reports are dropped; a poor or old GPS fix never triggers a point alert;
// data fetched long ago is marked "may be out of date"; sensitivity only widens the "approaching" ring.
import { haversine } from './geo.ts';

export type AlertOrigin = 'official_bulletin' | 'community_report';
export interface AlertRecord {
  id: string; origin: AlertOrigin; title: string; severity?: 'yellow' | 'orange' | 'red'; kind?: string;
  lat?: number; lng?: number; district?: string; startsAt?: number; endsAt?: number; createdAt: number;
}
export interface AlertFix { lat: number; lng: number; acc: number | null; t: number }
export type Sensitivity = 'low' | 'normal' | 'high';
export interface NearbyAlert {
  id: string; origin: AlertOrigin; verification: 'official' | 'user_reported_reviewed'; title: string; severity?: string; kind?: string;
  trigger: 'inside' | 'approaching' | 'in_your_district'; distanceM: number | null; radiusM: number | null; ageMs: number; stale: boolean;
  action: 'read_bulletin' | 'stay_alert_or_reroute' | 'note_only';
}
export type NearbyStatus = 'ok' | 'none_nearby' | 'no_location' | 'old_location' | 'poor_gps' | 'no_data';

export const REPORT_RADIUS_M = 150;
export const APPROACH_M: Record<Sensitivity, number> = { low: 0, normal: 300, high: 800 };
export const MAX_ACC_M = 100;
export const MAX_FIX_AGE_MS = 2 * 60_000;
export const REPORT_MAX_AGE_MS = 30 * 86400_000;
export const STALE_DATA_MS = 24 * 3600_000;
export const LEAVE_HYSTERESIS_M = 50;
export const UNSAFE_KINDS = ['poorly_lit', 'isolated', 'harassment_seen', 'unsafe_road'];

// shortcut: same boxes as private.district_for (migration 0005); move to a shared table when districts grow.
export function districtFor(lat: number, lng: number): string | null {
  if (lat >= 17.6 && lat <= 17.95 && lng >= 83.05 && lng <= 83.45) return 'vsp';
  if (lat >= 17.3 && lat <= 17.75 && lng >= 82.55 && lng <= 83.05) return 'akp';
  if (lat >= 17.8 && lat <= 18.6 && lng >= 81.9 && lng <= 83.05) return 'asr';
  return null;
}

/** What applies here and now. `fetchedAt` = when the records were downloaded (offline → they get old). */
export function evaluateNearby(records: AlertRecord[], fix: AlertFix | null, now: number, o: { sensitivity: Sensitivity; fetchedAt: number | null }): { status: NearbyStatus; alerts: NearbyAlert[] } {
  if (o.fetchedAt == null) return { status: 'no_data', alerts: [] };
  const stale = now - o.fetchedAt > STALE_DATA_MS;
  const live = records.filter((r) => !(r.endsAt != null && r.endsAt <= now) && !(r.startsAt != null && r.startsAt > now)
    && !(r.origin === 'community_report' && (now - r.createdAt > REPORT_MAX_AGE_MS || !UNSAFE_KINDS.includes(r.kind ?? ''))));
  if (!fix) return { status: 'no_location', alerts: [] };
  const old = now - fix.t > MAX_FIX_AGE_MS;
  const poor = fix.acc == null || fix.acc > MAX_ACC_M;
  const district = districtFor(fix.lat, fix.lng); // a few km of error still gives the right district
  const base = (r: AlertRecord) => ({ id: r.id, origin: r.origin, title: r.title, severity: r.severity, kind: r.kind, ageMs: now - r.createdAt, stale });
  const out: NearbyAlert[] = [];
  for (const r of live) {
    if (r.origin === 'official_bulletin') {
      if (r.district && r.district === district) out.push({ ...base(r), verification: 'official', trigger: 'in_your_district', distanceM: null, radiusM: null, action: 'read_bulletin' });
      continue;
    }
    if (old || poor || r.lat == null || r.lng == null) continue; // never place her inside an area on a bad fix
    const d = haversine(fix, { lat: r.lat, lng: r.lng });
    const trigger = d <= REPORT_RADIUS_M ? 'inside' : d <= REPORT_RADIUS_M + APPROACH_M[o.sensitivity] ? 'approaching' : null;
    if (trigger) out.push({ ...base(r), verification: 'user_reported_reviewed', trigger, distanceM: Math.round(d), radiusM: REPORT_RADIUS_M, action: trigger === 'inside' ? 'stay_alert_or_reroute' : 'note_only' });
  }
  out.sort((a, b) => rank(a) - rank(b) || (a.distanceM ?? 0) - (b.distanceM ?? 0));
  const status: NearbyStatus = out.length ? 'ok' : old ? 'old_location' : poor ? 'poor_gps' : 'none_nearby';
  return { status, alerts: out };
}
const rank = (a: NearbyAlert) => (a.trigger === 'inside' ? 0 : a.trigger === 'approaching' ? 1 : 2);

/** Turns successive evaluations into enter / approach / leave events, once each, with a hysteresis ring so a
 *  jittery fix at the edge does not flap; re-entering the same area alerts again only after `cooldownMs`.
 *  Call it only with a good, fresh fix (status ok / none_nearby): a bad fix must not count as leaving. */
export class NearbyWatcher {
  private inside = new Map<string, NearbyAlert>();
  private near = new Set<string>();
  private lastAlert = new Map<string, number>();
  constructor(private cooldownMs = 30 * 60_000) {}
  update(alerts: NearbyAlert[], now: number) {
    const entered: NearbyAlert[] = [], approached: NearbyAlert[] = [], left: string[] = [];
    const byId = new Map(alerts.map((a) => [a.id, a]));
    for (const [id, prev] of this.inside) {
      const cur = byId.get(id);
      if (cur?.trigger === 'inside') continue;
      if (cur?.distanceM != null && cur.distanceM <= (prev.radiusM ?? 0) + LEAVE_HYSTERESIS_M) continue; // still at the edge
      this.inside.delete(id); left.push(id);
    }
    for (const a of alerts) {
      if (a.trigger === 'inside' && !this.inside.has(a.id)) {
        this.inside.set(a.id, a);
        if (now - (this.lastAlert.get(a.id) ?? -Infinity) >= this.cooldownMs) { entered.push(a); this.lastAlert.set(a.id, now); }
      } else if (a.trigger === 'approaching' && !this.near.has(a.id) && !this.inside.has(a.id)) { this.near.add(a.id); approached.push(a); }
    }
    for (const id of this.near) if (!byId.has(id)) this.near.delete(id);
    return { entered, approached, left };
  }
}
