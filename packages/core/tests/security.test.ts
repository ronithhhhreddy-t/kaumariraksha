import { describe, it, expect } from 'vitest';
import {
  isValidRole,
  isValidUuid,
  isValidIsoDate,
  validateCoordinates,
  validateContactInput,
  validateMessageLength,
  validateUploadMeta,
  rejectUnknownKeys,
  redactForLog,
} from '../src/security.ts';

describe('R4.3: strict input validation & safe logging', () => {
  it('validates allowed roles and rejects privilege escalation', () => {
    expect(isValidRole('woman_user')).toBe(true);
    expect(isValidRole('trusted_contact')).toBe(true);
    expect(isValidRole('admin')).toBe(true);
    expect(isValidRole('super_root_hacker')).toBe(false);
    expect(isValidRole(null)).toBe(false);
  });

  it('validates UUIDs, ISO dates, coordinates, contacts, messages, uploads', () => {
    expect(isValidUuid('11111111-1111-4111-8111-111111111101')).toBe(true);
    expect(isValidUuid("'; DROP TABLE users;--")).toBe(false);
    expect(isValidIsoDate('2026-12-19')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(validateCoordinates(17.6868, 83.2185).ok).toBe(true);
    expect(validateCoordinates(999, 83).ok).toBe(false);
    expect(validateContactInput({ name: 'Amma', phone: '9876543210' }).ok).toBe(true);
    expect(validateContactInput({ name: 'Bad', phone: '12' }).ok).toBe(false);
    expect(validateMessageLength('hello', 10).ok).toBe(true);
    expect(validateMessageLength('x'.repeat(501), 500).ok).toBe(false);
    expect(validateUploadMeta({ sizeBytes: 1024, mimeType: 'image/png' }).ok).toBe(true);
    expect(validateUploadMeta({ sizeBytes: 20 * 1024 * 1024, mimeType: 'image/png' }).ok).toBe(false);
    expect(validateUploadMeta({ sizeBytes: 1024, mimeType: 'application/x-executable' }).ok).toBe(false);
  });

  it('rejects unknown keys (mass-assignment protection) and redacts secrets/PII', () => {
    expect(rejectUnknownKeys({ lmpDate: '2026-07-01', role: 'admin' }, ['lmpDate', 'dueDate'])).toEqual(['role']);
    const safe = redactForLog({ action: 'sos.trigger', password: 'secret', token: 'abc', lat: 17.68, medical: 'private' });
    expect(safe.action).toBe('sos.trigger');
    expect(safe.password).toBe('[REDACTED]');
    expect(safe.token).toBe('[REDACTED]');
    expect(safe.lat).toBe('[REDACTED]');
    expect(safe.medical).toBe('[REDACTED]');
  });
});
