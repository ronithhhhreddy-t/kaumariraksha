// n8n webhook client. The URL comes from VITE_N8N_URL (never hard-coded). LLM keys live in n8n only.
import { config } from '../config.js';
import { isDemo, settings } from './settings.js';

export const n8nEnabled = () => Boolean(config.n8nUrl);

export async function post(type, payload = {}, { timeout = 9000 } = {}) {
  if (!config.n8nUrl || !navigator.onLine) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (config.n8nClientTag) headers['X-Mother-Client'] = config.n8nClientTag;
    const res = await fetch(config.n8nUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ type, timestamp: new Date().toISOString(), source: 'MOTHER001', demo: isDemo(), language: settings().lang, ...payload }),
      signal: ctl.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text.trim()) return { success: true };
    try { return JSON.parse(text); } catch { return { message: text }; }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** n8n workflows answer in different shapes; pick the first text field that exists. */
export function extractReply(r) {
  if (!r) return null;
  if (typeof r === 'string') return r;
  if (Array.isArray(r)) return extractReply(r[0]);
  for (const k of ['response', 'message', 'text', 'reply', 'answer', 'output']) {
    if (typeof r[k] === 'string' && r[k].trim() && r[k] !== 'Webhook received successfully') return r[k];
  }
  if (r.data) return extractReply(r.data);
  return null;
}
