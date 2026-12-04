// Outbox flush: a newer SOS state queued while an older one is being sent must still reach the server — the
// "stopped SOS stays active on the server" bug found against staging on 26 Nov 2026 (the mobile app had the same
// flush; both now go round again instead of dropping the call).
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.stubGlobal('navigator', { onLine: true });
vi.stubGlobal('window', { addEventListener: () => {} });
const sent = [];
let release = null;
vi.mock('../src/core/account.js', () => ({
  authConfigured: () => true,
  callFunction: async (_name, payload) => {
    sent.push(payload.phase);
    if (payload.phase === 'active' && !release) await new Promise((r) => { release = r; }); // first send hangs until released
    return { ok: true, status: 200, data: {} };
  },
}));

const store = await import('../src/core/store.js');
const { sync } = await import('@mother/core');
const { flush } = await import('../src/core/sos-sync.js');

beforeEach(async () => { await store.wipeAll(); sent.length = 0; release = null; });

describe('web outbox flush', () => {
  it('a state queued during an in-flight send is sent right after it (not stranded)', async () => {
    store.set('outbox', sync.enqueue([], { key: 'inc:x1', kind: 'incident', payload: { phase: 'active' } }, Date.now()));
    const first = flush();                       // sends "active" and hangs
    await new Promise((r) => setTimeout(r, 10));
    store.set('outbox', sync.enqueue(store.get('outbox') ?? [], { key: 'inc:x1', kind: 'incident', payload: { phase: 'cancelled' } }, Date.now()));
    await flush();                               // arrives while the first is in flight: must not be lost
    release();
    await first;
    expect(sent).toEqual(['active', 'cancelled']);
    expect(store.get('outbox') ?? []).toHaveLength(0);
  });
});
