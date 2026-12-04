// Account form rules: what the sign-in / create-account form accepts, and how phone numbers are normalised before
// trusted contacts are backed up to the account (the database only accepts E.164).
import { describe, it, expect } from 'vitest';
import { validate, toE164 } from '../src/platform/auth-rules';

describe('account form validation', () => {
  it('needs a real-looking email', () => {
    expect(validate('not-an-email', 'longenough1', 'signin')).toMatch(/email/i);
    expect(validate('a@b', 'longenough1', 'signin')).toMatch(/email/i);
    expect(validate('sravani@example.com', 'x', 'signin')).toBeNull();
  });
  it('new accounts need 8+ characters; sign-in only needs a password', () => {
    expect(validate('a@example.com', 'short', 'signup')).toMatch(/8/);
    expect(validate('a@example.com', '', 'signin')).toMatch(/password/i);
    expect(validate('a@example.com', 'long-enough', 'signup')).toBeNull();
  });
});

describe('phone → E.164', () => {
  it('Indian formats', () => {
    expect(toE164('5555500001')).toBe('+915555500001');
    expect(toE164('+91 55555 00001')).toBe('+915555500001');
    expect(toE164('91 5555500001')).toBe('+915555500001');
    expect(toE164('+91-55555-00001')).toBe('+915555500001');
  });
  it('other countries with a + stay as they are; junk is refused', () => {
    expect(toE164('+44 20 7946 0000')).toBe('+442079460000');
    expect(toE164('12345')).toBeNull();
    expect(toE164('')).toBeNull();
    expect(toE164('+0123456789')).toBeNull();
  });
});
