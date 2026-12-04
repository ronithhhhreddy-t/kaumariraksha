// Offline-first sync for incidents. Pure functions shared by the phone, the web app and the watch bridge:
//   sosPayload(incident)  → the body for the `sos` Edge Function (stable event ids, trail, honest step states)
//   outbox                → a persisted queue: latest state per key wins, exponential backoff, never drops an
//                           unsynced incident (other kinds are capped)
//   responsesToEvents()   → contact answers from the server → coordinator ACK events (origin 'contact')
// The coordinator never waits for the server: the local SOS runs first, sync follows when there is signal.
import type { ContactResponse, Incident, StepStatus } from './agent/types.ts';

/** Delivery states the server records. "composer_opened" is NOT "sent"; "delivered" needs a provider receipt. */
export type DeliveryStatus = 'prepared' | 'queued' | 'composer_opened' | 'sent' | 'delivered' | 'failed' | 'simulated';
export type EscalationChannel = 'sms_composer' | 'server_sms' | 'push' | 'call' | 'whatsapp';

/** Small stable hash (djb2) so an event keeps its id when the timeline is trimmed or re-sent. */
export function stableId(t: number, text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return `${t.toString(36)}-${h.toString(36)}`;
}

/** Map a coordinator step to an honest delivery status, or null when it is not a message / call step. */
export function deliveryOf(st: Pick<StepStatus, 'tool' | 'state'>): { channel: EscalationChannel; status: DeliveryStatus } | null {
  const channel: EscalationChannel | null = st.tool === 'open_sms_composer' ? 'sms_composer' : st.tool === 'send_sms' ? 'sms_composer'
    : st.tool === 'call' ? 'call' : st.tool === 'open_whatsapp' ? 'whatsapp' : null;
  if (!channel) return null;
  const status: DeliveryStatus | null =
    st.state === 'simulated' ? 'simulated'
      : st.state === 'queued' ? 'queued'
        : st.state === 'failed' ? 'failed'
          : st.state === 'running' || st.state === 'pending' ? 'prepared'
            : st.state === 'manual' ? 'composer_opened'
              // 'done': an auto-sent SMS (Android) was handed to the network; a composer / dialer only means
              // she tapped send or call — neither is a delivery receipt.
              : st.state === 'done' ? (st.tool === 'send_sms' ? 'sent' : st.tool === 'open_sms_composer' ? 'sent' : 'composer_opened')
                : null;
  return status ? { channel, status } : null;
}

export interface SosPayloadOptions { deviceToken: string; platform: 'ios' | 'android' | 'web' | 'watch'; appVersion?: string; battery?: number | null; network?: string; wantLinks?: boolean }

/** Body for the `sos` Edge Function. A duress "cancel" is reported as still active — the server never sees a fake cancel as
 *  real. Once she really ends it with her normal PIN (endedAt set), the true final phase is sent: before this fix the
 *  server kept showing a stopped silent SOS as active forever (found in the Android staging test, 26 Nov 2026). */
export function sosPayload(inc: Incident, o: SosPayloadOptions) {
  const phase = inc.displayCancelled && inc.duress && !inc.endedAt ? 'active' : inc.phase;
  const last = inc.trail.at(-1) ?? null;
  const escalations = Object.values(inc.steps).flatMap((st) => {
    const d = deliveryOf(st);
    if (!d) return [];
    const step = st.id === 'sms-0' || st.id === 'call' || st.id === 'whatsapp' ? 0 : Number(st.id.replace(/\D/g, '')) || 0;
    return [{ id: st.id, step, channel: d.channel, status: d.status, target: /^(112|108|102|181|1098)$/.test(st.target ?? '') ? 'emergency' : 'contact', detail: st.note.slice(0, 280), t: st.at }];
  });
  return {
    deviceToken: o.deviceToken, incidentId: inc.id, kind: inc.kind, source: inc.source, silent: inc.silent, duress: inc.duress, phase,
    demo: inc.demo, startedAt: inc.startedAt, battery: o.battery ?? null, network: o.network, platform: o.platform, appVersion: o.appVersion,
    location: last ? { lat: last.lat, lng: last.lng, acc: last.acc ?? null, t: last.t ?? Date.now() } : null,
    trail: inc.trail.slice(-50).map((f) => ({ lat: f.lat, lng: f.lng, acc: f.acc ?? null, t: f.t, src: f.src })),
    // the server keeps a readable timeline for responders; plan lines are long and not needed there
    events: inc.timeline.filter((e) => e.kind !== 'plan').slice(-100).map((e) => ({ id: stableId(e.t, e.text), t: e.t, kind: e.kind, origin: e.origin, text: e.text.slice(0, 500) })),
    escalations,
    contacts: inc.contacts.map((c) => ({ name: c.name, order: c.order })),
    wantLinks: o.wantLinks !== false,
  };
}

/* ───────── outbox ───────── */
export interface OutboxItem { key: string; kind: 'incident' | 'report' | 'checkin' | 'other'; payload: unknown; attempts: number; nextAt: number; lastError: string | null; createdAt: number }
export type Outbox = OutboxItem[];
export const OUTBOX_MAX_OTHER = 100;
export const backoffMs = (attempts: number): number => Math.min(300_000, 5_000 * 2 ** Math.max(0, attempts - 1));

/** Add or replace (same key: the newest state wins, attempts reset so it goes out soon). */
export function enqueue(box: Outbox, item: Pick<OutboxItem, 'key' | 'kind' | 'payload'>, now: number): Outbox {
  const rest = box.filter((x) => x.key !== item.key);
  const next = [...rest, { ...item, attempts: 0, nextAt: now, lastError: null, createdAt: box.find((x) => x.key === item.key)?.createdAt ?? now }];
  // never drop an incident; cap everything else, oldest first
  const others = next.filter((x) => x.kind !== 'incident');
  if (others.length <= OUTBOX_MAX_OTHER) return next;
  const drop = new Set(others.slice(0, others.length - OUTBOX_MAX_OTHER).map((x) => x.key));
  return next.filter((x) => !drop.has(x.key));
}

/** Items to send now: incidents first, then by age. */
export const due = (box: Outbox, now: number): OutboxItem[] =>
  box.filter((x) => x.nextAt <= now).sort((a, b) => (a.kind === 'incident' ? 0 : 1) - (b.kind === 'incident' ? 0 : 1) || a.createdAt - b.createdAt);

/** After a send: success removes the item (unless a newer state was queued meanwhile); failure backs off. */
export function settle(box: Outbox, key: string, sent: OutboxItem, ok: boolean, now: number, error: string | null = null): Outbox {
  return box.flatMap((x) => {
    if (x.key !== key) return [x];
    if (x.payload !== sent.payload) return [x]; // replaced while in flight: keep the newer one
    if (ok) return [];
    // a 4xx that will never succeed (malformed / forbidden) is kept but slowed to the maximum backoff
    const attempts = x.attempts + 1;
    return [{ ...x, attempts, nextAt: now + backoffMs(attempts), lastError: error }];
  });
}

/* ───────── server answers → coordinator events ───────── */
export interface ServerResponse { by: string; response: ContactResponse; at: string }
/** New contact answers since the last sync, as ACK events for the coordinator (origin 'contact'). */
export function responsesToEvents(responses: ServerResponse[] | null | undefined, seen: ReadonlySet<string>): { events: { type: 'ACK'; by: string; response: ContactResponse }[]; seen: Set<string> } {
  const next = new Set(seen);
  const events: { type: 'ACK'; by: string; response: ContactResponse }[] = [];
  for (const r of responses ?? []) {
    const id = `${r.at}|${r.by}|${r.response}`;
    if (next.has(id)) continue;
    next.add(id);
    events.push({ type: 'ACK', by: r.by, response: r.response });
  }
  return { events, seen: next };
}

/** Human status for the sync indicator. Never green when something is still waiting. */
export function syncStatus(box: Outbox, configured: boolean, online: boolean, now: number): { level: 'off' | 'ok' | 'pending' | 'retrying' | 'offline'; text: string } {
  if (!configured) return { level: 'off', text: 'No server configured — everything stays on this device' };
  const waiting = box.length;
  if (!waiting) return { level: 'ok', text: 'Synced' };
  if (!online) return { level: 'offline', text: `${waiting} waiting — will send when the network is back` };
  const failing = box.some((x) => x.attempts > 0);
  const soonest = Math.max(0, Math.min(...box.map((x) => x.nextAt)) - now);
  return failing ? { level: 'retrying', text: `${waiting} waiting — retrying in ${Math.ceil(soonest / 1000)} s` } : { level: 'pending', text: `${waiting} sending…` };
}
