// The relay-inbox function runs a generated copy of core's relay protocol (Supabase cannot upload files outside
// functions/). Fail if that copy is stale, and prove it opens what the phone's core code seals.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { relay } from '../../../packages/core/src/index.ts';
import { buildRelayBundle, RELAY_BUNDLE_PATH } from '../../../scripts/relay-bundle.ts';
import { openSosPacket } from '../functions/_shared/relay-open.ts';

describe('relay-inbox bundle', () => {
  it('is up to date with packages/core/src/relay.ts (run `npm run functions:relay` if not)', async () => {
    expect(readFileSync(RELAY_BUNDLE_PATH, 'utf8')).toBe(await buildRelayBundle());
  });

  it('opens a packet sealed by core', () => {
    const inbox = relay.makeInboxKeys(), phone = relay.makeSigningKeys(), now = Date.now();
    const origin = '00000000-0000-4000-8000-000000000abc';
    const p = relay.sealSosPacket({ incidentId: 'inc-1', kind: 'safety', silent: true, lat: 17.7, lng: 83.3, acc: 12, t: now, battery: 0.4 }, { originId: origin, signSecret: phone.secret, inboxPublic: inbox.public, now });
    const r = openSosPacket(relay.encodePacket(p), { inboxSecret: inbox.secret, registeredPublicKey: (o: string) => (o === origin ? phone.public : null), seen: () => false, now });
    expect(r.ok && r.sos.silent && r.sos.lat).toBe(17.7);
  });
});
