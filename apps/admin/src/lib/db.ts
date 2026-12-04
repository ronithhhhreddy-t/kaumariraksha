// Data layer. VITE_ENV=demo (default): seeded, clearly labelled FAKE data in memory, with a simulated
// realtime feed. staging / production: the store starts EMPTY (demo rows are never mixed with real ones) and
// is filled from Supabase after an aal2 sign-in (lib/remote.ts): incidents (+ Realtime), help_points,
// content_items, approvals (approve_change RPC), audit_log and ai_* tables — RLS decides every row.
// Every sensitive action writes the hash-chained audit log (in memory in demo, public.audit_log otherwise).
import { useSyncExternalStore } from 'react';
import { data, crypto as C } from '@mother/core';
import { append, verifyChain, type AuditRow } from './audit';
import type { ChangeRequest } from './approvals';
import { can, type User } from './rbac';
import * as R from './remote';

export const ENV = (import.meta.env.VITE_ENV as 'demo' | 'staging' | 'production') || 'demo';
export const backendConnected = R.remoteConfigured && ENV !== 'demo';

export type IncStatus = 'new' | 'acknowledged' | 'assigned' | 'en_route' | 'resolved' | 'false_alarm' | 'cancelled';
export interface Incident { id: string; district: string; status: IncStatus; source: string; kind: 'safety' | 'medical'; duress: boolean; startedAt: number; lastUpdate: number; battery: number; network: string; trail: { lat: number; lng: number; acc: number; t: number }[]; name: string; medical: string | null; contactsAck: string | null; notes: { at: number; by: string; text: string }[]; assignedTo: string | null; visibleUntil: string; demo: boolean; outcome?: string }
export interface HelpPoint { id: string; type: string; name: { en: string; te?: string; hi?: string }; lat: number; lng: number; district: string; phone?: string; staffed24x7: boolean; verified: boolean | string; verified_on: string | null; method: string; nextCheck: string; source: string }
export interface ContentItem { id: string; type: 'helpline' | 'scheme' | 'legal' | 'danger_sign' | 'meal' | 'translation'; title: string; status: 'draft' | 'in_review' | 'approved' | 'published' | 'retired'; version: number; owner: string; specialty: 'legal' | 'clinical' | 'nutrition' | 'language' | null; reviews: { by: string; at: string; ok: boolean; note: string }[]; source: string; verified_on: string | null; body: string; previous: string; translations: { te: boolean; hi: boolean }; needsReview: boolean }
export interface Bulletin { id: string; district: string; title: string; severity: 'yellow' | 'orange' | 'red'; startsAt: string; endsAt: string; approvals: string[]; createdBy: string; status: 'draft' | 'live' | 'ended'; source: string }
export interface Mother { id: string; ashaId: string; name: string; village: string; dueDate: string | null; childAgeMonths: number | null; nextVaccine: string; nextVaccineDue: string; overdue: number; lastDanger: { at: string; result: 'none' | 'red' } | null; followUp: boolean; docsPending: string[]; consent: true }
export interface Task { id: string; motherId: string; ashaId: string; kind: 'visit' | 'call' | 'vaccine' | 'manasu'; due: string; status: 'open' | 'done'; note: string }
export interface Pack { version: string; channel: 'demo' | 'beta' | 'stable'; createdAt: string; items: number; rollout: number; signedBy: string; rollback?: boolean }

const now = Date.now();
const iso = (d: number) => new Date(d).toISOString().slice(0, 10);
const r = (() => { let s = 42; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; })();

export const USERS: User[] = [
  { id: 'u-super', name: 'Kavya (project team)', email: 'super@demo.mother001', role: 'super_admin', district: null, mfa: true },
  { id: 'u-dist', name: 'Ramana (WCD, Visakhapatnam)', email: 'district@demo.mother001', role: 'district_admin', district: 'Visakhapatnam', mfa: true },
  { id: 'u-resp', name: 'Control room — Vizag', email: 'responder@demo.mother001', role: 'responder', district: 'Visakhapatnam', mfa: true },
  { id: 'u-osc', name: 'OSC KGH case worker', email: 'osc@demo.mother001', role: 'osc_worker', district: 'Visakhapatnam', mfa: true },
  { id: 'u-ashasup', name: 'ASHA supervisor — Gajuwaka', email: 'ashasup@demo.mother001', role: 'asha_supervisor', district: 'Visakhapatnam', mfa: true },
  { id: 'u-asha', name: 'Lakshmi (ASHA)', email: 'asha@demo.mother001', role: 'asha_worker', district: 'Visakhapatnam', mfa: true },
  { id: 'u-verif', name: 'Field verifier', email: 'verifier@demo.mother001', role: 'verifier', district: 'Visakhapatnam', mfa: true },
  { id: 'u-edit', name: 'Content editor', email: 'editor@demo.mother001', role: 'content_editor', district: null, mfa: true },
  { id: 'u-legal', name: 'Adv. Reviewer (legal)', email: 'legal@demo.mother001', role: 'reviewer', district: null, specialty: 'legal', mfa: true },
  { id: 'u-clin', name: 'Dr. Reviewer (clinical)', email: 'clinical@demo.mother001', role: 'reviewer', district: null, specialty: 'clinical', mfa: true },
  { id: 'u-pub', name: 'Publisher', email: 'publisher@demo.mother001', role: 'publisher', district: null, mfa: true },
  { id: 'u-ana', name: 'Analyst', email: 'analyst@demo.mother001', role: 'analyst', district: null, mfa: true },
  { id: 'u-aud', name: 'Auditor', email: 'auditor@demo.mother001', role: 'auditor', district: null, mfa: true },
];

const VIZAG = { lat: 17.7231, lng: 83.3012 };
const mkIncident = (i: number, status: IncStatus, minsAgo: number, extra: Partial<Incident> = {}): Incident => {
  const start = now - minsAgo * 60_000;
  const base = { lat: VIZAG.lat + (r() - 0.5) * 0.08, lng: VIZAG.lng + (r() - 0.5) * 0.08 };
  return {
    id: `INC-${2400 + i}`, district: i === 4 ? 'Anakapalli' : 'Visakhapatnam', status, source: ['hold', 'voice', 'watch', 'duress-pin', 'arrival-timer', 'sound'][i % 6], kind: i === 3 ? 'medical' : 'safety', duress: i % 6 === 3,
    startedAt: start, lastUpdate: now - 20_000, battery: 0.2 + r() * 0.7, network: ['4g', '2g', 'none', 'wifi'][i % 4], name: ['Demo user A', 'Demo user B', 'Demo user C', 'Demo user D', 'Demo user E'][i % 5],
    medical: i === 3 ? 'Blood B+, pregnant 32 weeks' : null, contactsAck: i % 2 ? 'Contact 1' : null, notes: [], assignedTo: null, visibleUntil: 'until closed', demo: true,
    trail: Array.from({ length: 8 }, (_, k) => ({ lat: base.lat + k * 0.0006, lng: base.lng + k * 0.0004, acc: 10 + k * 3, t: start + k * 30_000 })), ...extra,
  };
};

interface DB {
  user: User | null; reason: Record<string, string>; incidents: Incident[]; helpPoints: HelpPoint[]; content: ContentItem[]; changes: ChangeRequest[]; packs: Pack[];
  bulletins: Bulletin[]; mothers: Mother[]; tasks: Task[]; audit: AuditRow[]; reports: { id: string; lat: number; lng: number; category: string; trust: number; status: 'pending' | 'approved' | 'hidden' }[];
  qrScans: { id: string; token: string; at: number; area: string; parentNotified: boolean }[]; tickets: { id: string; category: string; status: string; app: string; text: string }[];
  privacy: { id: string; kind: 'access' | 'erase' | 'correct' | 'withdraw'; received: string; due: string; status: 'open' | 'done' }[];
  /** staging / production only (the AI page uses its synthetic rows in demo) */
  aiFlags: R.AiFlag[]; aiToolCalls: R.AiToolCall[]; aiModels: R.AiModel[];
  /** incidents RLS showed us that have no location fix yet (not drawn on a map) */
  incidentsNoFix: number; remoteError: string | null; loading: boolean;
}

const hp = (data.HELP_POINTS as unknown as (Omit<HelpPoint, 'district' | 'method' | 'nextCheck' | 'verified_on'> & { verified_on?: string })[]).map((p) => ({
  ...p, district: p.lat > 18 ? 'Alluri Sitharama Raju' : p.lng < 83.1 ? 'Anakapalli' : 'Visakhapatnam', method: p.verified === true ? 'official list' : 'not verified', nextCheck: iso(now + 90 * 86400_000), verified_on: p.verified_on ?? null,
}));

const REMOTE_EXTRA = { aiFlags: [], aiToolCalls: [], aiModels: [], incidentsNoFix: 0, remoteError: null, loading: false };
const EMPTY: DB = { user: null, reason: {}, incidents: [], helpPoints: [], content: [], changes: [], packs: [], bulletins: [], mothers: [], tasks: [], audit: [], reports: [], qrScans: [], tickets: [], privacy: [], ...REMOTE_EXTRA };

const seed = (): DB => ({
  ...REMOTE_EXTRA, user: null, reason: {},
  incidents: [mkIncident(1, 'new', 2), mkIncident(2, 'acknowledged', 9), mkIncident(3, 'new', 1, { duress: true, source: 'duress-pin' }), mkIncident(4, 'assigned', 18, { kind: 'medical', medical: 'Blood O+, asthma' }), mkIncident(5, 'resolved', 140, { outcome: 'Reached home safely' })],
  helpPoints: hp,
  content: [
    { id: 'helpline-181', type: 'helpline', title: 'Women Helpline 181', status: 'published', version: 3, owner: 'u-edit', specialty: 'language', reviews: [], source: 'https://wcd.gov.in/', verified_on: '2026-11-24', body: '181 · Women Helpline', previous: '181 · Women Helpline', translations: { te: true, hi: true }, needsReview: false },
    { id: 'legal-pwdva-12', type: 'legal', title: 'PWDVA 2005 s.12 — Applying to the Magistrate', status: 'in_review', version: 2, owner: 'u-edit', specialty: 'legal', reviews: [], source: 'https://indiacode.nic.in/', verified_on: '2026-11-24', body: 'A woman facing domestic violence (or the Protection Officer on her behalf) can apply to the Magistrate for protection, residence, money and custody orders. Free legal aid: 15100.', previous: 'A woman facing domestic violence can apply to the Magistrate for protection, residence, money and custody orders.', translations: { te: true, hi: false }, needsReview: true },
    { id: 'danger-n-feed', type: 'danger_sign', title: 'Baby not feeding well', status: 'approved', version: 1, owner: 'u-edit', specialty: 'clinical', reviews: [{ by: 'u-clin', at: '2026-11-20', ok: true, note: 'Matches MCP card p.28' }], source: 'https://nhm.gov.in/', verified_on: '2026-11-24', body: 'Baby not feeding well → go to 24×7 PHC, call 108.', previous: '', translations: { te: true, hi: true }, needsReview: false },
    { id: 'scheme-ap-thalliki', type: 'scheme', title: 'Thalliki Vandanam (AP)', status: 'draft', version: 1, owner: 'u-edit', specialty: null, reviews: [], source: 'news only — official G.O. not found', verified_on: null, body: 'Reported ₹15,000 per school-going child, paid to mothers.', previous: '', translations: { te: true, hi: true }, needsReview: true },
    { id: 'meal-ragi', type: 'meal', title: 'Ragi sangati with dal (Poshan Thali)', status: 'in_review', version: 1, owner: 'u-edit', specialty: 'nutrition', reviews: [], source: 'Poshan 2.0 guidance', verified_on: null, body: 'Ragi sangati, toor dal, leafy greens, curd.', previous: '', translations: { te: true, hi: false }, needsReview: true },
  ],
  changes: [{ id: 'CR-17', kind: 'helpline', target: 'helpline:1098', before: '1098', after: '1098 (Childline — now via 112 ERSS)', requestedBy: 'u-edit', approvals: [], status: 'pending' }],
  packs: [{ version: '2026.11.1', channel: 'stable', createdAt: '2026-11-20', items: 182, rollout: 100, signedBy: 'demo-2026' }, { version: '2026.11.2', channel: 'beta', createdAt: '2026-11-23', items: 186, rollout: 20, signedBy: 'demo-2026' }],
  bulletins: [{ id: 'B-1', district: 'Visakhapatnam', title: 'Heavy rain advisory — avoid low-lying roads near Gajuwaka', severity: 'orange', startsAt: iso(now), endsAt: iso(now + 86400_000), approvals: ['u-dist'], createdBy: 'u-dist', status: 'live', source: 'APSDMA (official feed not connected — entered manually)' }],
  mothers: Array.from({ length: 9 }, (_, i) => ({ id: `M-${i + 1}`, ashaId: i < 6 ? 'u-asha' : 'u-asha2', name: `Demo mother ${i + 1}`, village: ['Gajuwaka', 'Pedagantyada', 'Malkapuram', 'Sriharipuram'][i % 4], dueDate: i % 3 ? iso(now + (20 + i * 9) * 86400_000) : null, childAgeMonths: i % 3 ? null : 2 + i, nextVaccine: ['Pentavalent-2', 'MR-1', 'OPV-3', 'BCG'][i % 4], nextVaccineDue: iso(now + (i - 3) * 86400_000), overdue: i === 2 ? 1 : 0, lastDanger: i === 4 ? { at: iso(now - 86400_000), result: 'red' } : { at: iso(now - 5 * 86400_000), result: 'none' }, followUp: i === 7, docsPending: i % 2 ? ['MCP card copy'] : [], consent: true })),
  tasks: [{ id: 'T-1', motherId: 'M-5', ashaId: 'u-asha', kind: 'visit', due: iso(now + 4 * 3600_000), status: 'open', note: 'Danger sign reported (bleeding) — visit within 4 h, 108 advised' }, { id: 'T-2', motherId: 'M-3', ashaId: 'u-asha', kind: 'vaccine', due: iso(now), status: 'open', note: 'OPV-3 overdue' }, { id: 'T-3', motherId: 'M-8', ashaId: 'u-asha2', kind: 'manasu', due: iso(now + 86400_000), status: 'open', note: 'Follow-up suggested — offer Tele-MANAS 14416' }],
  audit: [], reports: (data.demoReports() as { id: string; lat: number; lng: number; category: string }[]).slice(0, 60).map((x, i) => ({ id: x.id, lat: x.lat, lng: x.lng, category: x.category, trust: 0.3 + (i % 7) / 10, status: i % 5 ? 'approved' : 'pending' })),
  qrScans: [{ id: 'Q-1', token: C.token(8), at: now - 40 * 60_000, area: 'RK Beach (approx.)', parentNotified: true }],
  tickets: [{ id: 'S-1', category: 'Watch', status: 'open', app: 'iOS 3.0.0', text: 'Watch shows “iPhone not reachable” after restart' }],
  privacy: [{ id: 'P-1', kind: 'erase', received: iso(now - 2 * 86400_000), due: iso(now + 28 * 86400_000), status: 'open' }],
});
let db: DB = ENV === 'demo' ? seed() : EMPTY;

const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const getDB = () => db;
export function useDB<T>(sel: (d: DB) => T): T { return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => sel(db)); }
export function set(fn: (d: DB) => Partial<DB>) { db = { ...db, ...fn(db) }; emit(); }

/** Every sensitive action goes through here: it writes the audit row first. */
export function audit(action: string, target: string, reason: string | null = null) {
  const u = db.user;
  if (ENV !== 'demo') { // the server computes the hash chain; the row is inserted as this admin (audit_insert policy)
    if (!u) return Promise.resolve();
    return R.writeAudit(u.id, u.role, action, target, reason).then(() => (can(u.role, 'audit.view') ? refresh('audit') : undefined)).catch(fail);
  }
  set((d) => ({ audit: append(d.audit, { actor: u?.id ?? 'anonymous', role: u?.role ?? '-', action, target, reason, ip: '127.0.0.1 (demo)' }) }));
  return Promise.resolve();
}

/** Demo sign-in only (the picker). staging / production go through enterRemote() after an aal2 gate. */
export function login(u: User) {
  if (ENV !== 'demo') throw new Error('demo sign-in is disabled outside VITE_ENV=demo');
  db = { ...db, user: u }; sessionStorage.setItem('mother.demoUser', u.id); audit('login', u.email, 'MFA verified (demo code)');
}
export function logout() {
  if (ENV !== 'demo') {
    const done = () => { stopRemote(); db = { ...EMPTY }; emit(); };
    void Promise.resolve(db.user ? audit('logout', db.user.email) : undefined).finally(() => R.signOut().catch(() => undefined).finally(done));
    return;
  }
  audit('logout', db.user?.email ?? '-'); sessionStorage.removeItem('mother.demoUser'); set(() => ({ user: null }));
}

/* ───────── staging / production ───────── */
/** Staff see a plain sentence; the raw server message goes to the console in development only. */
export function staffError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (import.meta.env.DEV) console.error(e);
  if (/Email or password is wrong/.test(m)) return m;
  if (/permission denied|row-level security|not allowed|insufficient_privilege|42501/i.test(m)) return 'Your role is not allowed to do this. Ask an administrator.';
  if (/Failed to fetch|NetworkError|network|timeout/i.test(m)) return 'No connection to the server. Check the network and try again.';
  if (/two different|second approver|already approved|own change/i.test(m)) return 'This change needs a second, different approver.';
  return 'The server did not accept this. Refresh and try again; if it keeps failing, report it with the time.';
}
const fail = (e: unknown) => { set(() => ({ remoteError: staffError(e) })); };
let unsubs: (() => void)[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
function stopRemote() { unsubs.forEach((f) => f()); unsubs = []; if (timer) clearTimeout(timer); timer = null; }

type Part = 'incidents' | 'helpPoints' | 'content' | 'changes' | 'audit' | 'ai';
/** Re-read one part from Supabase (only the parts this role may read — RLS would return nothing anyway). */
export async function refresh(part: Part): Promise<void> {
  const u = db.user;
  if (!u || ENV === 'demo') return;
  const any = (...ps: Parameters<typeof can>[1][]) => ps.some((p) => can(u.role, p));
  try {
    if (part === 'incidents' && any('incidents.view')) { const r = await R.loadIncidents(); set(() => ({ incidents: r.incidents, incidentsNoFix: r.noFix })); }
    if (part === 'helpPoints') { const helpPoints = await R.loadHelpPoints(); set(() => ({ helpPoints })); }
    if (part === 'content' && (any('content.edit', 'content.review', 'packs.publish') || u.role === 'super_admin')) { const content = await R.loadContent(); set(() => ({ content })); }
    if (part === 'changes' && (any('content.edit', 'content.review', 'packs.publish', 'bulletins.edit', 'audit.view'))) { const changes = await R.loadApprovals(); set(() => ({ changes })); }
    if (part === 'audit' && any('audit.view')) { const rows = await R.loadAudit(); set(() => ({ audit: rows })); }
    if (part === 'ai' && any('ai.view')) { const r = await R.loadAi(); set(() => ({ aiFlags: r.flags, aiToolCalls: r.calls, aiModels: r.models })); }
  } catch (e) { fail(e); }
}

/** Called only with a user from session.gate() — i.e. an aal2 session with roles from user_roles. */
export async function enterRemote(u: User, firstEntry = true) {
  stopRemote();
  db = { ...EMPTY, user: u, loading: true }; emit();
  if (firstEntry) void audit('login', u.email, `password + TOTP (aal2) · ${u.role}`);
  await Promise.all((['incidents', 'helpPoints', 'content', 'changes', 'audit', 'ai'] as Part[]).map(refresh));
  set(() => ({ loading: false }));
  if (can(u.role, 'incidents.view')) {
    const debounced = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => void refresh('incidents'), 400); };
    R.subscribeIncidents(debounced).then((off) => { if (db.user?.id === u.id) unsubs.push(off); else off(); }).catch(fail);
  }
}
/** Drop the session's data (auth was lost or fell below aal2). */
export function leaveRemote() { stopRemote(); db = { ...EMPTY }; emit(); }

/** Two-person approval: demo applies lib/approvals.ts; otherwise the approve_change RPC enforces it. */
export async function approveChange(cr: ChangeRequest, apply: (cr: ChangeRequest) => ChangeRequest | { error: string }): Promise<string | null> {
  if (ENV === 'demo') {
    const r = apply(cr);
    if ('error' in r) return r.error;
    audit('change.approve', cr.id, `${r.approvals.length} approvals`);
    set((d) => ({ changes: d.changes.map((x) => (x.id === cr.id ? r : x)) }));
    return null;
  }
  try { await R.approveRemote(cr.id); await refresh('changes'); return null; } // the RPC writes the audit row
  catch (e) { return staffError(e); }
}

/** Incident workflow change. Remote: only status / assigned_to / outcome are writable (column grants). */
export async function updateIncident(id: string, p: Partial<Incident>, action: string) {
  audit(action, id, null);
  set((d) => ({ incidents: d.incidents.map((i) => (i.id === id ? { ...i, ...p } : i)) }));
  if (ENV !== 'demo' && (p.status || p.assignedTo !== undefined || p.outcome !== undefined)) {
    try { await R.updateIncidentRemote(id, { status: p.status, assignedTo: p.assignedTo, outcome: p.outcome }); } catch (e) { fail(e); }
    await refresh('incidents');
  }
}

export async function verifyHelpPoint(p: HelpPoint, method: string) {
  audit('helppoint.verify', p.id, method);
  const today = new Date().toISOString().slice(0, 10);
  set((d) => ({ helpPoints: d.helpPoints.map((x) => (x.id === p.id ? { ...x, verified: true, verified_on: today, method, nextCheck: new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10) } : x)) }));
  if (ENV !== 'demo' && db.user) { try { await R.verifyHelpPointRemote(p.id, method, db.user.id); } catch (e) { fail(e); } await refresh('helpPoints'); }
}

/** Demo: recompute the chain here. Remote: public.audit_verify() runs in Postgres over the rows RLS shows. */
export async function verifyAudit(): Promise<string> {
  if (ENV === 'demo') { const r = verifyChain(db.audit); return r.ok ? `Hash chain verified: ${db.audit.length} rows intact.` : `Chain BROKEN at row ${r.brokenAt}.`; }
  try { const broken = await R.verifyAuditRemote(); return broken == null ? 'Hash chain verified by the database: every row intact.' : `Chain BROKEN at row ${broken}.`; }
  catch (e) { return `Could not verify: ${staffError(e)}`; }
}

export async function setAiFlag(id: string, status: R.AiFlag['status'], note: string) {
  if (ENV === 'demo' || !db.user) return;
  try { await R.updateFlagRemote(id, status, note, db.user.id); } catch (e) { fail(e); }
  await refresh('ai');
}
export async function setAiModel(id: string, status: string) {
  if (ENV === 'demo' || !db.user) return;
  try { await R.updateModelRemote(id, status, db.user.id); } catch (e) { fail(e); }
  await refresh('ai');
}

// demo only: keep the demo session across a page refresh (tab-scoped, cleared on sign-out)
if (ENV === 'demo' && typeof sessionStorage !== 'undefined') { const id = sessionStorage.getItem('mother.demoUser'); const u = USERS.find((x) => x.id === id); if (u) db = { ...db, user: u }; }

/* realtime demo: a new incident appears every ~45 s; trails update */
let started = false;
export function startDemoRealtime() {
  if (started || ENV !== 'demo') return;
  started = true;
  let n = 10;
  setInterval(() => set((d) => ({ incidents: d.incidents.map((i) => (['resolved', 'false_alarm', 'cancelled'].includes(i.status) ? i : { ...i, lastUpdate: Date.now(), trail: [...i.trail, { ...i.trail.at(-1)!, lat: i.trail.at(-1)!.lat + 0.0003, t: Date.now() }].slice(-40) })) })), 5000);
  setInterval(() => set((d) => ({ incidents: [mkIncident(n++, 'new', 0), ...d.incidents].slice(0, 30) })), 45_000);
}
