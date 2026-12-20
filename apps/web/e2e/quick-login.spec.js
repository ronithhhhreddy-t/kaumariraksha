// Quick Login end to end on the web, against STAGING: every app persona gets a real Supabase session whose user id
// matches the staging account; the app loads her name, language and contacts; reload restores the session;
// sign-out clears it; two personas at once stay isolated; Realtime delivers a contact's live SOS alert.
// No password is typed: the dev build signs in with its own staging test credentials (QUICK_LOGIN_IMPLEMENTATION.md).
import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID, randomBytes } from 'node:crypto';

const ROOT = new URL('../../../', import.meta.url).pathname;
const env = Object.fromEntries(readFileSync(`${ROOT}server/supabase/.env.local`, 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const IDS = JSON.parse(execSync('node --experimental-strip-types scripts/demo-users.ts ids --environment staging', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split('\n').pop());
const PERSONAS = [
  { id: 'owner', name: 'Demo Woman', lang: 'en', contacts: 2 },
  { id: 'user2', name: 'Demo User 2', lang: 'te', contacts: 1 },
  { id: 'contact1', name: 'Trusted Contact 1', lang: 'te', contacts: 0 },
  { id: 'contact2', name: 'Trusted Contact 2', lang: 'hi', contacts: 0 },
  { id: 'empty', name: 'No Contacts', lang: 'en', contacts: 0 },
  { id: 'journey', name: 'Active Journey', lang: 'en', contacts: 1 },
];

async function quickLogin(page, pid) {
  await page.goto('/#/login');
  await page.locator('[data-ql-box] summary').click();
  await page.locator('[data-ql]').selectOption(pid);
  await page.locator('[data-ql-go]').click();
  await expect(page).not.toHaveURL(/#\/login/, { timeout: 20_000 });
}
// the app's own modules (same instances the UI uses, served by vite)
const appState = (page) => page.evaluate(async () => {
  const s = await import('/src/core/settings.js'); const st = await import('/src/core/store.js'); const a = await import('/src/core/account.js');
  await a.getClient();
  const sess = a.currentSession();
  return { userId: sess?.user?.id ?? null, email: sess?.user?.email ?? null, name: s.settings().name, lang: s.settings().lang, demo: s.settings().demo, contacts: st.list('contacts').length };
});

for (const p of PERSONAS) {
  test(`Quick Login · ${p.name}: real session, profile, contacts, reload, sign-out`, async ({ page }) => {
    await quickLogin(page, p.id);
    const a = await appState(page);
    expect(a.userId).toBe(IDS[p.id]);                       // the real authenticated identity
    expect(a.email).toBe(`demo.${p.id}@mother001.test`);
    expect(a.name).toBe(p.name);                             // loaded from her server profile (RLS)
    expect(a.lang).toBe(p.lang);
    expect(a.contacts).toBe(p.contacts);
    expect(a.demo).toBe(true);                               // nothing real can be sent
    await page.screenshot({ path: `${ROOT}docs/evidence/playwright/ql-${p.id}.png` });
    await page.reload();
    expect((await appState(page)).userId).toBe(IDS[p.id]);   // session restored after reload
    await page.evaluate(async () => (await import('/src/core/account.js')).signOut()); // what the header sign-out button calls
    expect((await appState(page)).userId).toBeNull();
  });
}

test('two personas signed in at once stay isolated (RLS)', async ({ browser }) => {
  const [a, b] = [await browser.newContext(), await browser.newContext()];
  const [pa, pb] = [await a.newPage(), await b.newPage()];
  await quickLogin(pa, 'owner'); await quickLogin(pb, 'contact1');
  expect((await appState(pa)).userId).toBe(IDS.owner);
  expect((await appState(pb)).userId).toBe(IDS.contact1);
  // contact1, with her own token, tries to read the owner's profile and the owner's other contact: RLS returns nothing
  const seen = await pb.evaluate(async (owner) => {
    const sb = await (await import('/src/core/account.js')).getClient();
    const prof = await sb.from('profiles').select('id').eq('id', owner);
    const cs = await sb.from('trusted_contacts').select('id, status').eq('owner_id', owner);
    return { profiles: prof.data?.length ?? -1, contacts: (cs.data ?? []).map((x) => x.status) };
  }, IDS.owner);
  expect(seen.profiles).toBe(0);
  expect(seen.contacts).toEqual(['active']); // only the row that names her, not the pending contact
  await a.close(); await b.close();
});

test('Realtime: Trusted Contact 1 sees Demo Woman\'s demo SOS live in the web app', async ({ page }) => {
  await quickLogin(page, 'contact1');
  await page.waitForTimeout(4000); // live.js subscribes after sign-in
  // Demo Woman starts a DEMO SOS through the real sos function (demo: no SMS, no calls), then resolves it
  const { createClient } = await import('@supabase/supabase-js');
  const owner = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const { data: s, error } = await owner.auth.signInWithPassword({ email: 'demo.owner@mother001.test', password: env.DEMO_USER_PASSWORD });
  expect(error).toBeNull();
  const incidentId = `e2e-web-${Date.now()}`, device = `${randomUUID()}.${randomBytes(24).toString('hex')}`;
  const sos = (body) => fetch(`${env.SUPABASE_URL}/functions/v1/sos`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify(body) });
  const loc = { lat: 17.7231, lng: 83.3012, acc: 9, at: Date.now() };
  try {
    const r = await sos({ incidentId, deviceToken: device, kind: 'safety', source: 'hold', phase: 'active', demo: true, platform: 'web', location: loc, trail: [loc], contacts: [{ name: 'Trusted Contact 1', phone: '+915555501001' }] });
    expect(r.status).toBe(200);
    await expect(page.getByText(/started an SOS \(demo\)/)).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: `${ROOT}docs/evidence/playwright/realtime-sos-toast.png` });
  } finally { // a failed assertion must never leave a demo SOS active on staging
    expect((await sos({ incidentId, deviceToken: device, phase: 'resolved', demo: true })).status).toBe(200);
    await owner.auth.signOut();
  }
});
