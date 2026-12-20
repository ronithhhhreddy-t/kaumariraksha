import { describe, it, expect } from 'vitest';
import { childReminders, pregnancyReminders, reminderDiff, effectiveDates, facilityType, UNDER5_GUIDE } from '../src/care-plan.ts';

const NOW = new Date('2026-12-20T08:00:00').getTime();

describe('childReminders', () => {
  const child = { id: 'c1', name: 'Anu', dob: '2026-12-10' };
  it('gives a 2-day-before and a due-day reminder for each future visit', () => {
    const r = childReminders(child, {}, {}, 'en', NOW);
    const six = r.filter((x) => x.target === 'c1:w6');
    expect(six.map((x) => x.when).sort()).toEqual(['d0', 'd2']);
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
    expect(r.every((x) => x.at > NOW)).toBe(true);
  });
  it('skips doses already given', () => {
    expect(childReminders(child, { 'c1:w6': 1 }, {}, 'en', NOW).some((x) => x.target === 'c1:w6')).toBe(false);
  });
  it('uses the date she rescheduled with the health worker', () => {
    const r = childReminders(child, {}, { 'c1:w6': '2027-02-01' }, 'en', NOW).find((x) => x.target === 'c1:w6' && x.when === 'd0')!;
    expect(r.due).toBe('2027-02-01');
  });
  it('writes reminders in Telugu', () => {
    expect(childReminders(child, {}, {}, 'te', NOW)[0].title).toMatch(/టీకా/);
  });
});

describe('pregnancyReminders', () => {
  it('covers ANC visits and Td doses, never ones marked done', () => {
    const r = pregnancyReminders({ lmp: '2026-11-01', ancDone: { 'anc-1': '2026-12-01' } }, 'Lakshmi', 'en', NOW);
    expect(r.some((x) => x.kind === 'anc')).toBe(true);
    expect(r.some((x) => x.kind === 'td')).toBe(true);
    expect(r.some((x) => x.target === 'anc-1')).toBe(false);
  });
});

describe('reminderDiff (no duplicates)', () => {
  it('adds only what is new or moved, cancels what is gone', () => {
    const want = [{ id: 'vaccine:c1:w6:d0', at: 5 }, { id: 'vaccine:c1:10w:d0', at: 9 }] as never;
    const d = reminderDiff(want, { 'vaccine:c1:w6:d0': 5, 'vaccine:c1:old:d0': 3, 'anc:anc-2:d0': 1 }, 'vaccine:c1:');
    expect(d.add.map((x) => x.id)).toEqual(['vaccine:c1:10w:d0']);
    expect(d.cancel).toEqual(['vaccine:c1:old:d0']);
  });
});

describe('effectiveDates', () => {
  it('prefers the doctor date over the LMP estimate', () => {
    expect(effectiveDates({ lmp: '2026-05-01', clinicianEdd: '2027-02-10' })).toEqual({ lmp: null, edd: '2027-02-10', source: 'clinician' });
    expect(effectiveDates({ lmp: '2026-05-01' }).source).toBe('lmp');
  });
});

describe('facilityType', () => {
  it('reads facility type from the name only', () => {
    expect(facilityType('UPHC Gajuwaka')).toBe('phc');
    expect(facilityType('Community Health Centre Araku')).toBe('chc');
    expect(facilityType('Area Hospital Anakapalli')).toBe('govt_hospital');
    expect(facilityType('King George Hospital')).toBe('govt_hospital');
    expect(facilityType('Apollo Hospitals')).toBe('other');
    expect(facilityType('Primary Health Sub Center')).toBe('phc');
  });
  it('drops places that are no use in a maternal emergency', async () => {
    const { notForEmergencyCare } = await import('../src/care-plan.ts');
    expect(notForEmergencyCare('Maharanee Free Homeo Hospital')).toBe(true);
    expect(notForEmergencyCare('Community Health Centre')).toBe(false);
  });
});

describe('UNDER5_GUIDE', () => {
  it('has every point in Telugu, Hindi and English and recommends no medicine doses', () => {
    for (const s of UNDER5_GUIDE) for (const p of [s.title, ...s.points]) { expect(p.te).toBeTruthy(); expect(p.hi).toBeTruthy(); expect(p.en).toBeTruthy(); }
    const all = UNDER5_GUIDE.flatMap((s) => s.points.map((p) => p.en)).join(' ');
    expect(all).not.toMatch(/\b\d+\s?(mg|ml)\b|paracetamol|antibiotic|syrup/i);
  });
});
