// NFR.4: End-to-End Offline Core User Journey Test (Telugu Phase-2 flow)
import { describe, it, expect } from 'vitest';
import {
  agent,
  matchSosPhrase,
  VoiceSosGate,
  selectEmergencyContacts,
  buildPhase2SosSms,
  smsStatusLabel,
  SosTimingTracker,
  calculatePregnancyProfile,
  buildTwoDayVaccineReminders,
  assessDangerSigns,
  matchRightsQuestion,
  data,
} from '../src/index.ts';

describe('NFR.4: Phase-2 end-to-end offline user journey (Telugu)', () => {
  it('completes onboarding -> maternal/child -> 3 contacts -> offline voice SOS -> rights Q&A -> danger check', () => {
    const lang = 'te' as const;

    // 1–3. Synthetic pregnancy profile (LMP 140 days ago -> 20 weeks, 0 days)
    const now = Date.UTC(2026, 11, 19);
    const lmp = new Date(now - 140 * 86_400_000).toISOString().slice(0, 10);
    const pregnancy = calculatePregnancyProfile({ lmpDate: lmp }, now);
    expect(pregnancy.valid).toBe(true);
    expect(pregnancy.gestationalWeeks).toBe(20);
    expect(pregnancy.ancVisits.length).toBe(4);
    expect(pregnancy.tdVaccines.length).toBe(3);

    // 4. Synthetic child profile & 2-day vaccine reminders
    const dob = new Date(now - 14 * 86_400_000).toISOString().slice(0, 10);
    const reminders = buildTwoDayVaccineReminders({ id: 'ch-demo', name: 'Aarav (Demo)', dob }, {}, lang, now);
    expect(reminders.length).toBeGreaterThan(0);

    // 5. Three synthetic emergency contacts
    const { valid: contacts } = selectEmergencyContacts([
      { name: 'Kavitha (Demo)', phone: '5555501001' },
      { name: 'Lakshmi (Demo)', phone: '+91 55555 01002' },
      { name: 'Ravi (Demo)', phone: '5555501003' },
    ], 3);
    expect(contacts.length).toBe(3);

    // 6–8. Offline Telugu voice SOS under 5 seconds
    const timing = new SosTimingTracker(Date.now());
    const match = matchSosPhrase('సఖి సహాయం');
    expect(match.matched).toBe(true);
    const gate = new VoiceSosGate(10_000);
    expect(gate.shouldTrigger(match, now)).toBe(true);

    const fix = { lat: 17.6868, lng: 83.2185, acc: 10, t: now };
    timing.mark('location');
    const created = agent.createIncident({
      id: 'e2e_inc_1',
      at: now,
      source: 'voice',
      env: {
        platform: 'android', network: 'none', signalBars: 0, battery: 0.8, backend: false,
        demo: true, fastDemo: true, demoPhone: '+915555501001', canAutoSms: false, canAutoCall: false,
        bleRelay: false, watchReachable: false, callTarget: '112', siren: true, lang, pregnantOrInfant: true,
      },
      contacts: contacts.map((c, i) => ({ id: `c${i}`, name: c.name, phone: c.phone, relation: 'Family', primary: i === 0 })),
      profile: { name: 'Ananya (Demo)', medical: 'Pregnant (20w)' },
      fix,
    });
    timing.mark('stateCreated');
    const sms = buildPhase2SosSms({ lat: fix.lat, lng: fix.lng, accuracyM: fix.acc }, { demo: true, lang });
    timing.mark('smsInitiated');
    expect(created.incident.id).toBe('e2e_inc_1');
    expect(sms).toContain('maps.google.com/?q=17.686800,83.218500');
    expect(smsStatusLabel('queued', lang)).not.toContain('నిర్ధారించబడింది');
    expect(timing.report().under5s).toBe(true);

    // 9. Offline Telugu rights Q&A
    const rights = matchRightsQuestion('పని చేసే చోట నన్ను ఎవరైనా వేధిస్తే నేను ఏం చేయాలి?');
    expect(rights.confident).toBe(true);
    expect(rights.best?.id).toBe('posh-01');
    expect(rights.best?.answer.te.length).toBeGreaterThan(20);
    expect(rights.best?.source.startsWith('https://')).toBe(true);

    // 10. Maternal danger-sign check & verified helplines
    const danger = assessDangerSigns({ 'p-swell': 'yes' }, fix);
    expect(danger.adviseGoToPhc).toBe(true);
    expect(danger.headline.en).toBe('Go to PHC now');
    expect(danger.nearestPhc).not.toBeNull();
    expect(danger.spokenText.te.length).toBeGreaterThan(10);

    const nums = new Set(data.HELPLINES.map((h: { number: string }) => h.number));
    expect(['181', '112', '1098'].every((n) => nums.has(n))).toBe(true);
  });
});
