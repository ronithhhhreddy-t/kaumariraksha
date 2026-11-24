// Crowd reports: user reports from the store + clearly marked synthetic demo reports (demo mode only).
import * as store from './store.js';
import { isDemo } from './settings.js';
import { demoReports } from '../data/demo-reports.js';
import { HELP_POINTS } from '../data/help-points.js';
import { computeScore } from '../ai/safety-score.js';
import * as loc from './location.js';
import { batteryLevel } from './triggers.js';

let demoCache = null;
export function allReports() {
  const mine = store.list('reports').filter((r) => Date.now() - r.createdAt < 30 * 86400_000);
  if (!isDemo()) return mine;
  demoCache ||= demoReports();
  return [...mine, ...demoCache];
}

export function helpPoints() {
  return [...HELP_POINTS, ...store.list('safeSpaces').filter((s) => s.approved).map((s) => ({ ...s, type: 'safe', staffed24x7: true }))];
}

/** Safety score where the user is now (or at a given point / time). */
export function scoreHere({ at = loc.current(), date, offRoute = false } = {}) {
  const sim = store.get('timeSim');
  const d = date || (sim != null ? (() => { const x = new Date(); x.setHours(sim, 0, 0, 0); return x; })() : new Date());
  return computeScore({ at, date: d, reports: allReports(), helpPoints: helpPoints(), battery: batteryLevel(), signalWeak: !navigator.onLine, offRoute });
}
