// The release secret scanner (scripts/scan-secrets.ts) must find what it claims to find, including Hermes's UTF-16.
import { describe, it, expect } from 'vitest';
import { scanBuffer } from '../../../scripts/scan-secrets.ts';

const S = [{ name: 'x:DEMO_USER_PASSWORD', value: 'Correct-Horse-9' }];
const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role, iss: 'supabase' })).toString('base64url')}.c2lnbmF0dXJlc2lnbmF0dXJl`;
describe('secret scanner', () => {
  it('finds a local secret value as UTF-8 and as UTF-16LE, and names it without the value', () => {
    expect(scanBuffer(Buffer.from('a Correct-Horse-9 b'), S, false)).toEqual(['value of x:DEMO_USER_PASSWORD']);
    expect(scanBuffer(Buffer.concat([Buffer.from('xx'), Buffer.from('Correct-Horse-9', 'utf16le')]), S, false)).toHaveLength(1);
  });
  it('finds token shapes; a service-role JWT yes, an anon JWT no', () => {
    expect(scanBuffer(Buffer.from(`k=${jwt('service_role')}`), [], false)).toEqual(['JWT with role service_role']);
    expect(scanBuffer(Buffer.from(`k=${jwt('anon')}`), [], false)).toEqual([]);
    expect(scanBuffer(Buffer.from('sb_secret_abcdefghijklmnop'), [], false)[0]).toMatch(/sb_secret_/);
    expect(scanBuffer(Buffer.from('-----BEGIN PRIVATE KEY-----'), [], false)).toHaveLength(1);
  });
  it('Quick Login markers count only for production builds', () => {
    const b = Buffer.from('{"quickLogin":{"email":"demo.owner@mother001.test"}}');
    expect(scanBuffer(b, [], false)).toEqual([]);
    expect(scanBuffer(b, [], true)).toHaveLength(1);
  });
});
