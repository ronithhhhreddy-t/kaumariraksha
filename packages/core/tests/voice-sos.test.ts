import { describe, it, expect } from 'vitest';
import {
  PHASE2_SOS_PHRASES,
  matchSosPhrase,
  VoiceSosGate,
  evaluateVoiceTrials,
  normaliseIndianPhone,
  selectEmergencyContacts,
  buildPhase2SosSms,
  smsStatusLabel,
  SosTimingTracker,
} from '../src/voice-sos.ts';
import { detectUrgency } from '../src/sakhi/urgency.ts';
import { gateAssistantSos } from '../src/agent/assistant-gate.ts';

describe('R1: voice-sos phrase matching & evaluation', () => {
  it('ships Telugu, Hindi, and English emergency phrases', () => {
    expect(PHASE2_SOS_PHRASES.some((p) => p.phrase === 'సఖి సహాయం')).toBe(true);
    expect(PHASE2_SOS_PHRASES.some((p) => p.phrase === 'सखी मदद')).toBe(true);
    expect(PHASE2_SOS_PHRASES.some((p) => p.lang === 'en')).toBe(true);
  });

  it('matches exact and fuzzy Telugu, Hindi, English emergency phrases', () => {
    expect(matchSosPhrase('సఖి సహాయం').matched).toBe(true);
    expect(matchSosPhrase('నాకు సహాయం కావాలి').matched).toBe(true);
    expect(matchSosPhrase('సఖి అత్యవసరం').matched).toBe(true);
    expect(matchSosPhrase('सखी मदद').matched).toBe(true);
    expect(matchSosPhrase('मुझे मदद चाहिए').matched).toBe(true);
    expect(matchSosPhrase('सखी इमरजेंसी').matched).toBe(true);
    expect(matchSosPhrase('Hey Sakhi, emergency').matched).toBe(true);
    expect(matchSosPhrase('sakhi sahayam').matched).toBe(true);
  });

  it('rejects casual conversation, short noise, and negated statements', () => {
    expect(matchSosPhrase('hi').matched).toBe(false);
    expect(matchSosPhrase('not an emergency, just testing').matched).toBe(false);
    expect(matchSosPhrase('मुझे मदद की जरूरत नहीं है').matched).toBe(false);
    expect(matchSosPhrase('ఈరోజు భోజనం చాలా బాగుంది').matched).toBe(false);
  });

  it('enforces cooldown gating to prevent duplicate SOS triggers', () => {
    const gate = new VoiceSosGate(10_000);
    const m = matchSosPhrase('సఖి సహాయం');
    expect(gate.shouldTrigger(m, 1000)).toBe(true);
    expect(gate.shouldTrigger(m, 5000)).toBe(false);
    expect(gate.shouldTrigger(m, 12_000)).toBe(true);
  });

  it('computes honest detection % and false-trigger/hr metrics', () => {
    const s = evaluateVoiceTrials([
      { id: '1', lang: 'te', condition: 'quiet', isPositive: true, transcript: 'సఖి సహాయం', latencyMs: 1.2 },
      { id: '2', lang: 'hi', condition: 'quiet', isPositive: true, transcript: 'सखी मदद', latencyMs: 1.8 },
      { id: '3', lang: 'en', condition: 'quiet', isPositive: false, transcript: 'hello good morning' },
    ], 1);
    expect(s.detectionRatePct).toBe(100);
    expect(s.falseTriggers).toBe(0);
    expect(s.meetsDetectionTarget).toBe(true);
    expect(s.meetsFalseTriggerTarget).toBe(true);
  });
});

describe('R1.3 & NFR.1: 3-contact SMS orchestration, status labels, and timing', () => {
  it('validates and deduplicates up to 3 Indian phone numbers', () => {
    const res = selectEmergencyContacts([
      { name: 'Amma', phone: '9876543210' },
      { name: 'Dup', phone: '+919876543210' },
      { name: 'Test1', phone: '5555501001' },
      { name: 'Test2', phone: '+91 55555 01002' },
      { name: 'Extra', phone: '9876500000' },
      { name: 'Bad', phone: '123' },
    ], 3);
    expect(res.valid.length).toBe(3);
    expect(res.invalid.length).toBe(1);
    expect(normaliseIndianPhone('9876543210')).toBe('+919876543210');
    expect(normaliseIndianPhone('abc')).toBeNull();
  });

  it('formats Google Maps link and honestly marks stale or missing GPS', () => {
    const live = buildPhase2SosSms({ lat: 17.6868, lng: 83.2185, accuracyM: 12 });
    expect(live).toContain('https://maps.google.com/?q=17.686800,83.218500');
    expect(live).not.toContain('last known');
    const stale = buildPhase2SosSms({ lat: 17.6868, lng: 83.2185, stale: true }, { demo: true });
    expect(stale).toContain('[DEMO]');
    expect(stale).toContain('[last known]');
    expect(buildPhase2SosSms(null)).toContain('Location unavailable');
  });

  it('never confuses queued/sent_to_carrier with delivered', () => {
    expect(smsStatusLabel('queued', 'en').toLowerCase()).not.toContain('delivered');
    expect(smsStatusLabel('sent_to_carrier', 'en').toLowerCase()).toContain('pending');
    expect(smsStatusLabel('delivered', 'en').toLowerCase()).toContain('confirmed');
  });

  it('tracks SOS initiation latency against the 5 s NFR target', () => {
    const tracker = new SosTimingTracker(1000);
    tracker.mark('location', 1200);
    tracker.mark('stateCreated', 1250);
    tracker.mark('siren', 1300);
    tracker.mark('smsInitiated', 1450);
    const r = tracker.report(1500);
    expect(r.totalInitiationMs).toBe(450);
    expect(r.under5s).toBe(true);
  });

  it('triggers Sakhi AI SOS gate directly on Phase-2 TE/HI/EN phrases and secret code word', () => {
    for (const phrase of ['సఖి సహాయం', 'నాకు సహాయం కావాలి', 'సఖి అత్యవసరం', 'सखी मदद', 'मुझे मदद चाहिए', 'सखी इमरजेंसी', 'Hey Sakhi, emergency']) {
      expect(detectUrgency(phrase).level).toBe('now');
      const g = gateAssistantSos({ origin: 'llm', kind: 'safety', silent: false, reason: 'voice', userText: phrase, confirmation: null, now: 1000 });
      expect(g.allow).toBe(true);
    }
    const cw = gateAssistantSos({ origin: 'llm', kind: 'safety', silent: false, reason: 'code', userText: 'Amma, perugu teesukuravali', confirmation: null, now: 1000, codeWord: 'Amma, perugu teesukuravali' });
    expect(cw.allow).toBe(true);
    if (cw.allow) expect(cw.silent).toBe(true);
  });
});
