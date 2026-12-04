// Prints a new Ed25519 key pair for signing content packs (library, helplines, model weights).
// The PRIVATE key goes only into server/supabase/.env.local as CONTENT_PACK_SIGNING_KEY; the PUBLIC key is
// added to the apps' trusted pack keys. Nothing is written to disk by this script.
//   node --experimental-strip-types packages/core/scripts/make-pack-key.ts
import { ed25519 } from '@noble/curves/ed25519.js';
import { bytesToHex } from '@noble/hashes/utils.js';

const priv = ed25519.utils.randomSecretKey();
const pub = ed25519.getPublicKey(priv);
console.log('Public key (safe to ship in the apps):', bytesToHex(pub));
console.log('Private key (server/supabase/.env.local only, never commit or share):', bytesToHex(priv));
