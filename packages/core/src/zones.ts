// Dynamic safety-zone alerts on top of computeScore() (safety-score.ts). Decides WHEN to tell her that conditions got
// meaningfully worse, so she is not nagged by GPS jitter or tiny score wobbles:
//   • alerts only when the band worsens (green → amber → red), never for improvements
//   • needs real movement (or real time) since the last alert, and a cooldown between alerts
//   • a sensitivity setting moves the band edges (low = fewer alerts, high = earlier alerts)
//   • every alert carries the reasons and a confidence based on how much fresh, verified data there is
// It assesses only data the app has (verified help points, moderated reports, time of day); with no reports nearby
// the confidence is "low" and the alert text says so. It never invents crime statistics.
import { computeScore, reportWeight, type ScoreInput, type ScoreResult, type Report } from './safety-score.ts';
import { haversine, type LatLng } from './geo.ts';

export type Sensitivity = 'low' | 'normal' | 'high';
export type Band = 'green' | 'amber' | 'red';
export interface ZoneAlertState { lastBand: Band | null; lastAlertAt: number | null; lastAlertAt_pos: LatLng | null }
export interface ZoneAssessment { score: number; band: Band; confidence: 'low' | 'medium' | 'high'; reasons: string[]; result: ScoreResult }
export type ZoneDecision = { alert: false; assessment: ZoneAssessment } | { alert: true; assessment: ZoneAssessment; title: string; why: string[] };

/** Band edges by sensitivity (score ≥ green → green; ≥ amber → amber; else red). */
export const BAND_EDGES: Record<Sensitivity, { green: number; amber: number }> = { low: { green: 55, amber: 30 }, normal: { green: 65, amber: 45 }, high: { green: 75, amber: 55 } };
export const ALERT_COOLDOWN_MS = 10 * 60_000;
export const ALERT_MIN_MOVE_M = 150;
const rank: Record<Band, number> = { green: 0, amber: 1, red: 2 };

export function assessZone(input: ScoreInput, sensitivity: Sensitivity = 'normal'): ZoneAssessment {
  const result = computeScore(input);
  const e = BAND_EDGES[sensitivity];
  const band: Band = result.score >= e.green ? 'green' : result.score >= e.amber ? 'amber' : 'red';
  const now = (input.date ?? new Date()).getTime();
  const fresh = (input.reports ?? []).filter((r: Report) => haversine(input.at, r) <= 1000 && reportWeight(r, now) > 0.3);
  const helpKnown = (input.helpPoints ?? []).length > 0;
  const confidence = fresh.length >= 3 && helpKnown ? 'high' : fresh.length >= 1 || helpKnown ? 'medium' : 'low';
  return { score: result.score, band, confidence, reasons: result.reasons.filter((r) => r.delta < 0).map((r) => r.text), result };
}

export function initialZoneState(): ZoneAlertState { return { lastBand: null, lastAlertAt: null, lastAlertAt_pos: null }; }

/** Call on each meaningful location update. Returns whether to show an alert now (and the new state). */
export function tickZone(state: ZoneAlertState, input: ScoreInput, sensitivity: Sensitivity = 'normal'): { state: ZoneAlertState; decision: ZoneDecision } {
  const a = assessZone(input, sensitivity);
  const now = (input.date ?? new Date()).getTime();
  if (state.lastBand === null) return { state: { ...state, lastBand: a.band }, decision: { alert: false, assessment: a } };
  const worse = rank[a.band] > rank[state.lastBand];
  const cooled = state.lastAlertAt === null || now - state.lastAlertAt >= ALERT_COOLDOWN_MS;
  const moved = state.lastAlertAt_pos === null || haversine(state.lastAlertAt_pos, input.at) >= ALERT_MIN_MOVE_M;
  if (worse && cooled && (moved || state.lastAlertAt === null)) {
    const title = a.band === 'red' ? 'This area needs extra care now' : 'Conditions here are less safe';
    const why = [...a.reasons.slice(0, 3), a.confidence === 'low' ? 'Few verified reports here, so this is a rough estimate' : `Confidence: ${a.confidence}`];
    return { state: { lastBand: a.band, lastAlertAt: now, lastAlertAt_pos: input.at }, decision: { alert: true, assessment: a, title, why } };
  }
  // improvements are remembered silently, so a later worsening can alert again
  return { state: { ...state, lastBand: rank[a.band] < rank[state.lastBand] ? a.band : state.lastBand }, decision: { alert: false, assessment: a } };
}

// ── Nearby zones and route comparison (Phase 2) ───────────────────────────────────────────────────────────────────
// Zones around her, rated only on WHERE-based evidence the app really has: distance to 24×7 police / hospitals (live
// map data) and moderated incident reports. Time of day is left out of the zone rating (it is the same everywhere
// and shown on its own). With no incident report near a zone the rating rests on help-point access alone and says
// "Insufficient verified safety data". No crime statistics are made up and no area is judged by who lives there.
export type ZoneRisk = 'LOW RISK' | 'MEDIUM RISK' | 'HIGHER RISK';
export interface NearbyZone { id: string; at: LatLng; direction: string; distanceM: number; risk: ZoneRisk; score: number; confidence: 'low' | 'medium' | 'high'; evidence: string[]; explanation: string; source: string; updatedAt: number }

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
function offset(p: LatLng, bearingDeg: number, m: number): LatLng {
  const b = (bearingDeg * Math.PI) / 180;
  return { lat: p.lat + (m * Math.cos(b)) / 111_320, lng: p.lng + (m * Math.sin(b)) / (111_320 * Math.cos((p.lat * Math.PI) / 180)) };
}

export function nearbyZones(at: LatLng, ctx: { reports: Report[]; helpPoints: ScoreInput['helpPoints']; helpSource: string; helpUpdatedAt: number; now?: number; ringM?: number }): NearbyZone[] {
  const now = ctx.now ?? Date.now();
  const noon = new Date(now); noon.setHours(12, 0, 0, 0); // rate the place, not the hour
  const help = ctx.helpPoints ?? [];
  const points = [{ at, direction: 'Here', d: 0 }, ...DIRS.map((dir, i) => ({ at: offset(at, i * 45, ctx.ringM ?? 900), direction: dir, d: ctx.ringM ?? 900 }))];
  return points.map((p, i) => {
    const r = computeScore({ at: p.at, date: noon, reports: ctx.reports, helpPoints: help });
    const fresh = ctx.reports.filter((x) => haversine(p.at, x) <= 500 && reportWeight(x, now) > 0.3);
    // help far away alone (≤ 30 points off) can make a zone MEDIUM at most; HIGHER needs moderated incident reports
    const risk: ZoneRisk = r.score >= 80 ? 'LOW RISK' : r.score >= 60 ? 'MEDIUM RISK' : 'HIGHER RISK';
    const nearest = r.nearest ? Math.round(r.nearestDist) : null;
    const evidence = [
      nearest !== null ? `Nearest 24×7 help ${nearest >= 1000 ? `${(nearest / 1000).toFixed(1)} km` : `${nearest} m`} away` : 'No 24×7 help point found nearby',
      fresh.length ? `${fresh.length} moderated incident report${fresh.length > 1 ? 's' : ''} within 500 m` : 'No verified incident reports within 500 m',
    ];
    const confidence: NearbyZone['confidence'] = fresh.length >= 3 && nearest !== null ? 'high' : fresh.length >= 1 ? 'medium' : 'low';
    const explanation = fresh.length ? `${risk.toLowerCase()} from ${fresh.length} recent moderated report(s) and help-point access.`
      : `Insufficient verified safety data. Rated only on how far 24×7 police / hospitals are (${risk.toLowerCase()}).`;
    const newest = fresh.reduce((m, x) => Math.max(m, x.createdAt), 0);
    return { id: `zone:${i}`, at: p.at, direction: p.direction, distanceM: p.d, risk, score: Math.round(r.score), confidence, evidence, explanation,
      source: fresh.length ? `${ctx.helpSource} + MOTHER:001 moderated reports` : ctx.helpSource, updatedAt: Math.max(ctx.helpUpdatedAt, newest) };
  }).sort((a, b) => a.score - b.score);
}

export interface RouteChoice { fastest: number; safer: number | null; why: string[] }
/** Which route is fastest and which has better safety indicators, and why. Never calls a route "safe". */
export function compareRoutes(routes: { durationS: number; distanceM: number }[], safety: ({ lowest: number; average: number; helpNear: number; reportsNear: number; limitedData: boolean } | null)[]): RouteChoice | null {
  if (!routes.length) return null;
  const fastest = routes.reduce((b, r, i) => (r.durationS < routes[b].durationS ? i : b), 0);
  const scored = safety.map((s, i) => ({ s, i })).filter((x) => x.s) as { s: NonNullable<typeof safety[number]>; i: number }[];
  if (scored.length < 2) return { fastest, safer: null, why: ['Only one route to compare.'] };
  const best = [...scored].sort((a, b) => b.s.lowest - a.s.lowest || b.s.helpNear - a.s.helpNear || a.s.reportsNear - b.s.reportsNear || b.s.average - a.s.average)[0];
  const f = safety[fastest];
  if (!f || best.i === fastest || best.s.lowest - f.lowest < 3 && best.s.helpNear <= f.helpNear && best.s.reportsNear >= f.reportsNear)
    return { fastest, safer: null, why: ['The fastest route also has the best safety indicators of the routes found.'] };
  const why: string[] = [];
  if (best.s.lowest > f.lowest) why.push(`Its weakest stretch rates ${best.s.lowest}/100 against ${f.lowest}/100 on the fastest route.`);
  if (best.s.helpNear > f.helpNear) why.push(`${best.s.helpNear} 24×7 help points near the way, against ${f.helpNear}.`);
  if (best.s.reportsNear < f.reportsNear) why.push(`${best.s.reportsNear} moderated reports near the way, against ${f.reportsNear}.`);
  const extra = Math.round((routes[best.i].durationS - routes[fastest].durationS) / 60);
  why.push(extra > 0 ? `It takes about ${extra} min longer.` : 'It takes about the same time.');
  if (best.s.limitedData && f.limitedData) why.push('No verified incident data on either route: the comparison rests on help-point access.');
  return { fastest, safer: best.i, why };
}
