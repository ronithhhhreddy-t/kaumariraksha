// Demo only: send one SOS to the LOCAL dev API (npm run dev:api, 127.0.0.1:54321) as the seeded demo device of
// "Sravani (demo)", exactly like the phone's sync does, and print the fresh tracking link for Amma.
// Nothing leaves this Mac; the device secret is the public demo seed value from server/supabase/seed/dev.sql.
//   node demo-video/capture/contact-link.mjs
import { createHash, randomBytes } from 'node:crypto';

const md5 = createHash('md5').update('kr-demo-device-1').digest('hex');
const uuid = `${md5.slice(0, 8)}-${md5.slice(8, 12)}-${md5.slice(12, 16)}-${md5.slice(16, 20)}-${md5.slice(20)}`;
const now = Date.now();
// A short walk through Dwaraka Nagar, Visakhapatnam (demo location).
const trail = Array.from({ length: 12 }, (_, k) => ({ lat: 17.7212 + k * 0.00022, lng: 83.2991 + k * 0.00019, acc: 8, t: now - (12 - k) * 20_000 }));
const body = {
  incidentId: `demo_video_${randomBytes(4).toString('hex')}`,
  deviceToken: `${uuid}.demo-device-secret-not-for-production-1`,
  kind: 'safety', source: 'hold', phase: 'active', demo: true, platform: 'ios', battery: 0.64, network: '4g',
  startedAt: now - 60_000, location: trail[trail.length - 1], trail,
  contacts: [{ name: 'Amma', order: 1 }], wantLinks: true,
};
const r = await fetch('http://127.0.0.1:54321/functions/v1/sos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const j = await r.json();
if (!r.ok) throw new Error(JSON.stringify(j));
console.log(j.track);
