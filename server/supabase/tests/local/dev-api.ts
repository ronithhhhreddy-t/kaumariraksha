// LOCAL DEVELOPMENT ONLY — a stand-in for the three public Edge Functions (sos, track, contact-ack) on
// http://127.0.0.1:54321, backed by PGlite with the REAL migrations and the synthetic seed. Lets the web app's
// live-tracking page, contact responses and phone sync be exercised end-to-end on a machine without Docker
// or a Supabase project. It reuses functions/_shared/logic.ts and the same SQL functions as production.
// There is NO Auth (GoTrue) here: sign-in attempts fail honestly. Never expose this server to a network.
//   npm run dev:api        then open  http://127.0.0.1:5173/#/track/demo-track-0001
import { createServer } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanSosBody, randomToken, sha256Hex, trackUrl, validToken, RESPONSES } from '../../functions/_shared/logic.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(readFileSync(join(here, 'supabase-shim.sql'), 'utf8'));
for (const f of readdirSync(join(root, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) await db.exec(readFileSync(join(root, 'migrations', f), 'utf8'));
await db.exec(`update private.app_environment set name = 'development'`);
await db.exec(readFileSync(join(root, 'seed', 'dev.sql'), 'utf8'));
const one = async <T>(sql: string, params: unknown[] = []) => ((await db.query<{ r: T }>(sql, params)).rows[0] as { r: T }).r;

const WEB = process.env.MOTHER_WEB_BASE ?? 'http://127.0.0.1:5175/'; // the web app wired to this API (launch config mother001-localapi)
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const send = (res: import('node:http').ServerResponse, status: number, body: unknown) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors }); res.end(JSON.stringify(body)); };

createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  let body: Record<string, unknown> = {};
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return send(res, 400, { error: 'invalid JSON' }); }
  try {
    if (req.url === '/functions/v1/track') {
      if (!validToken(body.token)) return send(res, 404, { ok: false, reason: 'invalid' });
      const p = await one<{ ok: boolean; reason?: string }>('select public.tracking_payload($1) r', [await sha256Hex(String(body.token))]);
      return send(res, p.ok ? 200 : p.reason === 'expired' ? 410 : 404, p);
    }
    if (req.url === '/functions/v1/contact-ack') {
      if (!validToken(body.token) || !RESPONSES.includes(body.response as never)) return send(res, 400, { error: 'token and a valid response are required' });
      return send(res, 200, await one('select public.contact_respond($1, $2, $3) r', [await sha256Hex(String(body.token)), body.response, typeof body.note === 'string' ? body.note : null]));
    }
    if (req.url === '/functions/v1/sos') {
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
    return send(res, 404, { error: 'not available in the local dev API (no Auth / REST here)' });
  } catch (e) {
    const m = (e as Error).message;
    return send(res, /not authorised|another device|invalid or expired/.test(m) ? 403 : 400, { error: m });
  }
}).listen(54321, '127.0.0.1', () => console.log('local dev API on http://127.0.0.1:54321 — demo tracking links: #/track/demo-track-0001-kaumariraksha … 0006'));
