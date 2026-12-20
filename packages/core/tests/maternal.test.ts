import { describe, it, expect } from 'vitest';
import {
  calculatePregnancyProfile,
  buildTwoDayVaccineReminders,
  assessDangerSigns,
  matchDangerSignText,
  MCP_CARD_SOURCE,
} from '../src/maternal.ts';

describe('R2.1: pregnancy profile, ANC visits, TT/Td schedule', () => {
  it('computes gestational week, day, trimester, and EDD from LMP', () => {
    const now = Date.UTC(2026, 11, 19); // 2026-12-19
    // LMP 143 days earlier -> 20 weeks, 3 days
    const lmp = new Date(now - 143 * 86_400_000).toISOString().slice(0, 10);
    const prof = calculatePregnancyProfile({ lmpDate: lmp, completedAnc: { 'anc-1': '2026-10-01' } }, now);
    expect(prof.valid).toBe(true);
    expect(prof.gestationalWeeks).toBe(20);
    expect(prof.gestationalDays).toBe(3);
    expect(prof.trimester).toBe(2);
    expect(prof.ancVisits.length).toBe(4);
    expect(prof.tdVaccines.length).toBe(3);
    expect(prof.supplements.length).toBe(2);
    expect(prof.completedCount).toBe(1);
    expect(prof.source.url).toBe(MCP_CARD_SOURCE.url);
  });

  it('derives LMP from dueDate when only EDD is supplied', () => {
    const now = Date.UTC(2026, 11, 19);
    const edd = new Date(now + 70 * 86_400_000).toISOString().slice(0, 10);
    const prof = calculatePregnancyProfile({ dueDate: edd }, now);
    expect(prof.valid).toBe(true);
    expect(prof.gestationalWeeks).toBe(30);
    expect(prof.trimester).toBe(3);
    expect(prof.daysRemaining).toBe(70);
  });
});

describe('R2.2: child immunisation 2-day reminders', () => {
  it('schedules a reminder exactly 2 days before each ungiven upcoming vaccine', () => {
    const now = Date.UTC(2026, 11, 19, 8, 0, 0);
    const dob = new Date(now - 10 * 86_400_000).toISOString().slice(0, 10); // 10 days old -> w6 due in 32 days
    const rems = buildTwoDayVaccineReminders({ id: 'c1', name: 'Aarav', dob }, { 'c1:birth': '2026-12-09' }, 'te', now);
    expect(rems.length).toBeGreaterThan(0);
    expect(rems.every((r) => !r.targetId.endsWith(':birth'))).toBe(true);
    const w6 = rems.find((r) => r.targetId === 'c1:w6');
    expect(w6).toBeTruthy();
    expect(w6!.title).toContain('2 రోజుల్లో');
  });
});

describe('R2.3: deterministic maternal danger-sign rule engine', () => {
  it('advises emergency referral for bleeding, convulsions, blurred vision, breathing difficulty', () => {
    for (const id of ['p-bleed', 'p-fits', 'p-vision', 'p-breath', 'p-water']) {
      const r = assessDangerSigns({ [id]: 'yes' }, { lat: 17.6868, lng: 83.2185 });
      expect(r.severity).toBe('critical_emergency');
      expect(r.callNumber).toBe('108');
      expect(r.adviseEmergencyReferral).toBe(true);
      expect(r.nearestPhc).not.toBeNull();
    }
  });

  it('advises "Go to PHC now" for swelling, fever, reduced fetal movement', () => {
    for (const id of ['p-swell', 'p-fever', 'p-move']) {
      const r = assessDangerSigns({ [id]: 'yes' }, { lat: 17.6868, lng: 83.2185 });
      expect(r.severity).toBe('urgent_phc');
      expect(r.headline.en).toBe('Go to PHC now');
      expect(r.adviseGoToPhc).toBe(true);
      expect(r.nearestPhc).not.toBeNull();
    }
  });

  it('escalates preeclampsia combination (headache + swelling) to critical_emergency', () => {
    const r = assessDangerSigns({ 'p-head': 'yes', 'p-swell': 'yes' });
    expect(r.severity).toBe('critical_emergency');
  });

  it('never falsely reassures unsure answers', () => {
    const r = assessDangerSigns({ 'p-move': 'unsure' });
    expect(r.severity).toBe('uncertain_check');
    expect(r.adviseGoToPhc).toBe(true);
  });

  it('matches Telugu/Hindi/English free-text symptoms', () => {
    expect(matchDangerSignText('నాకు రక్తస్రావం అవుతోంది')).toContain('p-bleed');
    expect(matchDangerSignText('मुझे बुखार और सूजन है')).toEqual(expect.arrayContaining(['p-fever', 'p-swell']));
  });
});

describe('gestational age uses her local calendar day', () => {
  it('counts the day she is in, not the UTC day', () => {
    const now = new Date(2026, 11, 20, 3, 30).getTime(); // 03:30 local
    const p = calculatePregnancyProfile({ lmpDate: '2026-08-01' }, now);
    expect(p.totalDays).toBe(141);
  });
});
