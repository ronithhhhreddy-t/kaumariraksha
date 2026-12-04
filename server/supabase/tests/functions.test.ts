// Unit tests for the Edge Functions' shared logic (validation, tokens, SMS text). The SQL side of the same
// flows is covered by the pgTAP files in this folder (npm run test:db).
import { describe, expect, it } from 'vitest';
import { cleanSosBody, parseDeviceToken, randomToken, serverSmsText, sha256Hex, trackUrl, validToken } from '../functions/_shared/logic.ts';

const dev = '11111111-1111-4111-8111-111111111111.' + 'a'.repeat(40);

describe('edge function logic', () => {
  it('tracking tokens are random, URL-safe and accepted by the validator', () => {
    const a = randomToken(); const b = randomToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(validToken(a)).toBe(true);
    expect(validToken('short')).toBe(false);
    expect(validToken('../../etc/passwd-aaaaaaaaaaaaaaa')).toBe(false);
  });
  it('sha256 matches the SQL side (extensions.digest)', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('device credential needs a uuid and a 32+ character secret', () => {
    expect(parseDeviceToken(dev)?.id).toBe('11111111-1111-4111-8111-111111111111');
    expect(parseDeviceToken('11111111-1111-4111-8111-111111111111.short')).toBeNull();
    expect(parseDeviceToken('not-a-uuid.' + 'a'.repeat(40))).toBeNull();
    expect(parseDeviceToken(dev + '.extra')).toBeNull();
    expect(parseDeviceToken(42)).toBeNull();
  });
  it('SOS bodies are validated and trimmed; demo is the default', () => {
    expect(cleanSosBody(null)).toMatch(/JSON object/);
    expect(cleanSosBody({ incidentId: 'x', deviceToken: dev })).toMatch(/incidentId/);
    expect(cleanSosBody({ incidentId: 'inc_12345', deviceToken: 'bad' })).toMatch(/deviceToken/);
    const b = cleanSosBody({ incidentId: 'inc_12345', deviceToken: dev, location: { lat: 17.7, lng: 83.3 }, trail: [{ lat: 999, lng: 0 }, { lat: 17.7, lng: 83.3 }], contacts: Array(9).fill({ name: 'A', phone: '+915555500001' }) });
    if (typeof b === 'string') throw new Error(b);
    expect(b.demo).toBe(true);
    expect(b.trail).toHaveLength(1);
    expect(b.contacts).toHaveLength(5);
    expect(b.phase).toBe('active');
  });
  it('accepts the v3 / watch lite payload', () => {
    const b = cleanSosBody({ id: 'inc_watch_1', k: 'medical', f: { lat: 17.7, lng: 83.3 }, b: 0.3, d: true, deviceToken: dev });
    if (typeof b === 'string') throw new Error(b);
    expect(b.kind).toBe('medical');
    expect(b.battery).toBe(0.3);
    expect(b.location?.lat).toBe(17.7);
  });
  it('server SMS is one GSM-7 segment and keeps the link', () => {
    const link = trackUrl('https://kaumariraksha.example', randomToken());
    const s = serverSmsText('Srāvaṇi Devi Konda Reddy Very Long Name', link, true);
    expect(s.length).toBeLessThanOrEqual(160);
    expect(s).toContain(link);
    expect(s.startsWith('[DEMO]')).toBe(true);
    expect(/^[\x20-\x7E]*$/.test(s)).toBe(true);
  });
});
