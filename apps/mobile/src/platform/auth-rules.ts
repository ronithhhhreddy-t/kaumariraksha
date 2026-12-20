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

/** Phone OTP: 6 digits, and one new code per 60 s (Supabase's own limit is shorter; this keeps SMS cost and
 *  carrier throttling down). Returns the seconds she still has to wait, 0 when she may ask again. */
export const OTP_RESEND_SECONDS = 60;
export const validOtp = (code: string) => /^\d{6}$/.test(code.trim());
export const resendWait = (lastSentAt: number | null, now: number) => (lastSentAt == null ? 0 : Math.max(0, Math.ceil((lastSentAt + OTP_RESEND_SECONDS * 1000 - now) / 1000)));

/** Plain words for Supabase Auth's phone errors. Never says a code was sent when the server said otherwise. */
export function otpErrorText(status: number, msg: string): string {
  if (status === 0) return 'No connection. You can keep using SOS and Sakhi offline and sign in later.';
  if (/unsupported phone provider|phone (signups|provider) .*disabled|sms .*not enabled/i.test(msg)) return 'Sign-in by SMS is not switched on for this server yet. Use email instead.';
  if (status === 429 || /security purposes|rate limit|too many/i.test(msg)) return 'Too many codes asked for. Wait a minute and try again.';
  if (/expired|invalid|token/i.test(msg)) return 'That code is wrong or has expired. Ask for a new one.';
  return 'Could not send or check the code. Try again, or use email.';
}
