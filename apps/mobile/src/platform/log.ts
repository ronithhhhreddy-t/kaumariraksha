// The only place app code writes logs. Rules:
//  - trace(): diagnostic lines (route names, SOS phase, sync ids). Only in a development build or with Demo mode
//    on, where the device tests read them from logcat. Never in a normal release.
//  - warn(): something failed that the user does not need to see raw. Development builds only.
//  - Everything is redacted first: no phone numbers, emails, coordinates, tokens, auth headers, PINs or passwords
//    leave through a log line. Medical details, vault content and Sakhi chats are never passed to log() at all.
//  - Screens never show an exception's message; they show a plain sentence and call warn() with the detail.
declare const __DEV__: boolean | undefined;
const DEV = typeof __DEV__ !== 'undefined' && Boolean(__DEV__);
let demo = false;

/** Set from the app root when Demo mode changes (kept out of the store to avoid an import cycle). */
export function setLogDemo(on: boolean) { demo = on; }

export function redact(s: string): string {
  return s
    .replace(/\b(authorization|apikey|api_key|x-api-key)\b\s*[:=]\s*(bearer\s+)?\S+/gi, '$1: <secret>')
    .replace(/\bbearer\s+\S+/gi, 'Bearer <secret>')
    .replace(/\b(password|passwd|pwd|pin|otp|code ?word|token)\b\s*[:=]\s*\S+/gi, '$1: <secret>')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<email>')
    .replace(/\b(eyJ[\w-]+\.[\w-]+\.[\w-]+|sb_[\w-]{10,}|[A-Za-z0-9_-]{32,})\b/g, '<token>')
    .replace(/\+?\d[\d\s-]{7,}\d/g, '<phone>')
    .replace(/-?\d{1,3}\.\d{4,}/g, '<coord>');
}

const text = (x: unknown) => (x instanceof Error ? `${x.name}: ${x.message}` : typeof x === 'string' ? x : (() => { try { return JSON.stringify(x); } catch { return String(x); } })());

export const log = {
  trace(tag: string, msg: string) { if (DEV || demo) console.log(`[${tag}] ${redact(msg)}`); },
  warn(tag: string, msg: string, detail?: unknown) { if (DEV) console.warn(`[${tag}] ${redact(msg)}${detail === undefined ? '' : ` ${redact(text(detail).slice(0, 300))}`}`); },
};
