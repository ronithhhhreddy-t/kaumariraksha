// The relay-inbox Edge Function needs core's relay protocol (packages/core/src/relay.ts), but Supabase only uploads
// files inside server/supabase/functions. This bundles relay.ts (+ the two core helpers it uses) into ONE generated
// file there, @noble kept external (resolved by functions/relay-inbox/deno.json). There is still one implementation:
// server/supabase/tests/relay-bundle.test.ts fails if the generated file is out of date.
//   npm run functions:relay
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
export const RELAY_BUNDLE_PATH = `${root}server/supabase/functions/_shared/relay-core.gen.ts`;

/** The `evidence` function opens SOS audio with core's evidence.ts, bundled the same way. */
export const EVIDENCE_BUNDLE_PATH = `${root}server/supabase/functions/_shared/evidence-core.gen.ts`;
export const buildRelayBundle = () => bundle('relay.ts');
export const buildEvidenceBundle = () => bundle('evidence.ts');

async function bundle(file: string): Promise<string> {
  const r = await build({
    entryPoints: [`${root}packages/core/src/${file}`], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
    external: ['@noble/*'], write: false, legalComments: 'none', logLevel: 'silent',
    banner: { js: `// @ts-nocheck\n// GENERATED from packages/core/src/${file} by scripts/relay-bundle.ts. Do not edit: run \`npm run functions:relay\`.` },
  });
  return r.outputFiles[0].text;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(RELAY_BUNDLE_PATH, await buildRelayBundle());
  writeFileSync(EVIDENCE_BUNDLE_PATH, await buildEvidenceBundle());
  console.log('wrote', RELAY_BUNDLE_PATH.slice(root.length), EVIDENCE_BUNDLE_PATH.slice(root.length));
}
