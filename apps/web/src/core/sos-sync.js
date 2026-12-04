// Offline-first server mirror for the web SOS (same rules as apps/mobile/src/platform/sync.ts).
// The coordinator never waits for this: the local SOS runs first, and this file mirrors the incident to the
// optional backend whenever there is a network.
//   device credential  "<uuid>.<secret>" made once and kept in IndexedDB (this browser only); the server
//                      stores only a hash, so only this browser can update its incidents
//   outbox             persisted in the web store ('outbox'); latest state per incident wins; backoff;
//                      an unsynced incident is never dropped (core/sync.ts)
//   contact answers    polled through the incident's own tracking link and returned as ACK events — the
//                      engine hands them to the coordinator (origin 'contact'), which decides what stops
import { sync } from '@mother/core';
import * as store from './store.js';
import { authConfigured, callFunction } from './account.js';
import { randomBytes, b64 } from './crypto.js';

export const configured = () => authConfigured();

let cached = null;
/** Device credential "<uuid>.<43-char base64url secret>", created once per browser. */
export async function deviceToken() {
  if (cached) return cached;
  let t = await store.getKey('deviceToken').catch(() => null);
  if (typeof t !== 'string' || !/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{32,}$/.test(t)) {
    const secret = b64.from(randomBytes(32)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    t = `${crypto.randomUUID()}.${secret}`;
    await store.putKey('deviceToken', t).catch(() => {});
  }
  cached = t;
  return t;
}

const outbox = () => store.get('outbox') || [];

/** Queue the latest state of an incident and try to send it now. */
export async function queueIncident(inc, { battery = null, network = 'unknown' } = {}) {
  if (!configured()) return;
  const payload = sync.sosPayload(inc, { deviceToken: await deviceToken(), platform: 'web', appVersion: '4.0.0', battery, network, wantLinks: !inc.trackLinks?.length });
  store.set('outbox', sync.enqueue(outbox(), { key: `inc:${inc.id}`, kind: 'incident', payload }, Date.now()));
  await flush();
}

export const waiting = (incId) => outbox().some((x) => x.key === `inc:${incId}`);

let flushing = false;
let again = false;
let retryTimer = null;
/** Send whatever is due. Returns the number of items still waiting. A call during a send makes the running flush go
 *  round again (the newest state, e.g. "cancelled", is never stranded); items in backoff get a retry timer. */
export async function flush() {
  if (!configured()) return outbox().length;
  if (flushing) { again = true; return outbox().length; }
  flushing = true;
  try {
    do {
      again = false;
      for (const item of sync.due(outbox(), Date.now())) {
        const r = await callFunction('sos', item.payload);
        const err = r.ok ? null : r.status ? `HTTP ${r.status}${r.data?.error ? `: ${r.data.error}` : ''}` : 'network';
        const id = item.key.slice(4);
        if (r.ok && r.data?.links?.length) store.patch('incidents', id, { trackLinks: r.data.links });
        store.set('outbox', sync.settle(outbox(), item.key, item, r.ok, Date.now(), err));
      }
    } while (again || sync.due(outbox(), Date.now()).some((x) => x.attempts === 0));
  } finally { flushing = false; }
  if (retryTimer) clearTimeout(retryTimer);
  const next = Math.min(...outbox().map((x) => x.nextAt));
  if (Number.isFinite(next)) retryTimer = setTimeout(() => { retryTimer = null; flush(); }, Math.max(1000, next - Date.now()));
  return outbox().length;
}

/** New answers from trusted contacts (via this incident's own tracking link), as coordinator ACK events. */
export async function pollResponses(inc) {
  const token = inc?.trackLinks?.[0]?.url?.split('#/track/')[1];
  if (!configured() || !token) return [];
  const r = await callFunction('track', { token });
  if (!r.ok) return [];
  const seen = store.get('ackSeen') || {};
  const out = sync.responsesToEvents(r.data?.responses, new Set(seen[inc.id] || []));
  if (out.events.length) store.set('ackSeen', { ...seen, [inc.id]: [...out.seen] });
  return out.events;
}

export const syncIndicator = () => sync.syncStatus(outbox(), configured(), navigator.onLine, Date.now());
