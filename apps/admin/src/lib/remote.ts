// staging / production only: Supabase Auth (email + password, then TOTP to reach aal2) and the reads the
// portal needs. Every query runs as the signed-in admin, so RLS decides what comes back — an aal1 session
// gets nothing from the admin tables. Only browser-safe values are used (URL + publishable key from the
// environment); no service-role key, no password is ever in this code.
// supabase-js is imported lazily, so the demo build never loads it.
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { AuditRow } from './audit';
import type { ChangeRequest, CriticalKind } from './approvals';
import type { Role } from './rbac';
import { districtName, gate, type Factor, type Gate, type RoleRow } from './session';
import type { ContentItem, HelpPoint, Incident, IncStatus } from './db';

const env = import.meta.env;
export const SUPABASE_URL = String(env.VITE_SUPABASE_URL ?? '').trim().replace(/\/$/, '');
const SUPABASE_KEY = String(env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();
export const remoteConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

let client: SupabaseClient | null = null;
export async function sb(): Promise<SupabaseClient> {
  if (!remoteConfigured) throw new Error('Supabase is not configured (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY)');
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    // sessionStorage: an admin session ends with the tab; no tokens linger in localStorage.
    client = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage: window.sessionStorage, storageKey: 'mother.admin.auth' } });
  }
  return client;
}
const must = <T>(r: { data: T; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data; };
const one = <T>(r: { data: T | null; error: { message: string } | null }): T => { const d = must(r); if (d == null) throw new Error('empty response from Supabase'); return d; };

/* ───────── auth ───────── */
export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await (await sb()).auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(error.status === 400 ? 'Email or password is wrong, or the account is not invited.' : error.message);
}

/** Where the sign-in stands right now (re-read from Supabase, never cached). */
export async function currentGate(active?: Role): Promise<Gate> {
  const c = await sb();
  const { data: { session } } = await c.auth.getSession();
  if (!session) return gate({ session: null, factors: [], roles: null });
  const f = await c.auth.mfa.listFactors();
  const factors: Factor[] = (f.data?.all ?? []).map((x) => ({ id: x.id, factor_type: x.factor_type, status: x.status }));
  const pre = gate({ session, factors, roles: null });
  if (pre.step !== 'no_role') return pre; // not aal2 yet: do not even ask for roles
  const roles = must(await c.from('user_roles').select('user_id, role, district, specialty').eq('user_id', session.user.id)) as RoleRow[];
  const prof = await c.from('profiles').select('name').eq('id', session.user.id).maybeSingle();
  return gate({ session, factors, roles, name: (prof.data as { name?: string } | null)?.name ?? null, active });
}

/** First sign-in: a new TOTP factor (old unverified attempts are removed first). */
export async function startEnrol(): Promise<{ factorId: string; qr: string; secret: string }> {
  const c = await sb();
  const f = await c.auth.mfa.listFactors();
  for (const x of f.data?.all ?? []) if (x.factor_type === 'totp' && x.status !== 'verified') await c.auth.mfa.unenroll({ factorId: x.id });
  const r = one(await c.auth.mfa.enroll({ factorType: 'totp', friendlyName: `MOTHER:001 admin ${new Date().toISOString().slice(0, 10)}` }));
  return { factorId: r.id, qr: r.totp.qr_code, secret: r.totp.secret };
}

/** challenge + verify: on success Supabase replaces the session with an aal2 one. */
export async function verifyTotp(factorId: string, code: string): Promise<void> {
  const c = await sb();
  const ch = one(await c.auth.mfa.challenge({ factorId }));
  const { error } = await c.auth.mfa.verify({ factorId, challengeId: ch.id, code });
  if (error) throw new Error(/invalid|expired/i.test(error.message) ? 'That code is wrong or has expired. Use the current 6 digits.' : error.message);
}

export async function signOut(): Promise<void> { if (client) await client.auth.signOut(); }
export async function onAuthChange(fn: () => void): Promise<() => void> {
  const { data } = (await sb()).auth.onAuthStateChange(() => fn());
  return () => data.subscription.unsubscribe();
}

/* ───────── row mappers (database rows → the portal's types) ───────── */
type Row = Record<string, unknown>;
const s = (v: unknown, d = ''): string => (v == null ? d : String(v));
const t = (v: unknown): number => (v ? Date.parse(String(v)) : 0);
const txt = (v: unknown): string => (typeof v === 'string' ? v : v && typeof v === 'object' ? s((v as Row).en ?? Object.values(v as Row)[0]) : '');

/** Incidents with no location fix yet have no trail; they are counted, not drawn at a made-up spot. */
export function mapIncident(r: Row, locs: Row[]): Incident | null {
  const trail = locs.map((l) => ({ lat: Number(l.lat), lng: Number(l.lng), acc: Number(l.acc ?? 0), t: t(l.fix_at ?? l.at) })).sort((a, b) => a.t - b.t);
  if (!trail.length && r.last_lat != null && r.last_lng != null) trail.push({ lat: Number(r.last_lat), lng: Number(r.last_lng), acc: Number(r.last_acc ?? 0), t: t(r.last_fix_at ?? r.updated_at) });
  if (!trail.length) return null;
  const started = t(r.client_started_at ?? r.created_at);
  return {
    id: s(r.id), district: districtName(s(r.district)) ?? '—', status: s(r.status, 'new') as IncStatus, source: s(r.source, 'sos'), kind: r.kind === 'medical' ? 'medical' : 'safety',
    duress: Boolean(r.duress), startedAt: started, lastUpdate: t(r.updated_at ?? r.last_fix_at) || started, battery: Number(r.battery ?? 0), network: s(r.network, 'unknown'), trail,
    name: 'Shared by SOS', medical: (r.medical as string | null) ?? null, contactsAck: r.ack_status && r.ack_status !== 'none' ? s(r.ack_status) : null, notes: [],
    assignedTo: (r.assigned_to as string | null) ?? null, visibleUntil: 'until closed', demo: Boolean(r.demo), ...(r.outcome ? { outcome: s(r.outcome) } : {}),
  };
}
export const mapHelpPoint = (r: Row): HelpPoint => ({
  id: s(r.id), type: s(r.type), name: (r.name && typeof r.name === 'object' ? r.name : { en: s(r.name) }) as HelpPoint['name'], lat: Number(r.lat), lng: Number(r.lng),
  district: districtName(s(r.district)) ?? '—', phone: (r.phone as string | undefined) ?? undefined, staffed24x7: Boolean(r.staffed_24x7),
  verified: r.verified === 'true' ? true : r.verified === 'false' || r.verified == null ? false : s(r.verified), verified_on: (r.verified_on as string | null) ?? null,
  method: s(r.method, 'not verified'), nextCheck: s(r.next_check), source: s(r.source ?? r.provenance),
});
export function mapContent(r: Row): ContentItem {
  const b = (r.body && typeof r.body === 'object' ? r.body : { text: r.body }) as Row;
  return {
    id: s(r.id), type: s(r.type) as ContentItem['type'], title: txt(b.title) || s(r.id), status: s(r.status, 'draft') as ContentItem['status'], version: Number(r.version ?? 1), owner: s(b.owner),
    specialty: (r.specialty as ContentItem['specialty']) ?? null, reviews: [], source: s(r.source), verified_on: (r.verified_on as string | null) ?? null,
    body: txt(b.text ?? b.body ?? b.en), previous: txt(b.previous), translations: { te: Boolean((b.te as unknown) ?? (b.text as Row | undefined)?.te), hi: Boolean((b.hi as unknown) ?? (b.text as Row | undefined)?.hi) }, needsReview: r.needs_review !== false,
  };
}
export const mapApproval = (r: Row): ChangeRequest => ({
  id: s(r.id), kind: s(r.kind) as CriticalKind, target: s(r.target), before: null, after: r.after, requestedBy: s(r.requested_by),
  approvals: (r.approvers as string[] | null) ?? [], status: (s(r.status, 'pending') === 'withdrawn' ? 'rejected' : s(r.status, 'pending')) as ChangeRequest['status'],
});
export const mapAudit = (r: Row): AuditRow => ({ seq: Number(r.seq), at: s(r.at), actor: s(r.actor, 'system'), role: s(r.role, '-'), action: s(r.action), target: s(r.target), reason: (r.reason as string | null) ?? null, ip: s(r.ip, 'server'), prev: s(r.prev), hash: s(r.hash) });

export interface AiFlag { id: string; at: string; category: string; severity: 'low' | 'medium' | 'high' | 'critical'; intent: string; lang: string; status: 'open' | 'triaged' | 'resolved' | 'wont_fix'; excerpt: string | null; note: string }
export interface AiToolCall { at: string; tool: string; event: string; authorized: boolean | null; gate: string; platform: string; lang: string }
export interface AiModel { id: string; component: string; dataset: string; status: string; note: string }
const when = (v: unknown) => s(v).slice(0, 16).replace('T', ' ');
export const mapFlag = (r: Row): AiFlag => ({ id: s(r.id), at: when(r.created_at), category: s(r.category), severity: s(r.severity, 'medium') as AiFlag['severity'], intent: s(r.intent, '—'), lang: s(r.lang, '—'), status: s(r.status, 'open') as AiFlag['status'], excerpt: r.consented_excerpt ? ((r.excerpt as string | null) ?? null) : null, note: s(r.reviewer_note) });
export const mapToolCall = (r: Row): AiToolCall => ({ at: when(r.at), tool: s(r.tool), event: s(r.event), authorized: (r.authorized as boolean | null) ?? null, gate: s(r.gate_reason), platform: s(r.platform, '—'), lang: s(r.lang, '—') });
export const mapModel = (r: Row): AiModel => ({ id: s(r.id), component: s(r.component), dataset: s(r.dataset_version, '—'), status: s(r.status), note: s(r.model_card_path) });

/* ───────── reads (RLS filters every one of them) ───────── */
export async function loadIncidents(): Promise<{ incidents: Incident[]; noFix: number }> {
  const c = await sb();
  const rows = must(await c.from('incidents').select('*').order('created_at', { ascending: false }).limit(200)) as Row[];
  const ids = rows.map((r) => r.id as string);
  const locs = ids.length ? (must(await c.from('incident_locations').select('incident_id, lat, lng, acc, at, fix_at').in('incident_id', ids).order('at', { ascending: false }).limit(5000)) as Row[]) : [];
  const by = new Map<string, Row[]>();
  for (const l of locs) { const k = l.incident_id as string; if (!by.has(k)) by.set(k, []); if (by.get(k)!.length < 40) by.get(k)!.push(l); }
  const mapped = rows.map((r) => mapIncident(r, by.get(r.id as string) ?? []));
  return { incidents: mapped.filter((x): x is Incident => x !== null), noFix: mapped.filter((x) => x === null).length };
}
export const loadHelpPoints = async () => (must(await (await sb()).from('help_points').select('*').order('id')) as Row[]).map(mapHelpPoint);
export const loadContent = async () => (must(await (await sb()).from('content_items').select('*').order('id')) as Row[]).map(mapContent);
export const loadApprovals = async () => (must(await (await sb()).from('approvals').select('*').order('created_at', { ascending: false }).limit(200)) as Row[]).map(mapApproval);
export const loadAudit = async () => (must(await (await sb()).from('audit_log').select('*').order('seq', { ascending: true }).limit(1000)) as Row[]).map(mapAudit);
export async function loadAi(): Promise<{ flags: AiFlag[]; calls: AiToolCall[]; models: AiModel[] }> {
  const c = await sb();
  const [f, k, m] = await Promise.all([
    c.from('ai_flags').select('*').order('created_at', { ascending: false }).limit(200),
    c.from('ai_tool_calls').select('*').order('at', { ascending: false }).limit(200),
    c.from('ai_model_versions').select('*').order('created_at', { ascending: false }),
  ]);
  return { flags: (must(f) as Row[]).map(mapFlag), calls: (must(k) as Row[]).map(mapToolCall), models: (must(m) as Row[]).map(mapModel) };
}

/** Realtime: postgres_changes honours RLS, so only incidents she may see arrive. */
export async function subscribeIncidents(onChange: () => void): Promise<() => void> {
  const c = await sb();
  const ch: RealtimeChannel = c.channel('admin-incidents')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'incidents' }, onChange)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'incident_locations' }, onChange)
    .subscribe();
  return () => { void c.removeChannel(ch); };
}

/* ───────── writes (the server audits role / incident / approval changes itself) ───────── */
export async function writeAudit(actor: string, role: string, action: string, target: string, reason: string | null): Promise<void> {
  must(await (await sb()).from('audit_log').insert({ actor, role, action, target, reason }));
}
export async function approveRemote(id: string): Promise<number> { return must(await (await sb()).rpc('approve_change', { id: Number(id) })) as number; }
export async function verifyAuditRemote(): Promise<number | null> { return must(await (await sb()).rpc('audit_verify')) as number | null; }
export async function updateIncidentRemote(id: string, p: { status?: IncStatus; assignedTo?: string | null; outcome?: string }): Promise<void> {
  const patch: Row = {};
  if (p.status) patch.status = p.status;
  if (p.assignedTo !== undefined) patch.assigned_to = p.assignedTo;
  if (p.outcome !== undefined) patch.outcome = p.outcome;
  if (Object.keys(patch).length) must(await (await sb()).from('incidents').update(patch).eq('id', id));
}
export async function verifyHelpPointRemote(id: string, method: string, userId: string): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  must(await (await sb()).from('help_points').update({ verified: 'true', verified_on: today, verified_by: userId, method, next_check: new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10) }).eq('id', id));
}
export async function updateFlagRemote(id: string, status: AiFlag['status'], note: string, userId: string): Promise<void> {
  must(await (await sb()).from('ai_flags').update({ status, reviewer_note: note, reviewer_id: userId, ...(status === 'resolved' ? { resolved_at: new Date().toISOString() } : {}) }).eq('id', id));
}
export async function updateModelRemote(id: string, status: string, userId: string): Promise<void> {
  must(await (await sb()).from('ai_model_versions').update({ status, ...(status === 'approved' ? { approved_by: userId, approved_at: new Date().toISOString() } : {}) }).eq('id', id));
}
