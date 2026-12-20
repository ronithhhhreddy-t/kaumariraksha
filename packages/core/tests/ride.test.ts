import { describe, it, expect } from 'vitest';
import { plateCandidates, rideMessage, rideStatus, PLATE_CONFIDENT } from '../src/ride.ts';

describe('plateCandidates (OCR text → Indian plates)', () => {
  it('reads a clean single-line plate with high confidence', () => {
    const c = plateCandidates('AP 31 TX 1234', 0.9);
    expect(c[0].plate).toBe('AP 31 TX 1234');
    expect(c[0].confidence).toBeGreaterThanOrEqual(PLATE_CONFIDENT);
  });
  it('joins a plate split over two lines', () => {
    expect(plateCandidates('AP31\nTX1234', 0.9)[0].plate).toBe('AP 31 TX 1234');
  });
  it('fixes letter/digit confusions but lowers confidence for each fix', () => {
    const c = plateCandidates('AP 3I TX I234', 0.9); // I read for 1, twice
    expect(c[0].plate).toBe('AP 31 TX 1234');
    expect(c[0].confidence).toBeLessThan(PLATE_CONFIDENT);
  });
  it('reads BH series plates', () => {
    expect(plateCandidates('22 BH 4521 AA', 0.9)[0].plate).toBe('22 BH 4521 AA');
  });
  it('ignores text that is not a plate', () => {
    expect(plateCandidates('OLA UBER RAPIDO 2025 TAXI', 0.9)).toEqual([]);
  });
  it('rejects an unknown state prefix', () => {
    expect(plateCandidates('ZZ 31 TX 1234', 0.9)).toEqual([]);
  });
});

describe('rideMessage', () => {
  it('states what she recorded and never claims tracking', () => {
    const m = rideMessage({ plate: 'AP 31 TX 1234', model: 'Swift Dzire', colour: 'white', startedAt: Date.UTC(2026, 11, 20, 14, 0), boarding: { lat: 17.6868, lng: 83.2185 } }, 'Lakshmi');
    expect(m).toContain('AP 31 TX 1234');
    expect(m).toContain('maps.google.com/?q=17.68680,83.21850');
    expect(m).toContain('not tracked');
    expect(m).not.toMatch(/police (are|is) tracking|tracking the driver/i);
  });
});

describe('rideStatus', () => {
  const base = { plate: 'X', startedAt: 0, expectedArrivalAt: 60_000 };
  it('is overdue only after the grace period', () => {
    expect(rideStatus(base, 60_000 + 5 * 60_000)).toBe('active');
    expect(rideStatus(base, 60_000 + 11 * 60_000)).toBe('overdue');
  });
  it('is arrived once ended', () => { expect(rideStatus({ ...base, endedAt: 5 }, 10 ** 9)).toBe('arrived'); });
});

describe('vehicleFromText', () => {
  it('reads a model badge and its make', async () => {
    const { vehicleFromText } = await import('../src/ride.ts');
    expect(vehicleFromText('TS 09 EA 4521\nDZIRE\nVXi')).toMatchObject({ make: 'Maruti Suzuki', model: 'Dzire' });
    expect(vehicleFromText('INNOVA CRYSTA')).toMatchObject({ make: 'Toyota', model: 'Innova Crysta' });
    expect(vehicleFromText('HYUNDAI')).toMatchObject({ make: 'Hyundai', model: null });
  });
  it('does not guess from unrelated words', async () => {
    const { vehicleFromText } = await import('../src/ride.ts');
    expect(vehicleFromText('Hyderabad City Police AP 31 TX 1234')).toEqual({ make: null, model: null, seen: [] });
    expect(vehicleFromText('Swiftly delivered')).toMatchObject({ model: null });
  });
});
