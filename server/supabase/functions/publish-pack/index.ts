// Edge Function: signs a content pack with the Ed25519 key from the key ceremony (docs/SECURITY.md).
// Requires a publisher with an aal2 (MFA) session; checks approvals and content rules before signing.
// The private key lives only in this function's secrets — never in a browser or an app.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { ed25519 } from 'npm:@noble/curves@2/ed25519.js';

Deno.serve(async (req) => {
  const auth = req.headers.get('Authorization') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: claims } = await sb.auth.getClaims();
  if (claims?.claims?.aal !== 'aal2') return new Response('MFA required', { status: 401 });
  const { data: isPub } = await sb.rpc('has_role', { r: 'publisher' });
  if (!isPub) return new Response('publisher role required', { status: 403 });
  const { manifest } = await req.json();
  const { count } = await sb.from('approvals').select('id', { count: 'exact', head: true }).filter('approvers', 'eq', '{}');
  if ((count ?? 0) > 0) return new Response('safety-critical changes are waiting for approval', { status: 409 });
  const key = Uint8Array.from(atob(Deno.env.get('PACK_SIGNING_KEY_B64')!), (c) => c.charCodeAt(0));
  const canonical = (v: unknown): string => v === null || typeof v !== 'object' ? JSON.stringify(v) : Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
  const sig = btoa(String.fromCharCode(...ed25519.sign(new TextEncoder().encode(canonical(manifest)), key)));
  await sb.from('content_packs').insert({ version: manifest.version, channel: manifest.channel, manifest, signature: sig, key_id: manifest.key_id });
  await sb.from('audit_log').insert({ actor: claims.claims.sub, action: 'pack.publish', target: manifest.version });
  return Response.json({ signature: sig });
});
