// Tracker Scan: brand signatures and the "is it moving with her" decision.
import { describe, it, expect } from 'vitest';
import { trackerBrand, shortUuid, assessTrackers, addSighting, toSighting, type Sighting } from '../src/tracker.ts';

const MIN = 60_000;
const home = { lat: 17.7231, lng: 83.3013 };
const far = { lat: 17.7331, lng: 83.3113 }; // ≈ 1.5 km away

describe('tracker signatures', () => {
  it('normalises UUIDs', () => {
    expect(shortUuid('0000FEED-0000-1000-8000-00805F9B34FB')).toBe('feed');
    expect(shortUuid('0xFD5A')).toBe('fd5a');
  });
  it('recognises each brand and ignores ordinary devices', () => {
    expect(trackerBrand({ id: 'a', rssi: -60, manufacturer: [{ id: 0x004c, hex: '1219aabb' }] })).toBe('apple');
    expect(trackerBrand({ id: 'a', rssi: -60, manufacturer: [{ id: 0x004c, hex: '1005' }] })).toBeNull(); // an iPhone, not a tag
    expect(trackerBrand({ id: 'b', rssi: -60, serviceUuids: ['FCB2'] })).toBe('dult');
    expect(trackerBrand({ id: 'c', rssi: -60, serviceData: { fd5a: '00' } })).toBe('samsung');
    expect(trackerBrand({ id: 'd', rssi: -60, serviceUuids: ['0000feed-0000-1000-8000-00805f9b34fb'] })).toBe('tile');
    expect(trackerBrand({ id: 'e', rssi: -60, serviceUuids: ['FE33'] })).toBe('chipolo');
    expect(trackerBrand({ id: 'f', rssi: -60, serviceData: { feaa: '41ab' } })).toBe('google');
    expect(trackerBrand({ id: 'g', rssi: -60, serviceData: { feaa: '10ab' } })).toBeNull(); // a plain Eddystone beacon
    expect(trackerBrand({ id: 'h', rssi: -60, serviceUuids: ['180D'] })).toBeNull(); // heart-rate band
  });
});

describe('following decision', () => {
  const s = (key: string, min: number, fix = home, rssi = -65): Sighting => ({ key, brand: 'apple', at: min * MIN, rssi, fix });
  it('a tag that stays with her while she moves is "following"', () => {
    const r = assessTrackers([s('t', 0), s('t', 6, home), s('t', 12, far)]);
    expect(r[0]).toMatchObject({ key: 't', verdict: 'following', minutes: 3 });
    expect(r[0].movedM).toBeGreaterThan(1000);
  });
  it('a tag seen for a long time while she sits still is also "following"', () => {
    expect(assessTrackers([s('t', 0), s('t', 15), s('t', 31)])[0].verdict).toBe('following');
  });
  it('a short or one-off sighting is only "nearby"; a few minutes is "watch"', () => {
    expect(assessTrackers([s('t', 0), s('t', 1)])[0].verdict).toBe('nearby');
    expect(assessTrackers([s('t', 0), s('t', 5)])[0].verdict).toBe('watch');
  });
  it('ignores her own tags and puts the worrying ones first', () => {
    const list = [s('mine', 0), s('mine', 6), s('mine', 12, far), s('other', 0, home, -50), s('bad', 0), s('bad', 6), s('bad', 12, far)];
    const r = assessTrackers(list, ['mine']);
    expect(r.map((x) => x.key)).toEqual(['bad', 'other']);
    expect(r[1].proximity).toBe('very close');
  });
  it('addSighting drops bursts within 15 s and keeps the stronger signal', () => {
    let list: Sighting[] = [];
    list = addSighting(list, s('t', 0, home, -80));
    list = addSighting(list, { ...s('t', 0, home, -60), at: 5_000 });
    expect(list).toHaveLength(1);
    expect(list[0].rssi).toBe(-60);
    list = addSighting(list, { ...s('t', 0), at: 20_000 });
    expect(list).toHaveLength(2);
  });
  it('toSighting returns null for non-trackers', () => {
    expect(toSighting({ id: 'x', rssi: -50 }, 0)).toBeNull();
    expect(toSighting({ id: 'x', rssi: -50, serviceUuids: ['FEED'] }, 0, home)?.brand).toBe('tile');
  });
});

describe('device identification (Phase 2: not every Apple signal is an AirTag)', () => {
  const fm = (status: string, name?: string) => ({ id: 'x', rssi: -60, name, manufacturer: [{ id: 0x004c, hex: `1219${status}aabbcc` }] });
  it('reads the Find My status byte', async () => {
    const { appleFindMyKind, describeAdvert, toSighting } = await import('../src/tracker.ts');
    expect(appleFindMyKind(fm('10'))).toBe('airtag');
    expect(appleFindMyKind(fm('20'))).toBe('accessory');
    expect(appleFindMyKind(fm('30'))).toBe('airpods');
    expect(appleFindMyKind(fm('00'))).toBe('apple-device');
    expect(describeAdvert(fm('10')).label).toBe('Apple AirTag');
    expect(describeAdvert(fm('30')).label).toMatch(/AirPods/);
    expect(toSighting(fm('00'), 0)).toBeNull(); // an iPhone in Find My mode is not a tracker
    expect(toSighting(fm('10'), 0)?.info?.confidence).toBe('high');
  });
  it('names other devices honestly', async () => {
    const { describeAdvert } = await import('../src/tracker.ts');
    expect(describeAdvert({ id: 'a', rssi: -70, name: 'boAt Airdopes 141' }).label).toBe('boAt Airdopes 141');
    expect(describeAdvert({ id: 'b', rssi: -70, manufacturer: [{ id: 0x0006, hex: '0109' }] }).label).toBe('Microsoft device (no name broadcast)');
    expect(describeAdvert({ id: 'c', rssi: -90 })).toMatchObject({ label: 'Unknown Bluetooth device', confidence: 'low' });
    expect(describeAdvert({ id: 'd', rssi: -60, serviceUuids: ['FEED'] }).label).toBe('Tile tracker');
  });
});
