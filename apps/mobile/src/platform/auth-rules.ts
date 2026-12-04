// Pure account rules shared by the account screen and src/platform/auth.ts (no React Native imports, so the
// unit tests in tests/auth-rules.test.ts run in Node): email / password validation and Indian phone → E.164.
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function validate(email: string, password: string, mode: 'signin' | 'signup'): string | null {
  if (!EMAIL.test(email.trim())) return 'Enter a valid email address.';
  if (mode === 'signup' && password.length < 8) return 'Use at least 8 characters for the password.';
  if (!password) return 'Enter your password.';
  return null;
}

/** "+91 55555 00001", "5555500001", "915555500001" → "+915555500001" (India default); null if not a phone number. */
export function toE164(phone: string): string | null {
  const d = phone.replace(/[^\d+]/g, '');
  const digits = d.replace(/\D/g, '');
  if (d.startsWith('+')) return /^\+[1-9]\d{7,14}$/.test('+' + digits) ? '+' + digits : null;
  if (digits.length === 10) return '+91' + digits;
  if (digits.length === 12 && digits.startsWith('91')) return '+' + digits;
  return null;
}
