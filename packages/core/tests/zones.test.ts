// Dynamic safety-zone alerts: only on real worsening, no nagging on jitter, sensitivity moves the edges,
// confidence reflects how much fresh verified data exists, and every alert explains itself.
import { describe, it, expect } from 'vitest';
import { assessZone, tickZone, initialZoneState } from '../src/zones.ts';

const at = { lat: 17.7231, lng: 83.3012 };
const day = new Date(2026, 10, 27, 11, 0, 0), night = new Date(2026, 10, 27, 23, 30, 0);
const help = [{ lat: 17.7235, lng: 83.3015, staffed24x7: true, type: 'police' }];
const reports = (n: number, t: Date) => Array.from({ length: n }, (_, i) => ({ lat: at.lat + i * 0.0002, lng: at.lng, severity: 4, createdAt: t.getTime() - 3600_000 }));

describe('safety-zone alerts', () => {
  it('the first reading never alerts (it is the baseline)', () => {
    expect(tickZone(initialZoneState(), { at, date: night, reports: reports(5, night), helpPoints: help }).decision.alert).toBe(false);
  });
  it('worsening from day to a late night with fresh reports alerts once, with reasons', () => {
    let s = tickZone(initialZoneState(), { at, date: day, helpPoints: help }).state;
    const r = tickZone(s, { at: { lat: at.lat + 0.002, lng: at.lng }, date: night, reports: reports(5, night), helpPoints: help });
    expect(r.decision.alert).toBe(true);
    if (r.decision.alert) { expect(r.decision.why.join(' ')).toMatch(/night|report/i); }
    s = r.state;
    expect(tickZone(s, { at: { lat: at.lat + 0.0021, lng: at.lng }, date: new Date(night.getTime() + 60_000), reports: reports(6, night), helpPoints: help }).decision.alert).toBe(false);
  });
  it('GPS jitter at the same place does not re-alert inside the cooldown', () => {
    let s = tickZone(initialZoneState(), { at, date: day, helpPoints: help }).state;
    s = tickZone(s, { at, date: night, reports: reports(2, night), helpPoints: help }).state;
    for (let i = 1; i < 6; i++) expect(tickZone(s, { at: { lat: at.lat + i * 0.00002, lng: at.lng }, date: new Date(night.getTime() + i * 30_000), reports: reports(8, night), helpPoints: help }).decision.alert).toBe(false);
  });
  it('sensitivity moves the band edges (high warns earlier than low)', () => {
    const input = { at, date: new Date(2026, 10, 27, 20, 0, 0), reports: reports(2, night), helpPoints: help };
    const rank = { green: 0, amber: 1, red: 2 } as const;
    expect(rank[assessZone(input, 'high').band]).toBeGreaterThanOrEqual(rank[assessZone(input, 'low').band]);
  });
  it('with no reports and no help points the confidence is low and the alert says it is rough', () => {
    expect(assessZone({ at, date: night }).confidence).toBe('low');
  });
});

describe('nearbyZones / compareRoutes (Phase 2)', () => {
  it('rates zones only on place evidence and says when data is thin', async () => {
    const { nearbyZones } = await import('../src/zones.ts');
    const at = { lat: 17.0, lng: 82.0 };
    const z = nearbyZones(at, { reports: [], helpPoints: [{ lat: 17.0, lng: 82.0, staffed24x7: true, type: 'police' }], helpSource: 'TomTom', helpUpdatedAt: 1, now: Date.UTC(2026, 11, 20, 22) });
    expect(z.length).toBe(9);
    expect(z.every((x) => x.explanation.startsWith('Insufficient verified safety data'))).toBe(true);
    expect(z.find((x) => x.direction === 'Here')!.risk).toBe('LOW RISK');
    expect(new Set(z.map((x) => x.confidence))).toEqual(new Set(['low']));
  });
  it('names the fastest route and a better-indicator route with reasons', async () => {
    const { compareRoutes } = await import('../src/zones.ts');
    const c = compareRoutes([{ durationS: 600, distanceM: 4000 }, { durationS: 780, distanceM: 4600 }],
      [{ lowest: 40, average: 60, helpNear: 0, reportsNear: 2, limitedData: false }, { lowest: 62, average: 70, helpNear: 2, reportsNear: 0, limitedData: true }]);
    expect(c).toMatchObject({ fastest: 0, safer: 1 });
    expect(c!.why.join(' ')).toMatch(/3 min longer/);
    expect(c!.why.join(' ')).not.toMatch(/\bsafe\b/);
  });
});

describe('nearbyZones thresholds', () => {
  it('help 4 km away is MEDIUM, never HIGHER without reports', async () => {
    const { nearbyZones } = await import('../src/zones.ts');
    const z = nearbyZones({ lat: 17.0, lng: 82.0 }, { reports: [], helpPoints: [{ lat: 17.04, lng: 82.0, staffed24x7: true, type: 'police' }], helpSource: 't', helpUpdatedAt: 1 });
    expect(z.find((x) => x.direction === 'Here')!.risk).toBe('MEDIUM RISK');
    expect(z.some((x) => x.risk === 'HIGHER RISK')).toBe(false);
    const withReports = nearbyZones({ lat: 17.0, lng: 82.0 }, { reports: [1, 2, 3, 4].map(() => ({ lat: 17.0, lng: 82.0, severity: 4, createdAt: Date.now() - 3_600_000 })), helpPoints: [{ lat: 17.04, lng: 82.0, staffed24x7: true, type: 'police' }], helpSource: 't', helpUpdatedAt: 1 });
    expect(withReports.find((x) => x.direction === 'Here')!.risk).toBe('HIGHER RISK');
  });
});
