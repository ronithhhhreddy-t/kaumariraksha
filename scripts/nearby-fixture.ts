// STAGING ONLY: clearly labelled SYNTHETIC records to see "Near you now" with data, then remove them.
//   node --experimental-strip-types scripts/nearby-fixture.ts add | remove | count
// Refuses to run unless the database says it is the staging environment. Every record is marked: the bulletin title
// starts with "TEST", its source is "synthetic-test", report notes start with "SYNTHETIC TEST". Nothing here is a
// real place judgement; the points are offsets from the app's demo location.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'server/supabase/.env.local'), 'utf8')
  .split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const DEMO = { lat: 17.7231, lng: 83.3012 }; // apps/mobile/src/platform/location.ts demoFix
const NOTE = 'SYNTHETIC TEST · staging fixture · not a real report';
const TITLE = 'TEST bulletin (synthetic, staging only) · ignore';

if ((await db.rpc('app_environment_name')).data !== 'staging') { console.error('Refused: not the staging database'); process.exit(1); }
const cmd = process.argv[2];
const count = async () => {
  const b = await db.from('bulletins').select('id', { count: 'exact', head: true }).eq('source', 'synthetic-test');
  const r = await db.from('safe_route_reports').select('id', { count: 'exact', head: true }).like('note', 'SYNTHETIC TEST%');
  return { bulletins: b.count, reports: r.count };
};
if (cmd === 'add') {
  if (Object.values(await count()).some(Boolean)) { console.error('Fixture already present; run remove first'); process.exit(1); }
  const now = Date.now();
  const e1 = await db.from('bulletins').insert({ district: 'vsp', title: { en: TITLE, te: TITLE, hi: TITLE }, severity: 'yellow', status: 'live', source: 'synthetic-test',
    starts_at: new Date(now - 60_000).toISOString(), ends_at: new Date(now + 3 * 3600_000).toISOString() });
  const e2 = await db.from('safe_route_reports').insert([
    { lat: DEMO.lat + 0.0003, lng: DEMO.lng, kind: 'poorly_lit', note: NOTE, district: 'vsp', status: 'approved', created_at: new Date(now - 3600_000).toISOString() },   // ~33 m: inside
    { lat: DEMO.lat + 0.0045, lng: DEMO.lng, kind: 'isolated', note: NOTE, district: 'vsp', status: 'approved', created_at: new Date(now - 2 * 3600_000).toISOString() },     // ~500 m: approach only on "high"
    { lat: DEMO.lat - 0.0003, lng: DEMO.lng, kind: 'unsafe_road', note: NOTE, district: 'vsp', status: 'approved', created_at: new Date(now - 31 * 86400_000).toISOString() }, // too old: must not show
  ]); // every row names created_at: a column missing from one row is sent as null for it
  if (e1.error || e2.error) { console.error('insert failed:', e1.error?.message ?? e2.error?.message); process.exit(1); }
} else if (cmd === 'remove') {
  await db.from('bulletins').delete().eq('source', 'synthetic-test');
  await db.from('safe_route_reports').delete().like('note', 'SYNTHETIC TEST%');
} else if (cmd !== 'count') { console.error('usage: add | remove | count'); process.exit(2); }
console.log(cmd, JSON.stringify(await count()));
