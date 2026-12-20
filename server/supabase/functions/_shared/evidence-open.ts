// Typed door to core's evidence.ts for the `evidence` function (bundled by scripts/relay-bundle.ts; see relay-open.ts).
import * as gen from './evidence-core.gen.ts';
import { sha256 } from '@noble/hashes/sha2.js';

export const unwrapKey = gen.unwrapKey as (w: { eph: string; key: string }, recipientSecret: string) => Uint8Array;
export const decryptEvidence = gen.decryptEvidence as (id: string, dek: Uint8Array, chunks: Uint8Array[], manifest?: string) => Uint8Array;
export const sha256Hex = (d: Uint8Array | string): string => [...sha256(typeof d === 'string' ? new TextEncoder().encode(d) : d)].map((x) => x.toString(16).padStart(2, '0')).join('');
