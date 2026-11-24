// The 28 original web-app tests, moved into packages/core (guide §14). Same assertions as before.
import { describe, it, expect } from 'vitest';
import { evaluate, soundSignal, speakerPenalty, repeatedPattern } from '../src/fusion.ts';
import { computeScore, nightFactor, reportWeight } from '../src/safety-score.ts';
import { checkScam } from '../src/scam-rules.ts';
import { cleanPlate, isValidPlate } from '../src/text.ts';
import { evaluate as schemes } from '../src/data/schemes.js';
import { retrieve } from '../src/data/legal-kb.js';
import { matchKeyword, tokenMatch, normalize } from '../src/voice-match.ts';
import { DANGER_SIGNS, DANGER_SIGNS_SOURCE } from '../src/data/health.js';
import { makePinRecord, checkPin, keyFromPinRecord, encryptJSON, decryptJSON, sha256Hex } from '../src/crypto.ts';

const loud = [{ scream: 0.8, speaker: 0.1 }, { scream: 0.7, speaker: 0.1 }, { scream: 0.9, speaker: 0.1 }];
const at = (h: number) => { const d = new Date(2026, 10, 20); d.setHours(h, 0, 0, 0); return d; };

describe('false-alarm filter (fusion)', () => {
  it('needs 2 of the last 3 frames for a sound signal', () => {
    expect(soundSignal([{ scream: 0.6 }, { scream: 0.1 }, { scream: 0.2 }])).toBe(false);
    expect(soundSignal(loud)).toBe(true);
  });
  it('TV scream with the phone still at home is ignored as speaker audio', () => {
    const r = evaluate({ frames: loud.map((f) => ({ ...f, speaker: 0.8 })), motion: { peakG: 1 }, context: { night: false } });
    expect(r.speakerPenalty).toBe(true);
    expect(r.decision).toBe('ignore');
    expect(r.reasons.join(' ')).toMatch(/speaker audio/);
  });
  it('scream + shaking phone at night starts the countdown', () => {
    const r = evaluate({ frames: loud, motion: { peakG: 3.2 }, context: { night: true } });
    expect(r.signals).toBe(3);
    expect(r.decision).toBe('countdown');
  });
  it('repeated screams at a steady loudness look like a movie', () => {
    const now = Date.now();
    expect(repeatedPattern(Array.from({ length: 5 }, (_, i) => ({ t: now - i * 30000, loudness: 3 })), now)).toBe(true);
    expect(repeatedPattern([{ t: now, loudness: 3 }], now)).toBe(false);
  });
  it('festival mode: a gunshot-like bang alone never counts as sound', () => {
    const r = evaluate({ frames: loud, motion: { peakG: 1 }, context: { night: true }, festival: true, kind: 'gunshot' });
    expect(r.sound).toBe(false);
    expect(r.decision).toBe('ignore');
  });
  it('the phone playing media counts as speaker audio', () => {
    expect(speakerPenalty(loud, { phonePlaying: true })).toBe(true);
  });
});

describe('safety score', () => {
  const here = { lat: 17.7, lng: 83.3 };
  const help = [{ lat: 17.7005, lng: 83.3005, staffed24x7: true, type: 'police' }];
  it('is ~100 at midday next to staffed help with no reports', () => {
    const s = computeScore({ at: here, date: at(12), reports: [{ lat: 17.705, lng: 83.305, severity: 1, category: 'safe', createdAt: Date.now() }], helpPoints: help });
    expect(s.score).toBeGreaterThanOrEqual(99);
    expect(s.band).toBe('green');
  });
  it('drops at night and turns red with recent danger reports', () => {
    const reports = Array.from({ length: 4 }, () => ({ lat: 17.7001, lng: 83.3001, severity: 5, category: 'harassment', createdAt: Date.now() - 3600_000 }));
    const s = computeScore({ at: here, date: at(23), reports, helpPoints: help });
    expect(s.score).toBeLessThan(50);
    expect(s.band).toBe('red');
  });
  it('night factor ramps at the edges', () => {
    expect(nightFactor(at(22))).toBe(1);
    expect(nightFactor(at(20))).toBeCloseTo(0.5);
    expect(nightFactor(at(12))).toBe(0);
  });
  it('report weight decays and ignores old reports', () => {
    const now = Date.now();
    expect(reportWeight({ severity: 4, createdAt: now }, now)).toBeCloseTo(4);
    expect(reportWeight({ severity: 4, createdAt: now - 72 * 3600_000 }, now)).toBeCloseTo(4 / Math.E);
    expect(reportWeight({ severity: 4, createdAt: now - 31 * 86400_000 }, now)).toBe(0);
  });
});

describe('scam rules', () => {
  it('flags a digital-arrest call', () => {
    expect(checkScam('Caller from CBI says I am under digital arrest, stay on video call and transfer money by UPI').verdict).toBe('scam');
  });
  it('flags lottery + payment as likely', () => {
    expect(checkScam('You won a lottery prize, pay processing fee by UPI').verdict).toBe('likely');
  });
  it('leaves normal messages alone', () => {
    expect(checkScam('Hi it is Amma, reaching home by 8').verdict).toBe('unclear');
  });
});

describe('number plates', () => {
  it('cleans and validates Indian plates', () => {
    expect(cleanPlate('ap31ab1234')).toBe('AP 31 AB 1234');
    expect(isValidPlate('AP 31 AB 1234')).toBe(true);
    expect(isValidPlate('22 BH 1234 AA')).toBe(true);
    expect(isValidPlate('HELLO')).toBe(false);
  });
  it('fixes OCR digit/letter swaps in the state code', () => {
    expect(cleanPlate('5P 09 C 7777')).toBe('SP 09 C 7777');
  });
});

describe('voice matching', () => {
  it('is transliteration tolerant', () => {
    expect(normalize('Kaapaadandi!')).toBe('kapadandi');
    expect(matchKeyword('please kaapaadandi', ['kapadandi'])).toBe('kapadandi');
    expect(matchKeyword('బచావో కాపాడండి', ['కాపాడండి'])).toBe('కాపాడండి');
    expect(matchKeyword('I am going to the market', ['help me'])).toBe(null);
  });
  it('MCP-card danger signs are found from typed text', () => {
    const kw = (id: string) => (DANGER_SIGNS as { id: string; kw: string[] }[]).find((d) => d.id === id)!.kw;
    expect(matchKeyword('labour pains for 12 hours now', kw('p-labour'))).toBeTruthy();
    expect(matchKeyword('very breathless and tired', kw('p-anaemia'))).toBeTruthy();
    expect(matchKeyword('there is blood in stool', kw('n-stool'))).toBeTruthy();
    expect(matchKeyword('baby is not crying', kw('n-cry'))).toBeTruthy();
    expect(DANGER_SIGNS_SOURCE.source).toMatch(/^https:\/\/nhm\.gov\.in\//);
  });
  it('code word needs ~80 % of its words', () => {
    expect(tokenMatch('amma perugu teesukuravali', 'Amma, perugu teesukuravali')).toBe(1);
    expect(tokenMatch('amma i am fine', 'Amma, perugu teesukuravali')).toBeLessThan(0.8);
  });
});

describe('schemes and legal retrieval', () => {
  const st = (a: Record<string, string>) => Object.fromEntries(schemes(a).map((x: { scheme: { id: string }; status: string }) => [x.scheme.id, x.status]));
  it('pregnant first-time mother with a BPL card is eligible for PMMVY and JSSK', () => {
    const s = st({ pregnant: 'yes', childNo: '1', card: 'yes', income: 'low', state: 'AP', govtJob: 'no' });
    expect(s.pmmvy).toBe('eligible');
    expect(s.jssk).toBe('eligible');
    expect(s.jsy).toBe('eligible');
  });
  it('second child boy is not eligible for PMMVY', () => {
    expect(st({ pregnant: 'yes', childNo: '2b' }).pmmvy).toBe('no');
  });
  it('regular government / PSU job excludes PMMVY (NFSA exclusion, PIB 19 Mar 2025)', () => {
    expect(st({ pregnant: 'yes', childNo: '1', income: 'low', govtJob: 'yes' }).pmmvy).toBe('no');
  });
  it('state schemes only show for their own state', () => {
    const ts = st({ pregnant: 'yes', state: 'TS', income: 'low' });
    expect(ts['ts-arogya']).toBe('eligible');
    expect(ts['ts-kalyana']).toBe('maybe');
    expect(ts['ap-dv-cell']).toBe('no');
    const ap = st({ pregnant: 'yes', state: 'AP', violence: 'yes' });
    expect(ap['ts-arogya']).toBe('no');
    expect(ap['ap-dv-cell']).toBe('eligible');
    expect(ap['ap-relief']).toBe('maybe');
  });
  it('every scheme carries an official link and a verification date', () => {
    for (const { scheme } of schemes({}) as unknown as { scheme: { link: string; verified_on: string } }[]) {
      expect(scheme.link).toMatch(/^https:\/\//);
      expect(scheme.verified_on).toBe('2026-11-24');
    }
  });
  it('answers carry an act and section', () => {
    const hits = retrieve('My husband beats me and threatens to throw me out of the house');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].e.act).toMatch(/PWDVA|BNS/);
  });
  it('unknown questions return nothing (no guessing)', () => {
    expect(retrieve('what is the capital of mars')).toHaveLength(0);
  });
});

describe('crypto', () => {
  it('PIN records verify only the right PIN', async () => {
    const rec = await makePinRecord('1234');
    expect(await checkPin('1234', rec)).toBe(true);
    expect(await checkPin('9999', rec)).toBe(false);
    expect(JSON.stringify(rec)).not.toContain('1234');
  });
  it('encrypt / decrypt round-trip with a PIN key', async () => {
    const rec = await makePinRecord('2580');
    const key = await keyFromPinRecord('2580', rec);
    const blob = encryptJSON(key, { note: 'safe word' });
    expect(blob.ct).not.toContain('safe word');
    expect(decryptJSON(key, blob)).toEqual({ note: 'safe word' });
    const wrong = await keyFromPinRecord('0000', rec);
    expect(() => decryptJSON(wrong, blob)).toThrow();
  });
  it('sha256 matches the known vector', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
