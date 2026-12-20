// Wrong answers found by talking to Sakhi: a salary question was answered with newborn warning signs, "can't sleep"
// with "baby cannot cry", "what shall I cook" with today's date, and a pregnant worker got "I don't know".
import { describe, it, expect } from 'vitest';
import { createOrchestrator } from '../src/sakhi/index.ts';
const ask = (lang: 'en' | 'te' | 'hi', q: string) => createOrchestrator({ lang, contacts: [], state: 'AP' } as never).respond(q).reply;

describe('everyday and work questions get their own answer', () => {
  it.each([['en', 'my salary is not paid for two months'], ['te', 'నా జీతం ఇవ్వడం లేదు ఏం చేయాలి'], ['hi', 'सैलरी नहीं मिली']] as const)('unpaid salary %s', (l, q) => {
    const r = ask(l, q); expect(r.text).toContain('15100'); expect(r.citations.filter((c) => /health:|pwdva/.test(c.id))).toEqual([]);
  });
  it.each([['en', 'i cant sleep'], ['te', 'నిద్ర పట్టడం లేదు'], ['hi', 'मुझे नींद नहीं आ रही']] as const)('sleep %s', (l, q) => {
    const r = ask(l, q); expect(r.text).toContain('14416'); expect(r.citations).toEqual([]);
  });
  it.each([['en', 'can my boss fire me because i am pregnant'], ['te', 'నేను గర్భవతిని, ఉద్యోగం నుండి తీసేస్తారా'], ['hi', 'गर्भवती होने पर कंपनी निकाल सकती है क्या']] as const)('pregnant at work %s', (l, q) =>
    expect(ask(l, q).citations[0]?.id).toBe('rights:mb-03'));
  it('cooking is not the date, and the date still is', () => {
    expect(ask('te', 'ఈ రోజు ఏం వండాలి').text).not.toMatch(/వారం/); expect(ask('te', 'ఈ రోజు ఏ వారం').text).toMatch(/వారం/);
  });
  it.each([['en', 'my shoes are dirty'], ['te', 'మా పక్కింటివాళ్ళు గోల చేస్తున్నారు'], ['hi', 'मेरी सहेली मुझसे नाराज़ है']] as const)('listens to a plain statement %s', (l, q) =>
    expect(ask(l, q).intent).toBe('smalltalk'));
  it('sadness after a birth still gets counselling', () => {
    const r = ask('en', 'after delivery I feel sad and cry all the time');
    expect(r.intent).toBe('mental'); expect(r.helplines).toContain('14416');
  });
  it('a pregnancy she mentioned earlier does not turn "can\'t sleep" into a danger sign', () => {
    const b = createOrchestrator({ lang: 'en', contacts: [], state: 'AP' } as never);
    const law = b.respond('Can my boss fire me because I am pregnant').reply.citations[0];
    expect(law.verifiedOn).toBeUndefined();
    const r = b.respond('Mujhe neend nahi aa rahi').reply;
    expect(r.text).toContain('14416'); expect(r.citations).toEqual([]);
    expect(b.respond('I have a bad headache and blurred vision').reply.intent).toBe('health_danger');
  });
  it('"I am not pregnant" is remembered as no', () => {
    for (const [l, yes, no] of [['en', 'I am pregnant', 'I am not pregnant'], ['te', 'నేను గర్భవతిని', 'నేను గర్భవతిని కాదు'], ['hi', 'मैं गर्भवती हूँ', 'मैं गर्भवती नहीं हूँ']] as const) {
      const b = createOrchestrator({ lang: l, contacts: [], state: 'AP' } as never);
      b.respond(yes); expect(JSON.stringify(b.state())).toContain('"pregnant":true');
      b.respond(no); expect(JSON.stringify(b.state())).toContain('"pregnant":false');
    }
  });
  it.each([['en', 'I am not pregnant'], ['en', 'I am pregnant'], ['te', 'నేను గర్భవతిని కాదు'], ['te', 'నేను గర్భవతిని'], ['hi', 'मैं गर्भवती नहीं हूँ'], ['hi', 'मैं गर्भवती हूँ']] as const)('no danger sign for a plain statement: %s %s', (l, q) => {
    const r = ask(l, q); expect(r.intent).toBe('smalltalk'); expect(r.helplines).toEqual([]);
  });
  it.each([['en', 'I am pregnant and bleeding'], ['te', 'నేను గర్భవతిని, రక్తస్రావం అవుతోంది'], ['hi', 'मैं गर्भवती हूँ और खून बह रहा है']] as const)('a real danger sign still warns: %s %s', (l, q) =>
    expect(ask(l, q).helplines.some((h) => /^10[28]$/.test(h))).toBe(true));
  it.each([['en', 'I am 5 months pregnant'], ['en', 'my sister is pregnant'], ['en', 'my baby is sleeping'], ['en', 'my son started school'], ['te', 'మా బాబు బాగున్నాడు'], ['hi', 'मेरा बच्चा स्कूल जाता है']] as const)('news is not an alarm: %s %s', (l, q) => {
    const r = ask(l, q); expect(r.intent).toBe('smalltalk'); expect(r.citations).toEqual([]);
  });
  it.each(['my baby is not drinking milk', 'baby stopped moving', 'my baby feels very hot', 'I am 8 months pregnant and my vision is blurred', 'my baby turned blue', 'my baby is breathing fast', 'మా బాబు పాలు తాగడం లేదు', 'मेरा बच्चा दूध नहीं पी रहा'])('a symptom still alarms: %s', (q) =>
    expect(ask('en', q).intent).toBe('health_danger'));
  it('swollen legs and face in pregnancy (Telugu) gets the danger-sign entry, not small talk', () => {
    const r = ask('te', 'గర్భంలో కాళ్ళు, ముఖం బాగా వాచాయి');
    expect(r.citations.map((c) => c.id)).toContain('health:p-swell'); expect(r.helplines).toContain('108');
  });
  it('serious meanings win', () => {
    expect(ask('en', 'my baby is not able to sleep and has fever').intent).toBe('health_danger');
    expect(ask('en', 'my husband takes my salary').intent).toBe('dv');
    expect(ask('en', "i can't sleep because i want to die").intent).toBe('crisis');
    expect(ask('en', 'my boss touched me and did not pay my salary').intent).toBe('workplace');
  });
});
