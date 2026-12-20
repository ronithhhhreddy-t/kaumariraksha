// LOCAL DEVELOPMENT & PHASE-2 VERIFICATION API — PGlite-backed server with REAL migrations 0001–0018.
// Exposes:
//   1. Existing Edge Function stand-ins: POST /functions/v1/sos, /functions/v1/track, /functions/v1/contact-ack
//   2. Phase-2 R4 RBAC, Validation, Rate Limiting & Audit API:
//        POST /api/auth/login            (scrypt password verification, HMAC-SHA256 bearer token)
//        GET/PUT /api/me/pregnancy       (woman_user only; 403 for trusted_contact/admin)
//        GET/POST /api/me/children       (woman_user only; 403 for trusted_contact/admin)
//        GET/PUT /api/me/contacts        (woman_user only; 403 for trusted_contact/admin)
//        POST /api/sos                   (woman_user only; validates coords/message, writes safe audit row)
//        GET /api/shared/alerts          (trusted_contact only; shared safety alerts only, NO medical data)
//        GET /api/admin/audit            (admin only; reads safe rows from public.audit_log)
//        GET /health                     (readiness check)
//
// Synthetic demo accounts ONLY — no real personal data, no paid accounts, never expose to public internet.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanSosBody, randomToken, sha256Hex, trackUrl, validToken, RESPONSES } from '../../functions/_shared/logic.ts';
import { isValidIsoDate, rejectUnknownKeys, validateContactInput, validateCoordinates, validateMessageLength, type Phase2Role } from '../../../../packages/core/src/security.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const PORT = Number(process.env.MOTHER_API_PORT ?? 54321);
const HOST = process.env.MOTHER_API_HOST ?? '127.0.0.1';
const WEB = process.env.MOTHER_WEB_BASE ?? 'http://127.0.0.1:5175/';
const ALLOWED_ORIGIN = process.env.MOTHER_ALLOWED_ORIGIN ?? '*';
const TOKEN_SECRET = process.env.MOTHER_SESSION_SECRET ?? randomBytes(32).toString('hex');

const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(readFileSync(join(here, 'supabase-shim.sql'), 'utf8'));
for (const f of readdirSync(join(root, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  await db.exec(readFileSync(join(root, 'migrations', f), 'utf8'));
}
await db.exec(`update private.app_environment set name = 'development'`);
await db.exec(readFileSync(join(root, 'seed', 'dev.sql'), 'utf8'));

// ── Synthetic demo auth store (scrypt hashed; password from env or ephemeral local default) ──
const DEMO_PW = process.env.MOTHER_DEMO_PASSWORD ?? 'DemoLocal#2026!';
function hashPassword(pw: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(pw, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(pw: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = scryptSync(pw, salt, 32);
  const storedBuf = Buffer.from(keyHex, 'hex');
  return derived.length === storedBuf.length && timingSafeEqual(derived, storedBuf);
}

interface AuthAccount { id: string; email: string; name: string; role: Phase2Role; passwordHash: string }
const ACCOUNTS: AuthAccount[] = [
  { id: '11111111-1111-4111-8111-111111111101', email: 'ananya.demo@kaumari.local', name: 'Ananya (Demo Woman)', role: 'woman_user', passwordHash: hashPassword(DEMO_PW) },
  { id: '11111111-1111-4111-8111-111111111102', email: 'kavitha.demo@kaumari.local', name: 'Kavitha (Demo Contact)', role: 'trusted_contact', passwordHash: hashPassword(DEMO_PW) },
  { id: '11111111-1111-4111-8111-111111111103', email: 'admin.demo@kaumari.local', name: 'System Auditor (Demo Admin)', role: 'admin', passwordHash: hashPassword(DEMO_PW) },
];

// Synthetic in-memory personal data strictly isolated behind role checks
let womanPregnancy: { lmpDate: string; dueDate: string; highRisk: boolean; updatedAt: string } = {
  lmpDate: '2026-07-01', dueDate: '2027-04-07', highRisk: false, updatedAt: new Date().toISOString(),
};
const womanChildren: { id: string; name: string; dob: string }[] = [
  { id: 'c-demo-1', name: 'Baby Aarav (Demo)', dob: '2026-10-15' },
];
let womanContacts: { name: string; phone: string }[] = [
  { name: 'Kavitha (Demo)', phone: '+915555501001' },
  { name: 'Lakshmi (Demo)', phone: '+915555501002' },
  { name: 'Ravi (Demo)', phone: '+915555501003' },
];
const sharedAlerts: { id: string; at: string; kind: string; status: string; areaNote: string; demo: boolean }[] = [
  { id: 'inc-demo-001', at: new Date().toISOString(), kind: 'safety', status: 'demo_ready', areaNote: 'Shared safety alert (Demo Mode — no private health data)', demo: true },
];

function signToken(acc: AuthAccount): string {
  const payload = Buffer.from(JSON.stringify({ sub: acc.id, role: acc.role, name: acc.name, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
  const sig = createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function verifyToken(req: IncomingMessage): { id: string; sub: string; role: Phase2Role; name: string } | null {
  const raw = req.headers.authorization ?? '';
  if (!raw.startsWith('Bearer ')) return null;
  const tok = raw.slice(7).trim();
  const [payload, sig] = tok.split('.');
  if (!payload || !sig) return null;
  const expected = createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    if (!['woman_user', 'trusted_contact', 'admin'].includes(data.role)) return null;
    // `id` is what the audit calls read; without it every audit row lost its actor.
    return { id: data.sub, sub: data.sub, role: data.role, name: data.name };
  } catch {
    return null;
  }
}

const one = async <T>(sql: string, params: unknown[] = []) => ((await db.query<{ r: T }>(sql, params)).rows[0] as { r: T }).r;

async function audit(actor: string | null, role: string, action: string, target: string, result: string, requestId: string) {
  await db.query('select private.write_audit($1, $2, $3, $4, $5, $6)', [actor, role, action, target, result, requestId]);
}

const RATE_MAX = Number(process.env.MOTHER_RATE_LIMIT_MAX ?? 20);
const RATE_WINDOW_S = Number(process.env.MOTHER_RATE_LIMIT_WINDOW_S ?? 60);
async function checkRate(key: string, max = RATE_MAX, windowS = RATE_WINDOW_S): Promise<boolean> {
  return Boolean(await one<boolean>('select public.rate_limit_hit($1, $2, $3) r', [key, max, windowS]));
}

const cors = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-request-id',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
};

const send = (res: ServerResponse, status: number, body: unknown, extraHeaders: Record<string, string> = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...cors, ...extraHeaders });
  res.end(JSON.stringify(body));
};

async function readJson(req: IncomingMessage): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const c of req) {
    bytes += (c as Buffer).length;
    if (bytes > 64 * 1024) return { ok: false, status: 413, error: 'payload too large' };
    chunks.push(c as Buffer);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return { ok: true, data: {} };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, status: 400, error: 'JSON body must be an object' };
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: 'invalid JSON' };
  }
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  const reqId = (req.headers['x-request-id'] as string) || randomUUID();
  const url = (req.url || '/').split('?')[0];
  const ip = req.socket.remoteAddress || 'unknown';

  try {
    // ── Health ──
    if (req.method === 'GET' && url === '/health') {
      return send(res, 200, { ok: true, service: 'kaumari-raksha-phase2-api', mode: 'local-synthetic', requestId: reqId });
    }

    // ── Rate limit on /api/* endpoints ──
    if (url.startsWith('/api/')) {
      const ok = await checkRate(`api:${ip}:${url}`);
      if (!ok) {
        await audit(null, 'anonymous', 'rate_limit.exceeded', url, '429', reqId);
        return send(res, 429, { error: 'Too many requests. Please retry shortly.', requestId: reqId }, { 'Retry-After': String(RATE_WINDOW_S) });
      }
    }

    // ── Auth login (scrypt verification) ──
    if (req.method === 'POST' && url === '/api/auth/login') {
      const parsed = await readJson(req);
      if (!parsed.ok) return send(res, parsed.status, { error: parsed.error, requestId: reqId });
      const unknown = rejectUnknownKeys(parsed.data, ['email', 'password']);
      if (unknown.length) return send(res, 400, { error: `unexpected fields: ${unknown.join(', ')}`, requestId: reqId });
      const email = typeof parsed.data.email === 'string' ? parsed.data.email.trim().toLowerCase() : '';
      const password = typeof parsed.data.password === 'string' ? parsed.data.password : '';
      const acc = ACCOUNTS.find((a) => a.email === email);
      if (!acc || !verifyPassword(password, acc.passwordHash)) {
        await audit(null, 'anonymous', 'auth.login', email || 'unknown', '401', reqId);
        return send(res, 401, { error: 'Invalid credentials', requestId: reqId });
      }
      const token = signToken(acc);
      await audit(acc.id, acc.role, 'auth.login', `user:${acc.id}`, 'ok', reqId);
      return send(res, 200, { token, user: { id: acc.id, name: acc.name, email: acc.email, role: acc.role }, requestId: reqId });
    }

    // ── Protected /api/* routes ──
    if (url.startsWith('/api/')) {
      const user = verifyToken(req);
      if (!user) return send(res, 401, { error: 'Authentication required', requestId: reqId });

      const requireRole = async (allowed: Phase2Role[], action: string): Promise<boolean> => {
        if (allowed.includes(user.role)) return true;
        await audit(user.id, user.role, action, url, '403', reqId);
        send(res, 403, { error: `Forbidden: role '${user.role}' cannot access this resource`, requestId: reqId });
        return false;
      };

      // Woman-only personal care & contacts
      if (url === '/api/me/pregnancy') {
        if (!(await requireRole(['woman_user'], 'care.pregnancy'))) return;
        if (req.method === 'GET') {
          await audit(user.id, user.role, 'care.pregnancy.read', `pregnancy:${user.id}`, 'ok', reqId);
          return send(res, 200, { pregnancy: womanPregnancy, requestId: reqId });
        }
        if (req.method === 'PUT') {
          const parsed = await readJson(req);
          if (!parsed.ok) return send(res, parsed.status, { error: parsed.error, requestId: reqId });
          const unknown = rejectUnknownKeys(parsed.data, ['lmpDate', 'dueDate', 'highRisk']);
          if (unknown.length) return send(res, 400, { error: `unexpected fields: ${unknown.join(', ')}`, requestId: reqId });
          if (!isValidIsoDate(parsed.data.lmpDate) || !isValidIsoDate(parsed.data.dueDate)) {
            return send(res, 400, { error: 'lmpDate and dueDate must be valid YYYY-MM-DD dates', requestId: reqId });
          }
          womanPregnancy = { lmpDate: parsed.data.lmpDate, dueDate: parsed.data.dueDate, highRisk: Boolean(parsed.data.highRisk), updatedAt: new Date().toISOString() };
          await audit(user.id, user.role, 'care.pregnancy.update', `pregnancy:${user.id}`, 'ok', reqId);
          return send(res, 200, { pregnancy: womanPregnancy, requestId: reqId });
        }
      }

      if (url === '/api/me/children') {
        if (!(await requireRole(['woman_user'], 'care.children'))) return;
        if (req.method === 'GET') {
          return send(res, 200, { children: womanChildren, requestId: reqId });
        }
        if (req.method === 'POST') {
          const parsed = await readJson(req);
          if (!parsed.ok) return send(res, parsed.status, { error: parsed.error, requestId: reqId });
          const unknown = rejectUnknownKeys(parsed.data, ['name', 'dob']);
          if (unknown.length) return send(res, 400, { error: `unexpected fields: ${unknown.join(', ')}`, requestId: reqId });
          const name = typeof parsed.data.name === 'string' ? parsed.data.name.trim() : '';
          if (!name || name.length > 60 || !isValidIsoDate(parsed.data.dob)) {
            return send(res, 400, { error: 'valid name (1..60 chars) and dob (YYYY-MM-DD) required', requestId: reqId });
          }
          const child = { id: `c-${randomUUID().slice(0, 8)}`, name, dob: parsed.data.dob };
          womanChildren.push(child);
          await audit(user.id, user.role, 'care.child.create', `child:${child.id}`, 'ok', reqId);
          return send(res, 201, { child, requestId: reqId });
        }
      }

      if (url === '/api/me/contacts') {
        if (!(await requireRole(['woman_user'], 'contacts.manage'))) return;
        if (req.method === 'GET') return send(res, 200, { contacts: womanContacts, requestId: reqId });
        if (req.method === 'PUT') {
          const parsed = await readJson(req);
          if (!parsed.ok) return send(res, parsed.status, { error: parsed.error, requestId: reqId });
          if (!Array.isArray(parsed.data.contacts) || parsed.data.contacts.length > 3) {
            return send(res, 400, { error: 'contacts must be an array of up to 3 items', requestId: reqId });
          }
          const next: { name: string; phone: string }[] = [];
          for (const raw of parsed.data.contacts) {
            const v = validateContactInput(raw);
            if (!v.ok) return send(res, 400, { error: v.error, requestId: reqId });
            next.push({ name: v.name, phone: v.phone });
          }
          womanContacts = next;
          await audit(user.id, user.role, 'contacts.update', `contacts:${user.id}`, 'ok', reqId);
          return send(res, 200, { contacts: womanContacts, requestId: reqId });
        }
      }

      if (url === '/api/sos' && req.method === 'POST') {
        if (!(await requireRole(['woman_user'], 'sos.trigger'))) return;
        const parsed = await readJson(req);
        if (!parsed.ok) return send(res, parsed.status, { error: parsed.error, requestId: reqId });
        const unknown = rejectUnknownKeys(parsed.data, ['lat', 'lng', 'message', 'demo']);
        if (unknown.length) return send(res, 400, { error: `unexpected fields: ${unknown.join(', ')}`, requestId: reqId });
        if (parsed.data.lat !== undefined || parsed.data.lng !== undefined) {
          const coords = validateCoordinates(parsed.data.lat, parsed.data.lng);
          if (!coords.ok) return send(res, 400, { error: coords.error, requestId: reqId });
        }
        const msg = validateMessageLength(parsed.data.message ?? '', 300);
        if (!msg.ok) return send(res, 400, { error: msg.error, requestId: reqId });
        const id = `sos-${randomUUID().slice(0, 8)}`;
        sharedAlerts.unshift({ id, at: new Date().toISOString(), kind: 'sos', status: 'demo_queued', areaNote: 'Emergency alert (coordinates withheld from audit log)', demo: parsed.data.demo !== false });
        await audit(user.id, user.role, 'sos.trigger', `incident:${id}`, 'ok', reqId);
        return send(res, 201, { ok: true, id, demo: parsed.data.demo !== false, requestId: reqId });
      }

      // Trusted contact: ONLY explicitly shared safety alerts (never medical/pregnancy records!)
      if (url === '/api/shared/alerts' && req.method === 'GET') {
        if (!(await requireRole(['trusted_contact'], 'shared.alerts.read'))) return;
        await audit(user.id, user.role, 'shared.alerts.read', 'shared_alerts', 'ok', reqId);
        return send(res, 200, { alerts: sharedAlerts.slice(0, 10), requestId: reqId });
      }

      // Admin: audit trail viewer (no secrets, passwords, full medical records, or coords!)
      if (url === '/api/admin/audit' && req.method === 'GET') {
        if (!(await requireRole(['admin'], 'admin.audit.read'))) return;
        const rows = (await db.query('select seq, actor, role, action, target, result, request_id, at from public.audit_log order by seq desc limit 50')).rows;
        return send(res, 200, { audit: rows, requestId: reqId });
      }

      return send(res, 404, { error: 'endpoint not found', requestId: reqId });
    }

    // ── Existing Supabase Edge Function local stand-ins (preserved) ──
    const parsed = await readJson(req);
    if (!parsed.ok) return send(res, parsed.status, { error: parsed.error });
    const body = parsed.data;
    if (url === '/functions/v1/track') {
      if (!validToken(body.token)) return send(res, 404, { ok: false, reason: 'invalid' });
      const p = await one<{ ok: boolean; reason?: string }>('select public.tracking_payload($1) r', [await sha256Hex(String(body.token))]);
      return send(res, p.ok ? 200 : p.reason === 'expired' ? 410 : 404, p);
    }
    if (url === '/functions/v1/contact-ack') {
      if (!validToken(body.token) || !RESPONSES.includes(body.response as never)) return send(res, 400, { error: 'token and a valid response are required' });
      return send(res, 200, await one('select public.contact_respond($1, $2, $3) r', [await sha256Hex(String(body.token)), body.response, typeof body.note === 'string' ? body.note : null]));
    }
    if (url === '/functions/v1/sos') {
      const b = cleanSosBody(body);
      if (typeof b === 'string') return send(res, 400, { error: b });
      const r = await one<{ incidentId: string; created: boolean; demo: boolean; ackStatus: string }>('select public.sos_ingest($1::jsonb) r', [JSON.stringify({ ...b, userId: null })]);
      const links: { name: string; url: string }[] = [];
      if (r.created && b.wantLinks) for (const c of (b.contacts?.length ? b.contacts : [{ name: 'Trusted contact' }])) {
        const token = randomToken();
        await db.query('select public.tracking_link_create($1, $2, null, $3, 720)', [r.incidentId, await sha256Hex(token), c.name]);
        links.push({ name: c.name, url: trackUrl(WEB, token) });
      }
      return send(res, 200, { ok: true, id: r.incidentId, created: r.created, demo: r.demo, ackStatus: r.ackStatus, links, track: links[0]?.url ?? null, sms: (b.contacts ?? []).map((c) => ({ name: c.name, status: 'simulated', detail: 'local dev API: no SMS' })) });
    }
    return send(res, 404, { error: 'not found' });
  } catch (e) {
    const m = (e as Error).message || '';
    // Never leak internal stack traces or secrets
    if (/not authorised|another device|invalid or expired/.test(m)) return send(res, 403, { error: 'forbidden', requestId: reqId });
    return send(res, 500, { error: 'internal server error', requestId: reqId });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Kaumari Raksha Phase-2 API listening on http://${HOST}:${PORT}`);
  console.log('Synthetic demo accounts (no real data): ananya.demo@kaumari.local (woman_user), kavitha.demo@kaumari.local (trusted_contact), admin.demo@kaumari.local (admin)');
});
