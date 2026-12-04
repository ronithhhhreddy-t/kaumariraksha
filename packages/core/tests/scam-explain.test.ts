// Scam checker explainability: every verdict names the exact phrases that raised it, says why each red flag
// matters in her language, and whole-word matching stops ordinary words ("shopping", "speed") from flagging.
import { describe, it, expect } from 'vitest';
import { checkScam, highlightScam, scamPhrases, SCAM_TEXT_L, scamText } from '../src/scam-rules.ts';
import { classifyScam } from '../src/models/index.ts';

describe('scam explainability', () => {
  const msg = 'This is CBI officer. You are under digital arrest for money laundering. Stay on video call and do not tell anyone. Transfer 50,000 by UPI immediately.';
  it('a digital-arrest script: verdict scam, with the exact phrases and their positions', () => {
    const r = checkScam(msg);
    expect(r.verdict).toBe('scam');
    const texts = r.phrases.map((p) => p.text.toLowerCase());
    for (const w of ['cbi', 'digital arrest', 'money laundering', 'stay on video call', 'do not tell', 'transfer', 'upi', 'immediately']) expect(texts, w).toContain(w);
    for (const p of r.phrases) expect(msg.slice(p.start, p.end)).toBe(p.text);
    expect(texts).not.toContain('arrest'); // the longer phrase wins
  });
  it('every flag says why it matters, in English, Telugu and Hindi', () => {
    for (const f of checkScam(msg).flags) for (const l of ['en', 'te', 'hi'] as const) { expect(f.why[l], `${f.key} ${l}`).toBeTruthy(); expect(f.labelL[l]).toBeTruthy(); }
  });
  it('highlight pieces rebuild the original text exactly', () => {
    const r = checkScam(msg);
    const parts = highlightScam(msg, r.phrases);
    expect(parts.map((p) => p.text).join('')).toBe(msg);
    expect(parts.filter((p) => p.group).length).toBe(r.phrases.length);
  });
  it('ordinary words are not red flags (whole-word matching)', () => {
    expect(scamPhrases('Going shopping, will pick up the kids at speed school')).toEqual([]);
    expect(checkScam("I won't be late, linked the photos in our family group").verdict).toBe('unclear');
  });
  it('Telugu and Hindi phrases are found as written', () => {
    expect(checkScam('పోలీస్ నుంచి మాట్లాడుతున్నాం, మీ మీద అరెస్ట్ వారెంట్, వెంటనే డబ్బు పంపండి').flags.map((f) => f.key)).toEqual(expect.arrayContaining(['authority', 'threat', 'payment', 'urgency']));
    expect(checkScam('मैं पुलिस से हूँ, आपको गिरफ़्तार करेंगे, तुरंत पैसे भेजो').verdict).toBe('scam');
  });
  it('the classifier result carries the same phrases (model or rules)', () => {
    const r = classifyScam(msg);
    expect(r.phrases.length).toBeGreaterThan(5);
    expect(r.call).toBe('1930');
  });
  it('every verdict title and advice the checker can show has Telugu and Hindi', () => {
    const msgs = [msg, 'Your OTP for login is 4829', 'you won a lottery prize pay processing fee by UPI', 'I will leak your morphed photos', 'Update KYC by clicking this link, account blocked', 'hello', 'invest in crypto double money transfer now', 'FedEx parcel held at customs pay now', 'job offer pay registration fee'];
    for (const m of msgs) { const r = classifyScam(m); for (const s of [r.title, r.advice]) { expect(SCAM_TEXT_L[s], s).toBeTruthy(); expect(scamText(s, 'te')).not.toBe(s); expect(scamText(s, 'hi')).not.toBe(s); } }
  });
});
