// Creates the Bluetooth relay inbox key pair ONCE and writes it only into git-ignored env files:
//   apps/mobile/.env.local        EXPO_PUBLIC_RELAY_INBOX_PUBLIC_KEY  (public: phones seal SOS packets to it)
//   server/supabase/.env.local    RELAY_INBOX_SECRET                  (secret: only the relay-inbox function)
// Never prints the secret. Refuses to replace an existing pair (rotating it would orphan packets in flight).
// Then: `supabase secrets set --env-file server/supabase/.env.local` (needs approval) and rebuild the app.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { makeInboxKeys } from '../packages/core/src/relay.ts';

const app = 'apps/mobile/.env.local', server = 'server/supabase/.env.local';
const has = (f: string, k: string) => existsSync(f) && new RegExp(`^${k}=.+`, 'm').test(readFileSync(f, 'utf8'));
if (has(app, 'EXPO_PUBLIC_RELAY_INBOX_PUBLIC_KEY') || has(server, 'RELAY_INBOX_SECRET')) {
  console.log('relay inbox keys already exist — not replaced'); process.exit(0);
}
const k = makeInboxKeys();
appendFileSync(app, `\n# Bluetooth SOS relay inbox (public key)\nEXPO_PUBLIC_RELAY_INBOX_PUBLIC_KEY=${k.public}\n`);
appendFileSync(server, `\n# Bluetooth SOS relay inbox secret (relay-inbox Edge Function only)\nRELAY_INBOX_SECRET=${k.secret}\n`);
console.log(`relay inbox keys written (public ${k.public.slice(0, 6)}…) to ${app} and ${server}`);
