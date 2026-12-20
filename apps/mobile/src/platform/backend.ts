// Backend configuration (Supabase). Values come from apps/mobile/.env → app.config.ts `extra` (see
// .env.example). Only the project URL and the PUBLISHABLE key can ever be here — both are safe in an app;
// Row-Level Security on the server decides what they can read. Everything works without a backend:
// SOS (SMS), the map, the library and Sakhi run on the phone. A URL typed in Settings overrides the env.
import Constants from 'expo-constants';
import { getState } from '../state/store';

type Extra = { supabaseUrl?: string; supabaseKey?: string; webBase?: string; sakhiEngine?: string; contentPackUrl?: string; sakhiLineNumber?: string; demoTestNumber?: string; testBuild?: boolean; evidencePublicKey?: string; relayInboxPublicKey?: string; quickLogin?: { password?: string; stagingRef?: string; personas?: import('@mother/core').DemoPersona[] } | null };
export const extra: Extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/** Supabase project URL in use, or '' when none is configured. */
export function backendBase(): string {
  return (getState().settings.backendUrl || extra.supabaseUrl || '').trim().replace(/\/$/, '');
}
export const backendConfigured = () => Boolean(backendBase());

/** Headers for Supabase Edge Functions and REST (publishable key only). */
export function backendHeaders(json = true): Record<string, string> {
  const h: Record<string, string> = json ? { 'Content-Type': 'application/json' } : {};
  if (extra.supabaseKey) { h.apikey = extra.supabaseKey; h.Authorization = `Bearer ${extra.supabaseKey}`; }
  return h;
}

/** POST to an Edge Function with a timeout. Never throws: returns null when offline or not configured. */
export async function callFunction<T = unknown>(name: string, body: unknown, timeoutMs = 9000): Promise<{ ok: boolean; status: number; data: T | null } | null> {
  const base = backendBase();
  if (!base) return null;
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(`${base}/functions/v1/${name}`, { method: 'POST', headers: backendHeaders(), body: JSON.stringify(body), signal: ctl.signal });
    const data = (await res.json().catch(() => null)) as T | null;
    return { ok: res.ok, status: res.status, data };
  } catch { return null; } finally { clearTimeout(tm); }
}

export const sakhiLineNumber = () => extra.sakhiLineNumber || '';
