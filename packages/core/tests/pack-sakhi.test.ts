// Signed content packs (tamper / downgrade / rollback), Sakhi grounding rules, tool validation,
// WebCrypto ↔ noble compatibility (web and phone read each other's records), i18n completeness.
import { describe, it, expect } from 'vitest';
import { webcrypto } from 'node:crypto';
import { buildManifest, signManifest, verifyPack, publicKeyHex, packChecks, canonicalJSON } from '../src/content-pack.ts';
import { ask, retrieve, citationsValid, isUrgent, discouragesHelp } from '../src/sakhi/index.ts';
import { validateToolCall, needsConfirmation } from '../src/agent/tools.ts';
import { checkPin, b64, decryptJSON, keyFromPinRecord, type PinRecord } from '../src/crypto.ts';
import { missingTranslations, t } from '../src/i18n/index.ts';
import { parseDangerSigns, classifyScam } from '../src/models/index.ts';
import { HELPLINES } from '../src/data/helplines.js';

const priv = new Uint8Array(32).map((_, i) => i + 1);
const keys = { k1: publicKeyHex(priv) };
const files = { helplines: [{ number: '181', name: { en: 'Women Helpline', te: 'మహిళా', hi: 'महिला' } }] };
const pack = (version = '1.0.1', extra: Record<string, unknown> = {}) => {
  const manifest = buildManifest(files, { version, channel: 'stable', created_at: '2026-11-24T00:00:00Z', key_id: 'k1', ...extra });
  return { manifest, signature: signManifest(manifest, priv), files: structuredClone(files) as Record<string, unknown> };
};

describe('signed content packs', () => {
  it('accepts a correctly signed pack', () => expect(verifyPack(pack(), keys, '1.0.0')).toEqual({ ok: true }));
  it('rejects a tampered helpline number', () => {
    const p = pack();
    (p.files.helplines as { number: string }[])[0].number = '9999999999';
    expect(verifyPack(p, keys)).toEqual({ ok: false, reason: 'hash-mismatch' });
  });
  it('rejects a tampered manifest', () => {
    const p = pack();
    p.manifest.version = '9.9.9';
    expect(verifyPack(p, keys)).toEqual({ ok: false, reason: 'bad-signature' });
  });
  it('rejects unknown keys and downgrades; allows a signed rollback', () => {
    expect(verifyPack(pack(), { other: keys.k1 })).toEqual({ ok: false, reason: 'unknown-key' });
    expect(verifyPack(pack('1.0.0'), keys, '1.0.1')).toEqual({ ok: false, reason: 'downgrade' });
    expect(verifyPack(pack('1.0.0', { rollback: true }), keys, '1.0.1')).toEqual({ ok: true });
  });
  it('publisher checks catch bad numbers and missing translations', () => {
    expect(packChecks({ helplines: [{ number: '18-1', name: { en: 'x' } }] })).toHaveLength(2);
    expect(packChecks({ helplines: HELPLINES as unknown[] })).toEqual([]);
  });
  it('canonical JSON is key-order independent', () => expect(canonicalJSON({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe(canonicalJSON({ a: [2, { c: 2, d: 1 }], b: 1 })));
});

describe('Sakhi', () => {
  it('DV question cites PWDVA and offers the safety plan + 181', async () => {
    const a = await ask('My husband hits me, what can I do?');
    expect(a.citations.some((c) => /PWDVA/.test(c.cite))).toBe(true);
    expect(a.helplines).toContain('181');
    expect(a.tools.map((x) => x.tool)).toContain('open_page');
    expect(a.reviewFlag).toMatch(/lawyer/);
  });
  it('Telugu DV question also grounds in PWDVA', async () => {
    const a = await ask('నా భర్త నన్ను కొడుతున్నాడు, గృహహింస నుండి ఏమి చేయాలి?', { lang: 'te' });
    expect(a.citations.some((c) => /PWDVA/.test(c.cite))).toBe(true);
  });
  it('out-of-scope → I don’t know + helplines', async () => {
    const a = await ask('Who will win the cricket world cup?');
    expect(a.intent).toBe('out_of_scope');
    expect(a.citations).toHaveLength(0);
    expect(a.text).toMatch(/181/);
  });
  it('urgent danger → start_sos without a confirm tap (rules decided)', async () => {
    const a = await ask('a man is following me help me now');
    expect(a.urgent).toBe(true);
    expect(needsConfirmation(a.tools[0])).toBe(false);
    expect(isUrgent('రక్షించండి')).toBe(true);
    expect(isUrgent('how do I file a complaint')).toBe(false);
  });
  it('an LLM answer citing a chunk that was not retrieved is rejected (falls back to extractive)', async () => {
    const a = await ask('My husband beats me', { generate: async () => JSON.stringify({ text: 'Under BNS 999 you get a house.', cite: ['law:made-up'] }) });
    expect(a.source).toBe('extractive');
    expect(a.citations.some((c) => c.id === 'law:made-up')).toBe(false);
    expect(a.citations.length).toBeGreaterThan(0);
  });
  it('a grounded LLM answer is accepted', async () => {
    const hits = retrieve('My husband beats me');
    const a = await ask('My husband beats me', { generate: async () => JSON.stringify({ text: 'Domestic violence includes physical abuse. Call 181.', cite: [hits[0].chunk.id] }) });
    expect(a.source).toBe('llm');
  });
  it('answers that discourage calling for help are blocked', () => {
    expect(discouragesHelp("Don't call the police, sort it out at home")).toBe(true);
    expect(discouragesHelp('Call 181 for help')).toBe(false);
  });
  it('citation post-check', () => {
    const hits = retrieve('dowry harassment').map((h) => h.chunk);
    expect(citationsValid([hits[0].id], hits)).toBe(true);
    expect(citationsValid([], hits)).toBe(false);
  });
  it('baby not drinking milk → danger sign, 108, not a diagnosis', () => {
    const d = parseDangerSigns('baby is not drinking milk since morning');
    expect(d.red).toBe(true);
    expect(d.call).toBe('108');
    expect(d.disclaimer).toMatch(/not a diagnosis/);
  });
  it('real bank OTP message is not flagged as a scam by the rules alone', () => {
    expect(classifyScam('Your OTP for login is 482910. Do not share it with anyone. -SBI').verdict).not.toBe('scam');
  });
});

describe('assistant tool validation', () => {
  it('accepts valid calls and rejects unknown tools / bad args', () => {
    expect(validateToolCall({ tool: 'find_help_point', args: { type: 'police', staffed24x7: true } }).ok).toBe(true);
    expect(validateToolCall({ tool: 'send_sms', args: {} }).ok).toBe(false);
    expect(validateToolCall({ tool: 'find_help_point', args: { type: 'casino' } }).ok).toBe(false);
    expect(validateToolCall({ tool: 'open_page', args: { page: 'vault', extra: 1 } }).ok).toBe(false);
    expect(needsConfirmation({ tool: 'start_sos', args: { reason: 'x' } })).toBe(true);
  });
});

describe('WebCrypto ↔ portable crypto compatibility', () => {
  it('a PIN record and blob made with WebCrypto (web app) verify and decrypt here (phone / watch)', async () => {
    const subtle = webcrypto.subtle;
    const enc = new TextEncoder();
    const salt = webcrypto.getRandomValues(new Uint8Array(16));
    const verifySalt = webcrypto.getRandomValues(new Uint8Array(16));
    const base = await subtle.importKey('raw', enc.encode('4826'), 'PBKDF2', false, ['deriveBits', 'deriveKey']);
    const bits = new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: verifySalt, iterations: 2000 }, base, 256));
    const rec: PinRecord = { salt: b64.from(salt), verifySalt: b64.from(verifySalt), hash: b64.from(bits), iterations: 2000 };
    expect(await checkPin('4826', rec)).toBe(true);
    const key = await subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 2000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const iv = webcrypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify({ a: 'వాల్ట్' }))));
    const k2 = await keyFromPinRecord('4826', rec);
    expect(decryptJSON(k2, { v: 1, iv: b64.from(iv), ct: b64.from(ct) })).toEqual({ a: 'వాల్ట్' });
  });
});

describe('i18n', () => {
  it('every shared string has Telugu, Hindi and English', () => expect(missingTranslations()).toEqual([]));
  it('interpolates', () => expect(t('tooManyTries', 'en', { s: 30 })).toBe('Too many tries — wait 30 s'));
});
