// The relay protocol has ONE implementation (packages/core/src/relay.ts). Supabase uploads only files inside
// functions/, so the function uses a generated bundle of it (scripts/relay-bundle.ts; relay-bundle.test.ts fails if
// it is stale and checks it opens what core seals). Deno resolves @noble/* through functions/relay-inbox/deno.json.
import * as gen from './relay-core.gen.ts';

/** core's RelaySos / openSosPacket signatures (the generated file is untyped) */
export interface RelaySos { incidentId: string; kind: 'safety' | 'medical'; silent: boolean; lat: number | null; lng: number | null; acc: number | null; t: number; battery: number | null }
export type Opened = { ok: true; packetId: string; originId: string; sos: RelaySos; hops: number } | { ok: false; reason: string };
export const openSosPacket = gen.openSosPacket as (raw: unknown, o: { inboxSecret: string; registeredPublicKey: (originId: string) => string | null; seen: (packetId: string) => boolean; now: number }) => Opened;
export const RELAY_MAX_BYTES: number = gen.RELAY_MAX_BYTES;
