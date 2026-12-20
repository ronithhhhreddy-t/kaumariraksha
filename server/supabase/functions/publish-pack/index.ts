// Edge Function: signs a content pack with the Ed25519 key from the key ceremony (docs/SECURITY.md).
// Requires a publisher with an aal2 (MFA) session; checks approvals, rate limit, body size & content rules.
// The private key lives only in this function's secrets — never in a browser or an app.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { ed25519 } from 'npm:@noble/curves@2/ed25519.js';

const MAX_BODY_BYTES = 64 * 1024;
const CORS = {
  'Access-Control-Allow-Origin': Deno.env.get('MOTHER_ALLOWED_ORIGIN') ?? 'https://localhost',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });

  const cl = Number(req.headers.get('content-length') ?? 0);
  if (cl > MAX_BODY_BYTES) return json(413, { error: 'payload too large' });

  const auth = req.headers.get('Authorization') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: claims } = await sb.auth.getClaims();
  if (claims?.claims?.aal !== 'aal2') return json(401, { error: 'MFA required' });
  const { data: isPub } = await sb.rpc('has_role', { r: 'publisher' });
  if (!isPub) return json(403, { error: 'publisher role required' });

  // Rate limit publishing to 10/hour per publisher using service-role RPC when configured
  const adminUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (adminUrl && serviceKey) {
    const admin = createClient(adminUrl, serviceKey);
    const { data: ok } = await admin.rpc('rate_limit_hit', { p_key: `publish:${claims.claims.sub}`, p_max: 10, p_window_seconds: 3600 });
    if (ok === false) return json(429, { error: 'rate limit exceeded' });
  }

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return json(413, { error: 'payload too large' });
    body = JSON.parse(raw || '{}');
  } catch {
    return json(400, { error: 'invalid JSON body' });
  }

  const manifest = body.manifest as Record<string, unknown> | undefined;
  if (!manifest || typeof manifest.version !== 'string' || typeof manifest.channel !== 'string' || typeof manifest.key_id !== 'string') {
    return json(400, { error: 'manifest with version, channel, and key_id is required' });
  }

  // Check ALL pending approvals (including partially approved 2-person changes)
  const { count, error: appErr } = await sb.from('approvals').select('id', { count: 'exact', head: true }).eq('status', 'pending');
  if (appErr) return json(500, { error: 'approval check failed' });
  if ((count ?? 0) > 0) return json(409, { error: 'safety-critical changes are waiting for approval' });

  const keyB64 = Deno.env.get('PACK_SIGNING_KEY_B64');
  if (!keyB64) return json(503, { error: 'signing key not configured' });

  const key = Uint8Array.from(atob(keyB64), (c) => c.charCodeAt(0));
  const canonical = (v: unknown): string => v === null || typeof v !== 'object' ? JSON.stringify(v) : Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
  const sig = btoa(String.fromCharCode(...ed25519.sign(new TextEncoder().encode(canonical(manifest)), key)));

  const { error: insErr } = await sb.from('content_packs').insert({ version: manifest.version, channel: manifest.channel, manifest, signature: sig, key_id: manifest.key_id });
  if (insErr) return json(500, { error: 'failed to store content pack' });

  if (adminUrl && serviceKey) {
    const admin = createClient(adminUrl, serviceKey);
    await admin.from('audit_log').insert({ actor: claims.claims.sub, role: 'publisher', action: 'pack.publish', target: manifest.version, result: 'ok' });
  }
  return json(200, { signature: sig });
});
