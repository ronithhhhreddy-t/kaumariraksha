import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';

const PORT = 54399;
const BASE = `http://127.0.0.1:${PORT}`;
const PW = 'TestSynth#2026!';
let proc: ChildProcess | null = null;

async function waitHealth(timeoutMs = 15_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch { /* retrying */ }
    await new Promise((res) => setTimeout(res, 200));
  }
  throw new Error('Phase-2 API did not start in time');
}

async function login(email: string) {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PW }),
  });
  expect(r.status).toBe(200);
  const j = await r.json() as { token: string; user: { role: string } };
  return j;
}

describe('R4 integration: RBAC (403), validation (400), rate limit (429), and audit log', () => {
  beforeAll(async () => {
    proc = spawn('node', ['--experimental-strip-types', 'server/supabase/tests/local/dev-api.ts'], {
      env: { ...process.env, MOTHER_API_PORT: String(PORT), MOTHER_DEMO_PASSWORD: PW, MOTHER_RATE_LIMIT_MAX: '8', MOTHER_RATE_LIMIT_WINDOW_S: '60' },
      stdio: 'ignore',
    });
    await waitHealth();
  }, 20_000);

  afterAll(() => {
    proc?.kill('SIGTERM');
  });

  it('enforces woman_user / trusted_contact / admin roles with HTTP 403, validates input with 400, logs audit, and triggers 429', async () => {
    const woman = await login('ananya.demo@kaumari.local');
    const contact = await login('kavitha.demo@kaumari.local');
    const admin = await login('admin.demo@kaumari.local');

    expect(woman.user.role).toBe('woman_user');
    expect(contact.user.role).toBe('trusted_contact');
    expect(admin.user.role).toBe('admin');

    // Correct access: woman reads own pregnancy
    const wPreg = await fetch(`${BASE}/api/me/pregnancy`, { headers: { Authorization: `Bearer ${woman.token}` } });
    expect(wPreg.status).toBe(200);

    // Wrong role: trusted_contact cannot read woman's pregnancy -> 403
    const cPreg = await fetch(`${BASE}/api/me/pregnancy`, { headers: { Authorization: `Bearer ${contact.token}` } });
    expect(cPreg.status).toBe(403);

    // Wrong role: admin cannot casually read woman's pregnancy -> 403
    const aPreg = await fetch(`${BASE}/api/me/pregnancy`, { headers: { Authorization: `Bearer ${admin.token}` } });
    expect(aPreg.status).toBe(403);

    // Correct access: trusted_contact reads shared alerts -> 200
    const cAlerts = await fetch(`${BASE}/api/shared/alerts`, { headers: { Authorization: `Bearer ${contact.token}` } });
    expect(cAlerts.status).toBe(200);

    // Wrong role: woman cannot read admin audit log -> 403
    const wAudit = await fetch(`${BASE}/api/admin/audit`, { headers: { Authorization: `Bearer ${woman.token}` } });
    expect(wAudit.status).toBe(403);

    // Mass-assignment / validation check -> 400
    const badSos = await fetch(`${BASE}/api/sos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${woman.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: 999, lng: 83, role: 'admin' }),
    });
    expect(badSos.status).toBe(400);

    // Valid SOS -> 201
    const okSos = await fetch(`${BASE}/api/sos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${woman.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: 17.6868, lng: 83.2185, message: 'Demo SOS', demo: true }),
    });
    expect(okSos.status).toBe(201);

    // Admin views audit log (contains 200s and 403s, NO passwords/tokens/coords)
    const auditRes = await fetch(`${BASE}/api/admin/audit`, { headers: { Authorization: `Bearer ${admin.token}` } });
    expect(auditRes.status).toBe(200);
    const auditJson = await auditRes.json() as { audit: { action: string; result: string; role: string }[] };
    expect(auditJson.audit.some((r) => r.result === '403')).toBe(true);
    expect(auditJson.audit.some((r) => r.action === 'sos.trigger')).toBe(true);
    expect(JSON.stringify(auditJson)).not.toContain(PW);

    // Burst rate limit -> 429
    let hit429 = false;
    for (let i = 0; i < 12; i++) {
      const r = await fetch(`${BASE}/api/me/children`, { headers: { Authorization: `Bearer ${woman.token}` } });
      if (r.status === 429) { hit429 = true; break; }
    }
    expect(hit429).toBe(true);
  }, 20_000);
});
