// Key pair for SOS audio sent to the support team. The PUBLIC half goes into the app (EXPO_PUBLIC_EVIDENCE_PUBLIC_KEY);
// the SECRET half only into the `evidence` Edge Function (EVIDENCE_SECRET). Whoever has the secret can open the audio.
//   npm run evidence:keys            print a new pair
//   npm run evidence:keys -- --save  write it to apps/mobile/.env.local and server/supabase/.env.local (git-ignored),
//                                    unless a pair is already there; prints no key
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { newEvidenceKeyPair } from '../packages/core/src/evidence.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const app = `${root}apps/mobile/.env.local`, server = `${root}server/supabase/.env.local`;
const k = newEvidenceKeyPair();
if (process.argv.includes('--save')) {
  const has = (f: string, name: string) => existsSync(f) && new RegExp(`^${name}=.+`, 'm').test(readFileSync(f, 'utf8'));
  if (has(app, 'EXPO_PUBLIC_EVIDENCE_PUBLIC_KEY') || has(server, 'EVIDENCE_SECRET')) { console.log('a key pair is already saved; nothing changed'); process.exit(0); }
  appendFileSync(app, `\nEXPO_PUBLIC_EVIDENCE_PUBLIC_KEY=${k.public}\n`);
  appendFileSync(server, `\nEVIDENCE_SECRET=${k.secret}\n`);
  console.log(`saved a new pair (key id ${k.keyId})`);
} else console.log(`EXPO_PUBLIC_EVIDENCE_PUBLIC_KEY=${k.public}\nEVIDENCE_SECRET=${k.secret}`);
