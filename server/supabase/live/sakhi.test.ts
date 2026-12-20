// LIVE Sakhi v7 (migration 0017 + sakhi-generate) on STAGING as the seeded demo personas (publishable key + their
// own sessions; RLS decides). Synthetic titles only. Ends by calling sakhi_delete_my_data, which also records
// both Sakhi consents as withdrawn for demo.owner (consents are append-only by design).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const envFile = join(dirname(fileURLToPath(import.meta.url)), '..', '.env.local');
const env: Record<string, string> = existsSync(envFile)
  ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
  : {};
const ready = Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY && env.DEMO_USER_PASSWORD);
type Who = 'owner' | 'empty';
const cl = {} as Record<Who, SupabaseClient>, token = {} as Record<Who, string>, uid = {} as Record<Who, string>;
const consent = (c: SupabaseClient, purpose: string, granted: boolean) => c.from('user_consents').insert({ user_id: uid.owner, purpose, granted, policy_version: 'live-test', source: 'app' });

describe.skipIf(!ready)('LIVE staging: Sakhi v7 privacy (0017) and sakhi-generate', () => {
  beforeAll(async () => {
    for (const w of ['owner', 'empty'] as Who[]) {
      cl[w] = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: s, error } = await cl[w].auth.signInWithPassword({ email: `demo.${w}@mother001.test`, password: env.DEMO_USER_PASSWORD });
      if (error) throw new Error(`${w}: ${error.message}`);
      token[w] = s.session!.access_token; uid[w] = s.user!.id;
    }
  });
  afterAll(async () => { await cl.owner?.rpc('sakhi_delete_my_data'); });

  it('history is not stored without the history consent', async () => {
    expect((await consent(cl.owner, 'sakhi_history_sync', false)).error).toBeNull();
    const { error } = await cl.owner.from('sakhi_conversations').insert({ title: 'live-test (no consent)', lang: 'en' });
    expect(error).not.toBeNull();
  });

  it('with consent she can save; nobody else can read it; she can export and erase it', async () => {
    expect((await consent(cl.owner, 'sakhi_history_sync', true)).error).toBeNull();
    const { data: conv, error } = await cl.owner.from('sakhi_conversations').insert({ title: 'live-test', lang: 'te' }).select('id').single();
    expect(error).toBeNull();
    const other = await cl.empty.from('sakhi_conversations').select('id').eq('id', conv!.id);
    expect(other.data).toEqual([]);
    const exp = await cl.owner.rpc('sakhi_export_my_data');
    expect(exp.error).toBeNull();
    expect((exp.data.conversations as { id: string }[]).some((c) => c.id === conv!.id)).toBe(true);
    const del = await cl.owner.rpc('sakhi_delete_my_data');
    expect(del.error).toBeNull();
    expect(del.data.conversations).toBeGreaterThanOrEqual(1);
    expect((await cl.owner.from('sakhi_conversations').select('id').eq('id', conv!.id)).data).toEqual([]);
  });

  it('the app cannot write generation jobs itself (server only)', async () => {
    const { error } = await cl.owner.from('sakhi_generation_jobs').insert({ kind: 'text', purpose: 'reword' });
    expect(error).not.toBeNull();
  });

  it('cloud generation is off on staging: signed in or not, the function answers not_enabled', async () => {
    for (const auth of [env.SUPABASE_PUBLISHABLE_KEY, token.owner]) {
      const r = await fetch(`${env.SUPABASE_URL}/functions/v1/sakhi-generate`, {
        method: 'POST', headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'text', task: 'reword', lang: 'en', instruction: 'Explain simply', sources: ['Synthetic source text.'] }),
      });
      expect(r.status).toBe(503);
      expect(await r.json()).toEqual({ error: 'not_enabled' });
    }
  });
});
