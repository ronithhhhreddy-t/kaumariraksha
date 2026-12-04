// Log lines never carry personal data, and normal release builds write nothing.
import { describe, it, expect, vi } from 'vitest';
import { log, redact, setLogDemo } from '../src/platform/log';

describe('controlled logging', () => {
  it('redacts phone numbers, emails, coordinates and tokens', () => {
    const s = redact('sent to +91 98765 43210 / amma@example.com at 17.68681,83.21850 token eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl');
    expect(s).not.toMatch(/98765|amma@|17\.6868|eyJhbG/);
    expect(s).toContain('<phone>'); expect(s).toContain('<email>'); expect(s).toContain('<coord>'); expect(s).toContain('<token>');
  });
  it('redacts auth headers, PINs, passwords and OTPs', () => {
    const s = redact('Authorization: Bearer abc.def.ghi apikey=sb_publishable_xyz pin=1234 password: hunter2 otp=482913');
    expect(s).not.toMatch(/abc\.def|sb_publishable|1234|hunter2|482913/);
  });
  it('keeps route names and SOS phases readable', () => {
    expect(redact('/(tabs)/protect/contacts')).toBe('/(tabs)/protect/contacts');
    expect(redact('queue inc-42 countdown')).toBe('queue inc-42 countdown');
  });
  it('trace writes only with Demo mode on (outside development)', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    setLogDemo(false); log.trace('nav', '/home'); expect(spy).not.toHaveBeenCalled();
    setLogDemo(true); log.trace('nav', 'call +91 98765 43210'); expect(spy).toHaveBeenCalledWith('[nav] call <phone>');
    setLogDemo(false); spy.mockRestore();
  });
});
