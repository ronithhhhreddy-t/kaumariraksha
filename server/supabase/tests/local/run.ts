// Runs every migration and every pgTAP test file against a throw-away Postgres (PGlite, in-process, no
// Docker), then checks the seed script and its production guard. Same SQL files that `supabase db push` and
// `supabase test db` use on a real project — only the Supabase shim and the pgTAP subset are local.
//   npm run test:db            (from the repo root)
// Exit code 1 on any failed assertion, migration error or plan mismatch.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const read = (p: string) => readFileSync(p, 'utf8');
const sqlFiles = (dir: string) => readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

async function freshDb(): Promise<PGlite> {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(read(join(here, 'supabase-shim.sql')));
  for (const f of sqlFiles(join(root, 'migrations'))) {
    try { await db.exec(read(join(root, 'migrations', f))); }
    catch (e) { throw new Error(`migration ${f} failed: ${(e as Error).message}`); }
  }
  await db.exec(read(join(here, 'tap-shim.sql')));
  return db;
}

type Row = Record<string, unknown>;
const tapLines = (results: { rows: Row[] }[]) =>
  results.flatMap((r) => r.rows.flatMap((row) => Object.values(row).filter((v): v is string => typeof v === 'string' && /^(ok|not ok|1\.\.|#)/.test(v))));

let failed = 0;
let passed = 0;
const t0 = Date.now();

// 1. migrations apply cleanly, twice is not required (they are applied once per fresh db)
const migrations = sqlFiles(join(root, 'migrations'));
console.log(`# ${migrations.length} migrations: ${migrations.join(', ')}`);

// 2. each test file in its own fresh database
// an argument runs only the matching files: node … run.ts rls_09
for (const f of sqlFiles(join(root, 'tests')).filter((x) => !process.argv[2] || x.includes(process.argv[2]))) {
  const db = await freshDb();
  let lines: string[] = [];
  try { lines = tapLines(await db.exec(read(join(root, 'tests', f))) as never); }
  catch (e) { lines = [`not ok - ${f} crashed: ${(e as Error).message}`]; }
  console.log(`\n# ${f}`);
  for (const l of lines) {
    console.log(l);
    if (l.startsWith('not ok') || l.startsWith('# Looks like')) failed++;
    else if (l.startsWith('ok')) passed++;
  }
  await db.close();
}

// 3. seed: refused in production, applied in development, idempotent
{
  const db = await freshDb();
  const seed = read(join(root, 'seed', 'dev.sql'));
  const check = (ok: boolean, msg: string) => { console.log(`${ok ? 'ok' : 'not ok'} - ${msg}`); ok ? passed++ : failed++; };
  console.log('\n# seed/dev.sql');
  try { await db.exec(seed); check(false, 'seed refuses to run while app_environment = production'); }
  catch (e) { check(/refusing to seed/.test((e as Error).message), 'seed refuses to run while app_environment = production'); }
  await db.exec(`update private.app_environment set name = 'development'`);
  try { await db.exec(seed); await db.exec(seed); check(true, 'seed runs in development and is idempotent'); }
  catch (e) { check(false, `seed in development: ${(e as Error).message}`); }
  const n = async (q: string) => Number(((await db.query<{ n: number }>(q)).rows[0] as { n: number }).n);
  const users = await n(`select count(*)::int n from auth.users where email like '%@demo.kaumariraksha.invalid'`);
  check(users >= 10 && users <= 20, `10–20 synthetic users (${users})`);
  check((await n(`select count(*)::int n from public.trusted_contacts where phone_e164 not like '+9155555%'`)) === 0, 'every seeded contact uses the non-mobile +91 55555 range (Indian mobiles start 6–9)');
  check((await n(`select count(*)::int n from public.incidents where demo = false`)) === 0, 'every seeded incident is a demo incident');
  check((await n(`select count(*)::int n from public.incident_locations`)) > 20, 'seeded incident location histories');
  check((await n(`select count(*)::int n from public.ai_evaluation_runs where split = 'holdout_first_run'`)) >= 2, 'first-run held-out results are seeded as evidence');
  check((await n(`select count(*)::int n from public.audit_log`)) > 0 && (await db.query(`select public.audit_verify() v`)).rows[0] && ((await db.query<{ v: unknown }>(`select public.audit_verify() v`)).rows[0] as { v: unknown }).v === null, 'audit chain intact after seeding');
  await db.close();
}

console.log(`\n# ${passed} passed, ${failed} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(failed ? 1 : 0);
