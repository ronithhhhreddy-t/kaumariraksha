// Live account updates on the web (Supabase Realtime), only while signed in and the tab is visible.
// Same design as the phone (apps/mobile/src/platform/realtime.ts): RLS decides which database changes arrive;
// Presence on private "circle:<owner id>" channels (migration 0012) carries a timestamp only, never a location.
// Realtime only speeds things up: nothing safety-critical waits for it.
import { onAuth, currentSession, getClient } from './account.js';
import { toast } from './ui.js';

let chans = [];
const alerted = new Set(); // one alert per incident: an active SOS keeps sending location updates
const live = { status: 'off', online: new Set() };
export const liveState = () => ({ status: live.status, online: [...live.online] });

async function stop(sb) {
  for (const ch of chans) await sb.removeChannel(ch).catch(() => {});
  chans = []; live.status = 'off'; live.online.clear();
}

async function start(sb, uid) {
  await stop(sb);
  live.status = 'connecting';
  const db = sb.channel(`db:${uid}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trusted_contacts', filter: `owner_id=eq.${uid}` }, (p) => {
      if (p.new?.status === 'active' && !alerted.has(`acc:${p.new.id}`) && alerted.add(`acc:${p.new.id}`)) toast(`${p.new.name || 'A contact'} accepted your invitation`, 'ok', { iconName: 'badge-check' });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'incidents' }, (p) => {
      if (p.new?.user_id && p.new.user_id !== uid && p.new.phase === 'active' && !alerted.has(p.new.id) && alerted.add(p.new.id)) toast(`Someone who made you a trusted contact started an SOS${p.new.demo ? ' (demo)' : ''}`, 'bad', { iconName: 'siren', ms: 10_000 });
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'acknowledgements' }, (p) => {
      const what = { on_my_way: 'is on the way', contacting_services: 'is contacting emergency services', cannot_help: 'cannot help right now', need_info: 'needs more information' }[p.new?.response];
      if (what && !alerted.has(`ack:${p.new.id}`) && alerted.add(`ack:${p.new.id}`)) toast(`${p.new.by_name || 'A trusted contact'} ${what}`, 'ok', { iconName: 'badge-check', ms: 8000 });
    })
    .subscribe((st) => { live.status = st === 'SUBSCRIBED' ? 'live' : st === 'CLOSED' ? 'off' : 'retrying'; });
  chans.push(db);
  const { data } = await sb.from('trusted_contacts').select('owner_id').eq('contact_user_id', uid).eq('status', 'active');
  for (const owner of new Set([uid, ...(data || []).map((x) => x.owner_id)])) {
    const ch = sb.channel(`circle:${owner}`, { config: { private: true, presence: { key: uid } } });
    ch.on('presence', { event: 'sync' }, () => {
      live.online = new Set(chans.flatMap((c) => (c.topic.includes('circle:') ? Object.keys(c.presenceState()) : [])).filter((k) => k !== uid));
    }).subscribe(async (st) => { if (st === 'SUBSCRIBED') await ch.track({ at: Date.now() }); });
    chans.push(ch);
  }
}

/** Boot once: follows sign-in, sign-out and tab visibility. */
export function initLive() {
  const sync = async () => {
    const s = currentSession();
    const sb = s ? await getClient().catch(() => null) : null;
    if (!sb) return;
    if (s && document.visibilityState === 'visible') await start(sb, s.user.id).catch((e) => console.warn('live updates unavailable', e));
    else await stop(sb);
  };
  onAuth(() => { sync(); });
  document.addEventListener('visibilitychange', () => { sync(); });
}
