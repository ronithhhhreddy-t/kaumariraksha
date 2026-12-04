// Turn-by-turn progress on a provider route, re-route decisions, and the route safety assessment. Pure functions so
// the phone, the web app and the tests share them.
//   navProgress   where she is along the route: distance off the line, distance done / left, the next manoeuvre
//   rerouteCheck  ask the provider for a new route only after a sustained, accurate deviation (not GPS jitter), and
//                 at most once per REROUTE_GAP_MS (protects provider quotas and the public OSM servers)
//   assessRoute   the safety formula sampled along the route: lowest and average score, verified help near the way,
//                 and an honest "limited data" flag. An indication from the data the app has, never a guarantee.
import { haversine, type LatLng } from './geo.ts';
import { computeScore } from './safety-score.ts';
import type { Route, TravelMode } from '../../../server/supabase/functions/_shared/maps.ts';

/* ───────── geometry helpers (metres, equirectangular near the point — fine at city scale) ───────── */
function project(p: LatLng, a: LatLng, b: LatLng): { t: number; d: number } {
  const k = Math.cos((p.lat * Math.PI) / 180) * 111_320, m = 110_540;
  const ax = a.lng * k, ay = a.lat * m, bx = b.lng * k, by = b.lat * m, px = p.lng * k, py = p.lat * m;
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  const qx = ax + t * dx, qy = ay + t * dy;
  return { t, d: Math.hypot(px - qx, py - qy) };
}
/** Cumulative distance (m) at each vertex. */
export function cumulative(line: LatLng[]): number[] {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1] + haversine(line[i - 1], line[i]));
  return out;
}
/** Nearest point on the line: distance off it and distance along it. */
export function locateOnLine(p: LatLng, line: LatLng[], cum = cumulative(line)): { offM: number; alongM: number; segment: number } {
  if (line.length < 2) return { offM: line.length ? haversine(p, line[0]) : Infinity, alongM: 0, segment: 0 };
  let best = { offM: Infinity, alongM: 0, segment: 0 };
  for (let i = 0; i < line.length - 1; i++) {
    const { t, d } = project(p, line[i], line[i + 1]);
    if (d < best.offM) best = { offM: d, alongM: cum[i] + t * (cum[i + 1] - cum[i]), segment: i };
  }
  return best;
}

export interface NavProgress { offRouteM: number; doneM: number; leftM: number; leftS: number; stepIndex: number; toNextM: number; nextInstruction: string; arrived: boolean }
export const ARRIVED_M = 40;

/** Progress along a route for one position fix. Steps without a position fall back to their running distances. */
export function navProgress(route: Pick<Route, 'geometry' | 'steps' | 'distanceM' | 'durationS'>, at: LatLng): NavProgress {
  const line = route.geometry, cum = cumulative(line);
  const total = cum[cum.length - 1] || route.distanceM;
  const here = locateOnLine(at, line, cum);
  const doneM = Math.min(total, here.alongM);
  // where each manoeuvre is along the line
  let run = 0;
  const stepAt = route.steps.map((s) => {
    const pos = s.lat !== undefined && s.lng !== undefined ? locateOnLine({ lat: s.lat, lng: s.lng }, line, cum).alongM : run;
    run += s.distanceM;
    return pos;
  });
  let stepIndex = stepAt.findIndex((m) => m > doneM + 8);
  if (stepIndex < 0) stepIndex = route.steps.length - 1;
  const leftM = Math.max(0, total - doneM);
  const dest = line[line.length - 1];
  const arrived = !!dest && (haversine(at, dest) <= ARRIVED_M || leftM <= ARRIVED_M);
  return {
    offRouteM: here.offM, doneM, leftM, leftS: total ? route.durationS * (leftM / total) : 0,
    stepIndex: Math.max(0, stepIndex), toNextM: Math.max(0, (stepAt[stepIndex] ?? total) - doneM),
    nextInstruction: route.steps[stepIndex]?.instruction ?? '', arrived,
  };
}

export const OFF_ROUTE_M: Record<TravelMode, number> = { walk: 45, cycle: 50, drive: 70, two_wheeler: 70, transit: 150 };
export const REROUTE_SAMPLES = 3;
export const REROUTE_GAP_MS = 20_000;
export const MAX_ACC_M = 65;
export interface RerouteState { offCount: number; lastRerouteAt: number }
/** Count accurate off-route fixes; ask for a new route after REROUTE_SAMPLES in a row and not more often than REROUTE_GAP_MS. */
export function rerouteCheck(s: RerouteState, offRouteM: number, accM: number | undefined, mode: TravelMode, now: number): { state: RerouteState; reroute: boolean } {
  if (accM !== undefined && accM > MAX_ACC_M) return { state: s, reroute: false }; // a poor fix (tunnel, indoors) proves nothing
  const off = offRouteM > OFF_ROUTE_M[mode] + Math.min(accM ?? 0, 40);
  const offCount = off ? s.offCount + 1 : 0;
  if (offCount >= REROUTE_SAMPLES && now - s.lastRerouteAt >= REROUTE_GAP_MS) return { state: { offCount: 0, lastRerouteAt: now }, reroute: true };
  return { state: { ...s, offCount }, reroute: false };
}

/** Points every `stepM` metres along the line (always includes both ends), at most `max` of them. */
export function sampleLine(line: LatLng[], stepM = 250, max = 40): LatLng[] {
  if (line.length < 2) return line.slice();
  const cum = cumulative(line), total = cum[cum.length - 1];
  const step = Math.max(stepM, total / (max - 1));
  const out: LatLng[] = [];
  for (let m = 0, i = 0; m <= total; m += step) {
    while (i < line.length - 2 && cum[i + 1] < m) i++;
    const seg = cum[i + 1] - cum[i] || 1, t = (m - cum[i]) / seg;
    out.push({ lat: line[i].lat + t * (line[i + 1].lat - line[i].lat), lng: line[i].lng + t * (line[i + 1].lng - line[i].lng) });
  }
  const last = line[line.length - 1];
  if (haversine(out[out.length - 1], last) > 1) out.push(last);
  return out;
}

type Report = { lat: number; lng: number; severity: number; category: string; createdAt: number };
type Help = LatLng & { staffed24x7?: boolean; type?: string; verified?: boolean | string };
export interface RouteSafety { lowest: number; average: number; band: 'green' | 'amber' | 'red'; helpNear: number; verifiedHelpNear: number; reportsNear: number; limitedData: boolean; reasons: string[] }
/** The app's safety formula along the route at a given time. limitedData = no moderated reports anywhere near the way. */
export function assessRoute(line: LatLng[], ctx: { reports: Report[]; helpPoints: Help[]; date?: Date; corridorM?: number }): RouteSafety {
  const pts = sampleLine(line);
  const scores = pts.map((at) => computeScore({ at, date: ctx.date, reports: ctx.reports as never[], helpPoints: ctx.helpPoints as never[] }).score);
  const lowest = Math.round(Math.min(...scores)), average = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  const corridor = ctx.corridorM ?? 600;
  const near = (p: LatLng) => pts.some((q) => haversine(p, q) <= corridor);
  const help = ctx.helpPoints.filter((h) => h.staffed24x7 && h.type !== 'relief' && near(h));
  const reportsNear = ctx.reports.filter((r) => pts.some((q) => haversine(r, q) <= 300)).length;
  const band = lowest >= 70 ? 'green' : lowest >= 45 ? 'amber' : 'red';
  const reasons: string[] = [];
  const hour = (ctx.date ?? new Date()).getHours();
  if (hour >= 21 || hour < 5) reasons.push('Late hour');
  if (reportsNear) reasons.push(`${reportsNear} moderated report${reportsNear > 1 ? 's' : ''} near the way`);
  reasons.push(help.length ? `${help.length} 24×7 help point${help.length > 1 ? 's' : ''} within ${corridor} m` : `No 24×7 help point within ${corridor} m`);
  return { lowest, average, band, helpNear: help.length, verifiedHelpNear: help.filter((h) => h.verified === true).length, reportsNear, limitedData: reportsNear === 0, reasons };
}

/** "9 min", "1 h 05 min". */
export function formatDuration(s: number): string {
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min`;
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return `${h} h ${String(m).padStart(2, '0')} min`;
}
/** Arrival clock time "21:50" from now + seconds. */
export function arrivalClock(s: number, now = Date.now()): string {
  const d = new Date(now + s * 1000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
