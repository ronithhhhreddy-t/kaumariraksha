// Offline voice packs: the honesty rule of the language matrix and the download / switch rules.
import { describe, it, expect } from 'vitest';
import { VOICE_PACKS, VOICE_PACK_CANDIDATES, activePack, canDownload, languageMatrix, resumeOffset, validatePack, type InstalledPack, type OsVoice, type VoicePack } from '../src/voice-packs.ts';

const none: OsVoice = { asrOnDevice: false, asrServer: false, ttsVoice: false };
const os = (o: Partial<Record<'en' | 'te' | 'hi', Partial<OsVoice>>>) => ({ en: { ...none, ...o.en }, te: { ...none, ...o.te }, hi: { ...none, ...o.hi } });
const pack = (p: Partial<VoicePack> = {}): VoicePack => ({ id: 'te-asr-test', version: 1, lang: 'te', kind: 'asr', engine: 'sherpa-onnx', url: 'https://example.invalid/te.tar.bz2', bytes: 140 * 1048576, sha256: 'a'.repeat(64), licence: 'MIT', source: 'test', ...p });
const inst = (p: Partial<InstalledPack>): InstalledPack => ({ id: 'x', version: 1, lang: 'te', kind: 'asr', verified: true, ...p });

describe('language matrix honesty', () => {
  it('a language is "offline voice" only with BOTH offline listening and offline speaking', () => {
    const rows = languageMatrix([], os({ en: { asrOnDevice: true, ttsVoice: true }, te: { ttsVoice: true }, hi: { asrOnDevice: true } }), false);
    expect(rows.map((r) => r.label)).toEqual(['offline_voice', 'offline_speak_only', 'offline_listen_only']);
    expect(rows.filter((r) => r.offlineVoice).map((r) => r.lang)).toEqual(['en']);
  });
  it('server speech recognition is never offline', () => {
    const [en] = languageMatrix([], os({ en: { asrServer: true } }), false);
    expect(en.label).toBe('needs_internet');
    expect(en.offlineVoice).toBe(false);
  });
  it('downloaded packs count only when an offline engine is built in and the pack checksum passed', () => {
    const packs = [inst({ kind: 'asr' }), inst({ id: 'y', kind: 'tts' })];
    expect(languageMatrix(packs, os({}), false)[1].label).toBe('not_available'); // no runtime in this build
    expect(languageMatrix(packs, os({}), true)[1].label).toBe('offline_voice');
    expect(languageMatrix([inst({ kind: 'asr', verified: false }), inst({ id: 'y', kind: 'tts' })], os({}), true)[1].label).toBe('offline_speak_only');
  });
});

describe('voice pack rules', () => {
  it('nothing is offered until it passes licence review and an on-phone test', () => {
    expect(VOICE_PACKS).toHaveLength(0);
    for (const p of VOICE_PACKS) expect(validatePack(p)).toBeNull();
    expect(VOICE_PACK_CANDIDATES.find((c) => /MMS/.test(c.name))?.verdict).toBe('rejected');
  });
  it('rejects non-commercial and copyleft licences, bad hashes, http and oversized packs', () => {
    expect(validatePack(pack())).toBeNull();
    expect(validatePack(pack({ licence: 'CC-BY-NC-4.0' }))).toBe('licence');
    expect(validatePack(pack({ licence: 'GPL-3.0' }))).toBe('licence');
    expect(validatePack(pack({ sha256: 'xyz' }))).toBe('sha256');
    expect(validatePack(pack({ url: 'http://example.invalid/a' }))).toBe('url');
    expect(validatePack(pack({ bytes: 2e9 }))).toBe('size');
  });
  it('downloads only on Wi-Fi and with room to spare', () => {
    expect(canDownload(pack(), { wifi: false, freeBytes: 5e9 })).toBe('wifi_required');
    expect(canDownload(pack(), { wifi: true, freeBytes: 150 * 1048576 })).toBe('no_space');
    expect(canDownload(pack(), { wifi: true, freeBytes: 5e9 })).toBe('ok');
  });
  it('resumes a paused download; a partial file bigger than the pack starts over', () => {
    expect(resumeOffset(pack(), 1000)).toBe(1000);
    expect(resumeOffset(pack(), 0)).toBe(0);
    expect(resumeOffset(pack(), 999 * 1048576)).toBe(0);
  });
  it('switch: her choice wins if verified, else the newest verified version', () => {
    const list = [inst({ id: 'a', version: 1 }), inst({ id: 'b', version: 3 }), inst({ id: 'c', version: 4, verified: false })];
    expect(activePack(list, 'te', 'asr')?.id).toBe('b');
    expect(activePack(list, 'te', 'asr', 'a')?.id).toBe('a');
    expect(activePack(list, 'te', 'asr', 'c')?.id).toBe('b');
    expect(activePack(list, 'hi', 'asr')).toBeNull();
  });
});
