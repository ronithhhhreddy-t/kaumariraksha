// Nearby alerts data: ONLY real server records — live district bulletins (published by a district admin) and
// route reports a moderator approved. Nothing synthetic, nothing in demo mode is added. Privacy: the request names a
// coarse ~30 km box (rounded to 0.1°), never her exact position; matching to her location happens on the phone.
import { nearby, type Fix } from '@mother/core';
import { backendBase, backendHeaders } from './backend';
import { getState, update } from '../state/store';
import { log } from './log';

const KIND_TITLE: Record<string, string> = { poorly_lit: 'Poorly lit', isolated: 'Isolated stretch', harassment_seen: 'Harassment reported', unsafe_road: 'Unsafe road' };
export const kindTitle = (k?: string) => KIND_TITLE[k ?? ''] ?? 'Reported concern';
const REFRESH_MS = 15 * 60_000;

/** Refresh the cache if it is older than 15 min. Offline → keeps the old records (they are marked stale later). */
export async function refreshNearby(fix: Fix, force = false): Promise<boolean> {
  const base = backendBase();
  const { fetchedAt } = getState().nearbyCache;
  if (!base || (!force && fetchedAt && Date.now() - fetchedAt < REFRESH_MS)) return false;
  const lat = Math.round(fix.lat * 10) / 10, lng = Math.round(fix.lng * 10) / 10;
  const box = `lat=gte.${(lat - 0.15).toFixed(2)}&lat=lte.${(lat + 0.15).toFixed(2)}&lng=gte.${(lng - 0.15).toFixed(2)}&lng=lte.${(lng + 0.15).toFixed(2)}`;
  try {
    const get = async <T>(path: string) => { const r = await fetch(`${base}/rest/v1/${path}`, { headers: backendHeaders(false) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return (await r.json()) as T; };
    const [bulletins, reports] = await Promise.all([
      get<{ id: number; district: string | null; title: Record<string, string>; severity: 'yellow' | 'orange' | 'red'; starts_at: string | null; ends_at: string | null }[]>('bulletins?select=id,district,title,severity,starts_at,ends_at&status=eq.live&limit=50'),
      get<{ id: number; lat: number; lng: number; kind: string; created_at: string }[]>(`safe_route_reports?select=id,lat,lng,kind,created_at&status=eq.approved&kind=in.(${nearby.UNSAFE_KINDS.join(',')})&${box}&order=created_at.desc&limit=200`),
    ]);
    const lang = getState().settings.lang;
    const t = (s: string | null) => (s ? Date.parse(s) : undefined);
    const records: nearby.AlertRecord[] = [
      ...bulletins.map((b) => ({ id: `b${b.id}`, origin: 'official_bulletin' as const, title: b.title?.[lang] || b.title?.en || '', severity: b.severity, district: b.district ?? undefined, startsAt: t(b.starts_at), endsAt: t(b.ends_at), createdAt: t(b.starts_at) ?? Date.now() })),
      ...reports.map((r) => ({ id: `r${r.id}`, origin: 'community_report' as const, title: kindTitle(r.kind), kind: r.kind, lat: r.lat, lng: r.lng, createdAt: Date.parse(r.created_at) })),
    ];
    update(() => ({ nearbyCache: { fetchedAt: Date.now(), records } }));
    return true;
  } catch (e) { log.warn('nearby', 'refresh failed (offline?)', e); return false; }
}
