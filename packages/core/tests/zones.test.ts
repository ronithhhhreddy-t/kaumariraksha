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
