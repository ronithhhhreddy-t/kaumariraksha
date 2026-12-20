// Nearby safety alerts: enter, approach, leave, expired, stale data, poor GPS, old fix, offline, sensitivity,
// and that a user report is never presented as official. All records here are synthetic test fixtures.
import { describe, it, expect } from 'vitest';
import { evaluateNearby, NearbyWatcher, districtFor, REPORT_RADIUS_M, STALE_DATA_MS, MAX_FIX_AGE_MS, type AlertRecord, type AlertFix } from '../src/nearby-alerts.ts';

const NOW = Date.UTC(2026, 11, 16, 18, 0, 0);
const P = { lat: 17.7231, lng: 83.3012 }; // test point inside the 'vsp' box
const north = (m: number): AlertFix => ({ lat: P.lat + m / 111_320, lng: P.lng, acc: 10, t: NOW });
const report = (o: Partial<AlertRecord> = {}): AlertRecord => ({ id: 'r1', origin: 'community_report', title: 'Poorly lit stretch', kind: 'poorly_lit', lat: P.lat, lng: P.lng, createdAt: NOW - 86400_000, ...o });
const bulletin = (o: Partial<AlertRecord> = {}): AlertRecord => ({ id: 'b1', origin: 'official_bulletin', title: 'Rain advisory', severity: 'orange', district: 'vsp', createdAt: NOW - 3600_000, endsAt: NOW + 3600_000, ...o });
const ev = (recs: AlertRecord[], fix: AlertFix | null, o: Partial<{ sensitivity: 'low' | 'normal' | 'high'; fetchedAt: number | null }> = {}) =>
  evaluateNearby(recs, fix, NOW, { sensitivity: o.sensitivity ?? 'normal', fetchedAt: o.fetchedAt === undefined ? NOW - 60_000 : o.fetchedAt });

describe('nearby alerts', () => {
  it('inside a reviewed user report: shows trigger, source, distance, age and action — never "official"', () => {
    const { status, alerts: [a] } = ev([report()], north(40));
    expect(status).toBe('ok');
    expect(a).toMatchObject({ trigger: 'inside', origin: 'community_report', verification: 'user_reported_reviewed', distanceM: 40, action: 'stay_alert_or_reroute', stale: false });
    expect(a.ageMs).toBe(86400_000);
  });
  it('approaching ring depends on sensitivity; low = only when inside', () => {
    expect(ev([report()], north(REPORT_RADIUS_M + 200)).alerts[0]?.trigger).toBe('approaching');
    expect(ev([report()], north(REPORT_RADIUS_M + 200), { sensitivity: 'low' }).alerts).toHaveLength(0);
    expect(ev([report()], north(REPORT_RADIUS_M + 600), { sensitivity: 'high' }).alerts[0]?.trigger).toBe('approaching');
    expect(ev([report()], north(REPORT_RADIUS_M + 600)).status).toBe('none_nearby');
  });
  it('expired bulletins, future bulletins, old reports and non-safety report kinds are dropped', () => {
    expect(ev([bulletin({ endsAt: NOW - 1 })], north(0)).alerts).toHaveLength(0);
    expect(ev([bulletin({ startsAt: NOW + 60_000 })], north(0)).alerts).toHaveLength(0);
    expect(ev([report({ createdAt: NOW - 31 * 86400_000 })], north(0)).alerts).toHaveLength(0);
    expect(ev([report({ kind: 'well_lit' })], north(0)).alerts).toHaveLength(0);
  });
  it('poor GPS or an old fix never places her inside an area; district bulletins still apply', () => {
    const poor = ev([report(), bulletin()], { ...north(0), acc: 400 });
    expect(poor.alerts.map((a) => a.trigger)).toEqual(['in_your_district']);
    expect(ev([report()], { ...north(0), acc: 400 }).status).toBe('poor_gps');
    expect(ev([report()], { ...north(0), t: NOW - MAX_FIX_AGE_MS - 1 }).status).toBe('old_location');
  });
  it('offline with data downloaded over a day ago: alerts are marked "may be out of date"', () => {
    const r = ev([report()], north(0), { fetchedAt: NOW - STALE_DATA_MS - 1 });
    expect(r.alerts[0].stale).toBe(true);
    expect(ev([report()], north(0), { fetchedAt: null }).status).toBe('no_data'); // never downloaded: say so, invent nothing
    expect(ev([report()], null).status).toBe('no_location');
  });
  it('district bulletins apply only in their district', () => {
    expect(ev([bulletin({ district: 'akp' })], north(0)).alerts).toHaveLength(0);
    expect(districtFor(17.5, 82.8)).toBe('akp');
    expect(districtFor(28.6, 77.2)).toBeNull();
  });
  it('enter, approach and leave events fire once, with hysteresis at the edge and a re-entry cooldown', () => {
    const w = new NearbyWatcher(30 * 60_000);
    const at = (m: number, t = NOW) => w.update(ev([report()], north(m)).alerts, t);
    expect(at(REPORT_RADIUS_M + 200).approached).toHaveLength(1);
    expect(at(REPORT_RADIUS_M + 150).approached).toHaveLength(0); // once
    expect(at(100).entered).toHaveLength(1);
    expect(at(90).entered).toHaveLength(0);
    expect(at(REPORT_RADIUS_M + 30).left).toHaveLength(0); // jitter just outside the edge
    expect(at(REPORT_RADIUS_M + 120).left).toEqual(['r1']);
    expect(at(50, NOW + 60_000).entered).toHaveLength(0); // came back within the cooldown: no second alarm
    at(2000, NOW + 2 * 60_000);
    expect(at(50, NOW + 40 * 60_000).entered).toHaveLength(1);
  });
});
