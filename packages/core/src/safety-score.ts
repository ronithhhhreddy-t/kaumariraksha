// "Am I safe here?" score (guide §7.3). Pure function, unit tested, mirrored in Swift for the watch face.
import { haversine, type LatLng } from './geo.ts';

export interface Report extends LatLng { severity?: number; category?: string; createdAt: number }
export interface HelpPoint extends LatLng { staffed24x7?: boolean; type?: string; name?: unknown; phone?: string; id?: string }
export interface ScoreReason { text: string; delta: number; icon: string }
export interface ScoreResult { score: number; band: 'green' | 'amber' | 'red'; reasons: ScoreReason[]; nearest: HelpPoint | null; nearestDist: number }

/** 1 between 21:00 and 05:00, linear ramps 19:00→21:00 and 05:00→07:00. */
export function nightFactor(d: Date = new Date()): number {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 21 || h < 5) return 1;
  if (h >= 19) return (h - 19) / 2;
  if (h < 7) return (7 - h) / 2;
  return 0;
}

/** Report weight = severity × e^(−age_hours / 72); reports older than 30 days are ignored. */
export function reportWeight(r: Pick<Report, 'createdAt' | 'severity' | 'category'>, now: number = Date.now()): number {
  const ageH = (now - r.createdAt) / 3600_000;
  if (ageH > 24 * 30 || r.category === 'safe') return 0;
  return (r.severity || 1) * Math.exp(-ageH / 72);
}

export interface ScoreInput {
  at: LatLng;
  date?: Date;
  reports?: Report[];
  helpPoints?: HelpPoint[];
  battery?: number | null;
  signalWeak?: boolean;
  offRoute?: boolean;
}

export function computeScore({ at, date = new Date(), reports = [], helpPoints = [], battery = null, signalWeak = false, offRoute = false }: ScoreInput): ScoreResult {
  const reasons: ScoreReason[] = [];
  let score = 100;
  const now = date.getTime();

  const nf = nightFactor(date);
  if (nf > 0) { score -= 25 * nf; reasons.push({ text: nf === 1 ? 'Late night' : 'Getting late', delta: -Math.round(25 * nf), icon: 'moon' }); }

  const near = reports.filter((r) => haversine(at, r) <= 500);
  const w = near.reduce((s, r) => s + reportWeight(r, now), 0);
  const rp = Math.min(30, 6 * w);
  if (rp >= 1) reasons.push({ text: `${near.filter((r) => reportWeight(r, now) > 0).length} recent report(s) within 500 m`, delta: -Math.round(rp), icon: 'flag' });
  score -= rp;

  const staffed = helpPoints.filter((p) => p.staffed24x7 && p.type !== 'relief' && p.type !== 'anganwadi');
  let nearest: HelpPoint | null = null;
  let nd = Infinity;
  for (const p of staffed) { const d = haversine(at, p); if (d < nd) { nd = d; nearest = p; } }
  const km = nd / 1000;
  const hp = Math.min(20, 8 * km);
  if (hp >= 1) reasons.push({ text: `Nearest staffed help ${km.toFixed(1)} km away`, delta: -Math.round(hp), icon: 'map-pin' });
  else if (nearest) reasons.push({ text: 'Staffed help point close by', delta: 0, icon: 'shield-check' });
  score -= hp;

  const anyNear = reports.some((r) => haversine(at, r) <= 1000);
  const isolated = !anyNear && km > 1.5;
  if (isolated) { score -= 10; reasons.push({ text: 'Isolated area', delta: -10, icon: 'tree-pine' }); }

  if (signalWeak || (battery != null && battery < 0.15)) { score -= 10; reasons.push({ text: signalWeak ? 'Weak or no signal' : 'Battery below 15%', delta: -10, icon: signalWeak ? 'signal-low' : 'battery-low' }); }
  if (offRoute) { score -= 25; reasons.push({ text: 'Off your planned route', delta: -25, icon: 'route' }); }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const band = score >= 65 ? 'green' : score >= 45 ? 'amber' : 'red';
  return { score, band, reasons, nearest, nearestDist: nd };
}
