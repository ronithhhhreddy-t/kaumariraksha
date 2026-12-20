// Real places to go for help near her: hospitals, police stations and pharmacies from the maps provider, looked up for
// the phone's own position and kept (encrypted) on the phone, so the last ones still show without internet. The
// built-in list adds only entries somebody confirmed. Nothing is made up: when there is nothing, the list is empty and
// the screen says why. Opening hours are shown only when the provider gives them.
import { useEffect, useState } from 'react';
import { data, haversine } from '@mother/core';
import { getState, update } from '../state/store';
import { TEST_BUILD } from '../platform/test-build';
import { nearby, search } from './service';

export type HelpKind = 'hospital' | 'police' | 'pharmacy' | 'other';
export interface HelpPlace { id: string; kind: HelpKind; name: string; address: string; lat: number; lng: number; phone: string | null; hours: string | null; source: string; verified: boolean }
export interface HelpCache { lat: number; lng: number; at: number; places: HelpPlace[]; attribution: string }
export interface NearHelp {
  places: (HelpPlace & { dist: number })[];
  /** live: just fetched · saved: kept from an earlier look-up · pack: only the confirmed built-in list · none */
  from: 'live' | 'saved' | 'pack' | 'none';
  at: number | null;
  attribution: string | null;
  problem: string | null;
}
type At = { lat: number; lng: number };
const FAR = 40_000;          // a saved list from another town is not "near"
const FRESH_MS = 6 * 3600_000;
const MOVED = 2_000;
const INCOMPLETE_MS = 10 * 60_000; // a saved list without any hospital or police station is looked up again soon
// The server's "places of a kind" look-up stops at 10 km. Further out a text search is used, and only names that say what they are count.
const WIDER: Record<'hospital' | 'police', { query: string; is: RegExp; not: RegExp }> = {
  hospital: { query: 'hospital', is: /hospital|health cent|\b(phc|chc)\b|medical college|nursing home/i, not: /homeo|ayurved|physio|eye|dental|skin|veterinar|animal|pet\b/i },
  police: { query: 'police station', is: /police/i, not: /quarters|academy|training|canteen/i } };

interface PackPoint { id: string; type: string; name: { en: string }; lat: number; lng: number; verified?: boolean | string; phone?: string; staffed24x7?: boolean }
/** Built-in points that were confirmed on an official page (the test build shows all of them). */
export const confirmedPoints = (): PackPoint[] => (data.HELP_POINTS as unknown as PackPoint[]).filter((p) => TEST_BUILD || p.verified === true);
const KIND: Record<string, HelpKind> = { phc: 'hospital', police: 'police' };
const pack = (): HelpPlace[] => confirmedPoints().map((p) => ({ id: p.id, kind: KIND[p.type] ?? 'other', name: p.name.en, address: '', lat: p.lat, lng: p.lng, phone: p.phone ?? null, hours: p.staffed24x7 ? '24×7' : null, source: 'pack', verified: p.verified === true }));

/** Nearest first, the same place from two sources once, only what is really in reach. */
export function sortHelp(at: At, list: HelpPlace[]): (HelpPlace & { dist: number })[] {
  const out: (HelpPlace & { dist: number })[] = [];
  for (const p of list.map((x) => ({ ...x, dist: haversine(at, x) })).filter((x) => x.dist <= FAR).sort((a, b) => a.dist - b.dist)) {
    if (!out.some((o) => o.id === p.id || (o.name.toLowerCase() === p.name.toLowerCase() && haversine(o, p) < 150))) out.push(p);
  }
  return out;
}

/** What the phone already has; instant, works offline. */
export function savedHelp(at: At): NearHelp {
  const c = getState().helpCache;
  const near = c && haversine(at, c) <= FAR ? c : null;
  const places = sortHelp(at, [...(near?.places ?? []), ...pack()]);
  return { places, from: near?.places.length ? 'saved' : places.length ? 'pack' : 'none', at: near?.at ?? null, attribution: near?.attribution ?? null, problem: null };
}

let running: Promise<NearHelp> | null = null;
/** Real places around `at`: fresh from the provider when the saved list is old or she moved, else the saved list. */
export function nearbyHelp(at: At, opts: { force?: boolean } = {}): Promise<NearHelp> {
  const c = getState().helpCache;
  const complete = c && (['hospital', 'police'] as const).every((k) => c.places.some((p) => p.kind === k));
  if (!opts.force && c?.places.length && Date.now() - c.at < (complete ? FRESH_MS : INCOMPLETE_MS) && haversine(at, c) < MOVED) return Promise.resolve(savedHelp(at));
  running ??= fetchHelp(at).finally(() => { running = null; });
  return running;
}
async function fetchHelp(at: At): Promise<NearHelp> {
  const found: HelpPlace[] = [];
  let attribution = '';
  let problem: string | null = null;
  for (const kind of ['hospital', 'police', 'pharmacy'] as const) {
    let n = 0;
    const keep = (r: Extract<Awaited<ReturnType<typeof nearby>>, { ok: true }>, ok = (_name: string) => true) => {
      attribution = r.attribution ?? r.provider;
      for (const p of r.places) if (p.lat != null && p.lng != null && ok(p.name)) { n++; found.push({ id: p.id || `${p.name}@${p.lat},${p.lng}`, kind, name: p.name, address: p.address, lat: p.lat, lng: p.lng, phone: p.phone ?? null, hours: p.openingHours ?? null, source: r.provider, verified: false }); }
    };
    for (const radiusM of [5_000, 10_000]) {
      n = 0;
      const r = await nearby({ at, category: kind, radiusM });
      if (!r.ok) { problem = r.reason; break; }
      keep(r);
      if (n >= 3) break;
    }
    if (n < 3 && kind !== 'pharmacy') { // a village: the hospital or police station may be in the next town
      const w = WIDER[kind];
      const r = await search({ at, query: w.query, limit: 15 });
      if (r.ok) keep(r, (name) => w.is.test(name) && !w.not.test(name)); else problem ??= r.reason;
    }
  }
  if (!found.length) return { ...savedHelp(at), problem: problem ?? 'nothing_found' };
  // one look-up failed (e.g. the signal dropped half-way): keep what was already saved for this area
  const old = getState().helpCache;
  const keep = problem && old && haversine(at, old) <= FAR ? old.places : [];
  const places = sortHelp(at, [...found, ...keep]).slice(0, 60).map(({ dist: _d, ...p }) => p);
  update(() => ({ helpCache: { lat: at.lat, lng: at.lng, at: Date.now(), places, attribution } }));
  return { ...savedHelp(at), from: 'live', problem };
}

/** For screens: the saved list at once, then the fresh one. */
export function useNearHelp(at: At | null): NearHelp & { loading: boolean; refresh: () => void } {
  const [r, setR] = useState<NearHelp>({ places: [], from: 'none', at: null, attribution: null, problem: null });
  const [loading, setLoading] = useState(false);
  const key = at ? `${at.lat.toFixed(2)},${at.lng.toFixed(2)}` : '';
  const load = (force: boolean) => {
    if (!at) return;
    setR(savedHelp(at)); setLoading(true);
    nearbyHelp(at, { force }).then(setR).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(() => { load(false); }, [key]);
  return { ...r, loading, refresh: () => load(true) };
}
/** For the area score: police stations and hospitals count as staffed help. */
export const asHelpPoints = (list: HelpPlace[]) => list.filter((p) => p.kind !== 'pharmacy').map((p) => ({ id: p.id, type: p.kind, name: { en: p.name, te: p.name, hi: p.name }, lat: p.lat, lng: p.lng, staffed24x7: true }));
