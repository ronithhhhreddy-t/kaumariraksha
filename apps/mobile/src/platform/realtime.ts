// Live updates from her account (Supabase Realtime), only while signed in and the app is in front.
//   • postgres_changes — RLS decides what arrives: her contacts accepting an invitation; an SOS or a journey from
//     someone who made her a trusted contact (only while that person shares live location with her).
//   • Presence on private "circle:<owner id>" channels (migration 0012): who in her circle has the app open.
//     Presence carries a timestamp only — never a location.
// Realtime only speeds things up. SOS sync (outbox), contact answers (track polling) and invitations all work
// without it, and a missed or late event never means "no emergency".
import { useSyncExternalStore, useEffect } from 'react';
import { AppState } from 'react-native';
import { RealtimeClient, type RealtimeChannel } from '@supabase/realtime-js';
import { backendBase, extra } from './backend';
import { accessToken, listServerContacts, listMyCircles, listFollowedActiveIncidents, useSession } from './auth';
import { log } from './log';
import { pollContactsNow } from '../sos/engine';

/** The banner words it in her language (src/ui/live-alerts.tsx); `who` and `title` come from the server row. */
export interface LiveAlert { id: string; kind: 'sos' | 'journey' | 'accepted' | 'ack' | 'notice'; who?: string; response?: string; title?: string; at: number; demo: boolean }
export interface LiveState { status: 'off' | 'connecting' | 'live' | 'retrying'; online: string[]; circles: number; alerts: LiveAlert[]; contactsTick: number }

let live: LiveState = { status: 'off', online: [], circles: 0, alerts: [], contactsTick: 0 };
const subs = new Set<() => void>();
const set = (p: Partial<LiveState>) => { live = { ...live, ...p }; subs.forEach((f) => f()); };
export const useLive = (): LiveState => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => live, () => live);
const seen = new Set<string>(); // an alert she dismissed (or that ended) never comes back on reconnect
export const dismissAlert = (id: string) => { seen.add(id); set({ alerts: live.alerts.filter((a) => a.id !== id) }); };
const alert = (a: LiveAlert) => { if (!seen.has(a.id) && !live.alerts.some((x) => x.id === a.id)) set({ alerts: [a, ...live.alerts].slice(0, 5) }); };

let client: RealtimeClient | null = null;
let me: string | null = null;
let tokenTimer: ReturnType<typeof setInterval> | null = null;
const circles = new Map<string, RealtimeChannel>();
const contactStatus = new Map<string, string>();

function recomputeOnline() {
  const ids = new Set<string>();
  for (const ch of circles.values()) for (const k of Object.keys(ch.presenceState())) if (k !== me) ids.add(k);
  set({ online: [...ids], circles: circles.size });
}

/** Her own circle plus every circle where she is an ACTIVE trusted contact (the server re-checks on join). */
async function joinCircles() {
  if (!client || !me) return;
  const owners = await listMyCircles();
  const want = new Set([me, ...owners]);
  for (const [k, ch] of circles) if (!want.has(k)) { client.removeChannel(ch); circles.delete(k); }
  for (const owner of want) {
    if (circles.has(owner)) continue;
    const ch = client.channel(`circle:${owner}`, { config: { private: true, presence: { key: me } } });
    ch.on('presence', { event: 'sync' }, recomputeOnline).subscribe(async (st) => { if (st === 'SUBSCRIBED') await ch.track({ at: Date.now() }); });
    circles.set(owner, ch);
  }
  recomputeOnline();
}

export async function startRealtime(uid: string) {
  if (client || !backendBase() || !extra.supabaseKey) return;
  const token = await accessToken();
  if (!token) return;
  me = uid;
  set({ status: 'connecting' });
  const c = (client = new RealtimeClient(`${backendBase()}/realtime/v1`, { params: { apikey: extra.supabaseKey } }));
  await c.setAuth(token);
  tokenTimer = setInterval(async () => { const t = await accessToken(); if (t && client) await client.setAuth(t); }, 10 * 60_000);
  const known = await listServerContacts();
  for (const x of known.contacts) contactStatus.set(x.id, x.status);
  c.channel(`db:${uid}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'trusted_contacts', filter: `owner_id=eq.${uid}` }, (p) => {
      const n = p.new as { id?: string; status?: string; name?: string };
      // UPDATE payloads carry no old row, so compare with the status we last saw
      if (n?.id && n.status === 'active' && contactStatus.get(n.id) !== 'active') alert({ id: `acc:${n.id}`, kind: 'accepted', who: n.name, at: Date.now(), demo: false });
      if (n?.id && n.status) contactStatus.set(n.id, n.status);
      set({ contactsTick: live.contactsTick + 1 });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'trusted_contacts', filter: `contact_user_id=eq.${uid}` }, () => { joinCircles().catch(() => {}); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'incidents' }, (p) => {
      const n = p.new as { id?: string; user_id?: string; phase?: string; demo?: boolean };
      if (n?.id && n.user_id !== uid && n.phase === 'active') alert({ id: `sos:${n.id}`, kind: 'sos', at: Date.now(), demo: Boolean(n.demo) });
      if (n?.id && n.phase && n.phase !== 'active') dismissAlert(`sos:${n.id}`);
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'acknowledgements' }, (p) => {
      // RLS: she receives answers on her own incidents (and, as a contact, answers on incidents she may view)
      const n = p.new as { id?: number | string; incident_id?: string; by_name?: string; response?: string };
      if (n?.id != null && n.response) alert({ id: `ack:${n.id}`, kind: 'ack', who: n.by_name, response: n.response, at: Date.now(), demo: false });
      pollContactsNow(); // the SOS coordinator takes the answer from the server poll, never from this event
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, (p) => {
      const n = p.new as { id?: string; title?: string };
      if (n?.id && n.title) alert({ id: `note:${n.id}`, kind: 'notice', title: n.title, at: Date.now(), demo: false });
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'trips' }, (p) => {
      const n = p.new as { id?: string; user_id?: string };
      if (n?.id && n.user_id !== uid) alert({ id: `trip:${n.id}`, kind: 'journey', at: Date.now(), demo: false });
    })
    .subscribe((st, err) => {
      set({ status: st === 'SUBSCRIBED' ? 'live' : st === 'CLOSED' ? 'off' : 'retrying' });
      if (st === 'SUBSCRIBED') catchUp().catch(() => {}); // anything that started while she was offline
      if (err) log.warn('realtime', `channel ${st}`, err.message);
    });
  await joinCircles();
}

async function catchUp() {
  for (const i of await listFollowedActiveIncidents()) alert({ id: `sos:${i.id}`, kind: 'sos', at: Date.now(), demo: Boolean(i.demo) });
  pollContactsNow();
}

export function stopRealtime() {
  if (tokenTimer) { clearInterval(tokenTimer); tokenTimer = null; }
  if (client) { client.removeAllChannels(); client.disconnect(); }
  client = null; me = null; circles.clear(); contactStatus.clear();
  set({ status: 'off', online: [], circles: 0 });
}

/** Mounted once in the root layout: connected while signed in and in front; off in the background and on sign-out. */
export function useRealtime() {
  const uid = useSession()?.user.id;
  useEffect(() => {
    if (!uid) { stopRealtime(); seen.clear(); set({ alerts: [] }); return; }
    startRealtime(uid).catch((e) => { log.warn('realtime', 'start failed', e); stopRealtime(); });
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') startRealtime(uid).catch(() => {}); else if (st === 'background') stopRealtime(); });
    return () => { sub.remove(); stopRealtime(); };
  }, [uid]);
}
