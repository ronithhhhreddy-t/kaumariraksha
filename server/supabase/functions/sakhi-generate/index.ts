// Edge Function `sakhi-generate`: optional cloud rewording / drafting / translation for Sakhi (text only).
// OFF unless SAKHI_CLOUD_ENABLED=true and an ANTHROPIC_API_KEY secret are set, the caller is signed in, and she
// gave the 'sakhi_cloud_ai' consent. Her text is never stored: only the job row (kind, status, model, timings).
// The phone checks every answer against its sources again (packages/core providers.ts) before showing it.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import Anthropic from 'npm:@anthropic-ai/sdk';
import { cors, json } from '../_shared/logic.ts';
import { SYSTEM_PROMPT, buildUserMessage, checkEnabled, parseGenerateRequest, readAnswer } from '../_shared/sakhi-generate.ts';

const MODEL = 'claude-opus-5-5';
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

async function userIdFrom(req: Request): Promise<string | null> {
  const auth = req.headers.get('Authorization') ?? '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (jwt.split('.').length !== 3) return null;
  const { data } = await admin.auth.getUser(jwt);
  return data?.user?.id ?? null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors() });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const text = await req.text();
  if (text.length > 64_000) return json({ error: 'body too large' }, 413);
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return json({ error: 'invalid JSON' }, 400); }

  const env = { enabled: Deno.env.get('SAKHI_CLOUD_ENABLED'), apiKey: Deno.env.get('ANTHROPIC_API_KEY') };
  if (env.enabled !== 'true' || !env.apiKey) return json({ error: 'not_enabled' }, 503);

  const userId = await userIdFrom(req);
  let consent: boolean | null = null;
  let jobsLastHour = 0;
  if (userId) {
    consent = await latestConsent(userId);
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await admin.from('sakhi_generation_jobs').select('id', { count: 'exact', head: true }).eq('owner_id', userId).gte('created_at', since);
    jobsLastHour = count ?? 0;
  }
  const gate = checkEnabled(env, consent, jobsLastHour);
  if (!gate.ok) return json({ error: gate.error }, gate.status);

  const parsed = parseGenerateRequest(raw);
  if (!parsed.ok) {
    if (parsed.status === 422 || parsed.status === 501) await admin.from('sakhi_generation_jobs').insert({ owner_id: userId, kind: parsed.status === 501 ? 'image' : 'text', purpose: 'refused', status: 'refused', refusal_reason: parsed.error.slice(0, 120), finished_at: new Date().toISOString() });
    return json({ error: parsed.error }, parsed.status);
  }
  const r = parsed.req;
  const { data: job } = await admin.from('sakhi_generation_jobs').insert({ owner_id: userId, kind: 'text', purpose: r.task, status: 'running', provider: 'anthropic', model: MODEL }).select('id').single();
  const finish = (status: string, refusal_reason?: string) => job && admin.from('sakhi_generation_jobs').update({ status, refusal_reason, finished_at: new Date().toISOString() }).eq('id', job.id);

  try {
    const client = new Anthropic({ apiKey: env.apiKey });
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: buildUserMessage(r) }],
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    } as Parameters<typeof client.beta.messages.create>[0]);
    const out = readAnswer(res);
    if (!out.ok) { await finish(out.status === 422 ? 'refused' : 'failed', out.error); return json({ error: out.error }, out.status); }
    await finish('done');
    return json({ text: out.text, aiGenerated: true, provider: 'anthropic', model: MODEL, jobId: job?.id ?? null });
  } catch (e) {
    console.error(JSON.stringify({ fn: 'sakhi-generate', event: 'provider_error', status: (e as { status?: number }).status ?? null }));
    await finish('failed', 'provider_error');
    return json({ error: 'provider_error' }, 502);
  }
});

/** Same rule as private.has_consent: her latest answer for the purpose wins; no answer = no. */
async function latestConsent(userId: string): Promise<boolean> {
  const { data } = await admin.from('user_consents').select('granted').eq('user_id', userId).eq('purpose', 'sakhi_cloud_ai').order('at', { ascending: false }).order('id', { ascending: false }).limit(1).maybeSingle();
  return data?.granted === true;
}
