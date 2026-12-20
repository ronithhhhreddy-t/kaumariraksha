// R4.3: Shared strict input validation & safe-logging helpers (prevents injection, mass assignment,
// invalid roles, bad coordinates/dates, oversized uploads, and PII leakage in logs).
import { normaliseIndianPhone } from './voice-sos.ts';

export type Phase2Role = 'woman_user' | 'trusted_contact' | 'admin';
export const PHASE2_ROLES: readonly Phase2Role[] = ['woman_user', 'trusted_contact', 'admin'];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_UPLOAD_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf', 'audio/mp4', 'audio/m4a', 'audio/webm', 'application/octet-stream']);
const MAX_UPLOAD_BYTES = 9 * 1024 * 1024; // 9 MB (matches Supabase sos-evidence bucket)

export function isValidRole(r: unknown): r is Phase2Role {
  return typeof r === 'string' && (PHASE2_ROLES as readonly string[]).includes(r);
}

export function isValidUuid(id: unknown): id is string {
  return typeof id === 'string' && UUID_RE.test(id);
}

export function isValidIsoDate(d: unknown): d is string {
  if (typeof d !== 'string' || !ISO_DATE_RE.test(d)) return false;
  const parsed = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === d;
}

export function validateCoordinates(lat: unknown, lng: unknown): { ok: true; lat: number; lng: number } | { ok: false; error: string } {
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ok: false, error: 'latitude and longitude must be finite numbers' };
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { ok: false, error: 'coordinates out of range' };
  }
  return { ok: true, lat, lng };
}

export function validateContactInput(input: unknown): { ok: true; name: string; phone: string } | { ok: false; error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'contact must be an object' };
  const rec = input as Record<string, unknown>;
  const name = typeof rec.name === 'string' ? rec.name.trim() : '';
  if (!name || name.length > 80) return { ok: false, error: 'contact name must be 1..80 characters' };
  const phone = normaliseIndianPhone(typeof rec.phone === 'string' ? rec.phone : '');
  if (!phone) return { ok: false, error: 'invalid phone number' };
  return { ok: true, name, phone };
}

export function validateMessageLength(msg: unknown, max = 500): { ok: true; text: string } | { ok: false; error: string } {
  if (typeof msg !== 'string') return { ok: false, error: 'message must be a string' };
  const text = msg.trim();
  if (text.length > max) return { ok: false, error: `message exceeds ${max} characters` };
  return { ok: true, text };
}

export function validateUploadMeta(meta: { sizeBytes: unknown; mimeType: unknown }): { ok: true } | { ok: false; error: string } {
  if (typeof meta.sizeBytes !== 'number' || !Number.isFinite(meta.sizeBytes) || meta.sizeBytes <= 0) {
    return { ok: false, error: 'invalid file size' };
  }
  if (meta.sizeBytes > MAX_UPLOAD_BYTES) return { ok: false, error: 'file exceeds 9 MB limit' };
  if (typeof meta.mimeType !== 'string' || !ALLOWED_UPLOAD_TYPES.has(meta.mimeType.toLowerCase())) {
    return { ok: false, error: 'unsupported file type' };
  }
  return { ok: true };
}

/** Rejects unexpected keys to prevent mass-assignment attacks (e.g. injecting `role: "admin"`). */
export function rejectUnknownKeys(obj: Record<string, unknown>, allowed: readonly string[]): string[] {
  const allow = new Set(allowed);
  return Object.keys(obj).filter((k) => !allow.has(k));
}

/** Strips sensitive keys before writing to any log or audit metadata. */
const REDACT_KEYS = new Set(['password', 'token', 'accessToken', 'refreshToken', 'secret', 'authorization', 'apikey', 'cookie', 'lat', 'lng', 'coordinates', 'medical', 'medicalNotes', 'ssn', 'aadhaar']);
export function redactForLog(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    out[k] = REDACT_KEYS.has(k) ? '[REDACTED]' : v;
  }
  return out;
}
