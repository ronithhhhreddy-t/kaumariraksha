// Offline-first incident sync for the iPhone (v4). The coordinator never waits for this: the local SOS runs
// first (SMS composer, call, location, recording), and this file mirrors the incident to the optional
// Supabase backend whenever there is a network:
//   device credential  "<uuid>.<secret>" made once and kept in the Keychain (this device only); the server
//                      stores only a hash, so only this phone (or its paired watch) can update its incidents
//   outbox             persisted inside the encrypted state; latest state per incident wins; retries with
//                      backoff; an unsynced incident is never dropped (core/sync.ts)
//   contact answers    polled through this incident's own tracking link and fed to the coordinator as ACK
//                      events (origin 'contact') — the coordinator decides whether escalation stops
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as ExpoCrypto from 'expo-crypto';
import { sync, crypto as C, type agent } from '@mother/core';
import { getState, update } from '../state/store';
import { backendBase, backendHeaders } from './backend';
import { accessToken } from './auth';
import { log } from './log';

let cached: string | null = null;
export async function deviceToken(): Promise<string> {
  if (cached) return cached;
  let t = await SecureStore.getItemAsync('mother.deviceToken');
  if (!t) {
    const secret = C.b64.from(C.randomBytes(32)).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c] as string);
    t = `${ExpoCrypto.randomUUID()}.${secret}`;
    await SecureStore.setItemAsync('mother.deviceToken', t, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  }
  cached = t;
  return t;
}

/** Queue the latest state of an incident and try to send it now. */
export async function queueIncident(inc: agent.Incident, extra: { battery: number | null; network: string }) {
  if (!backendBase()) return;
  const payload = sync.sosPayload(inc, { deviceToken: await deviceToken(), platform: Platform.OS === 'android' ? 'android' : 'ios', appVersion: '4.0.0', battery: extra.battery, network: extra.network, wantLinks: !getState().trackLinks[inc.id] });
  update((s) => ({ outbox: sync.enqueue(s.outbox, { key: `inc:${inc.id}`, kind: 'incident', payload }, Date.now()) }), { now: true });
  await flush();
}

let flushing = false;
/** Send whatever is due. Returns the number of items still waiting.
 *  A call that arrives while a send is in flight is not dropped: the running flush goes round again, so the newest
 *  state (e.g. "cancelled" right after the last location update) is always sent. Items left in backoff get a timer.
 *  (Before this, a stopped SOS could stay "active" on the server until the app was reopened — staging test, 26 Nov.) */
let again = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
export async function flush(): Promise<number> {
  const base = backendBase();
  if (!base) return getState().outbox.length;
  if (flushing) { again = true; return getState().outbox.length; }
  flushing = true;
  try {
    do {
    again = false;
    for (const item of sync.due(getState().outbox, Date.now())) {
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), 9000);
      let ok = false; let err: string | null = null;
      try {
        // signed in: her token links the incident to her account (contacts with accounts can follow it); never blocks
        const token = await Promise.race([accessToken(), new Promise<null>((r) => setTimeout(() => r(null), 3000))]).catch(() => null);
        const res = await fetch(`${base}/functions/v1/sos`, { method: 'POST', headers: { ...backendHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(item.payload), signal: ctl.signal });
        ok = res.ok;
        const body = (await res.json().catch(() => null)) as { links?: { name: string; url: string }[]; error?: string } | null;
        if (!ok) err = `HTTP ${res.status}${body?.error ? `: ${body.error}` : ''}`;
        const id = item.key.slice(4);
        if (ok && body?.links?.length) update((s) => ({ trackLinks: { ...s.trackLinks, [id]: body.links! } }), { now: true });
      } catch { err = 'network'; } finally { clearTimeout(tm); }
      log.trace('mother-sync', `sent ${item.key} ${String((item.payload as { phase?: string }).phase)} ${ok ? 'ok' : err}`);
      update((s) => ({ outbox: sync.settle(s.outbox, item.key, item, ok, Date.now(), err) }), { now: true });
    }
    } while (again || sync.due(getState().outbox, Date.now()).some((x) => x.attempts === 0));
  } finally { flushing = false; }
  scheduleRetry();
  return getState().outbox.length;
}
/** The network is back: waiting items were only waiting for it, so do not sit out the rest of their back-off. */
export async function flushNow(): Promise<number> {
  if (getState().outbox.some((x) => x.nextAt > Date.now())) update((s) => ({ outbox: s.outbox.map((x) => ({ ...x, nextAt: Math.min(x.nextAt, Date.now()) })) }));
  return flush();
}
function scheduleRetry() {
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  const next = Math.min(...getState().outbox.map((x) => x.nextAt));
  if (!Number.isFinite(next)) return;
  retryTimer = setTimeout(() => { retryTimer = null; flush().catch(() => {}); }, Math.max(1000, next - Date.now()));
}

/** New answers from trusted contacts for this incident (via its own tracking link). */
export async function pollResponses(incidentId: string): Promise<{ type: 'ACK'; by: string; response: agent.ContactResponse }[]> {
  const base = backendBase();
  const url = getState().trackLinks[incidentId]?.[0]?.url;
  const token = url?.split('#/track/')[1];
  if (!base || !token) return [];
  try {
    const res = await fetch(`${base}/functions/v1/track`, { method: 'POST', headers: backendHeaders(), body: JSON.stringify({ token }) });
    if (!res.ok) return [];
    const body = (await res.json()) as { responses?: sync.ServerResponse[] };
    const r = sync.responsesToEvents(body.responses, new Set(getState().ackSeen[incidentId] ?? []));
    if (r.events.length) update((s) => ({ ackSeen: { ...s.ackSeen, [incidentId]: [...r.seen] } }), { now: true });
    return r.events;
  } catch { return []; }
}

export const syncIndicator = (online: boolean) => sync.syncStatus(getState().outbox, Boolean(backendBase()), online, Date.now());
