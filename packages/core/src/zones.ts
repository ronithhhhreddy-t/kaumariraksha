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
