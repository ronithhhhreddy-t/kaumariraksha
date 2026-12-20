// Quick Login / Test Accounts — staging builds only (docs/QUICK_LOGIN_IMPLEMENTATION.md).
// Every pick is a real Supabase sign-in as that synthetic persona (scripts/demo-users.ts seeds them), then her
// own server data (RLS) replaces this test phone's profile, language and trusted contacts. Demo mode is forced
// on, so nothing a persona does can send a real SMS or place a real call.
// Off unless app.config.ts got MOTHER_BUILD=staging AND the app talks to that staging project (quickLoginReady).
// The persona list comes from the staging build config (app.config.ts), never from code: not in a store build.
import { quickLoginReady, type DemoPersona } from '@mother/core';
import { extra, backendBase } from './backend';
import { signIn, signOut, currentSession, pullAccount } from './auth';
import { update } from '../state/store';
import { log } from './log';

const config = () => (extra.quickLogin ? { ...extra.quickLogin, supabaseUrl: backendBase() } : null);
export const quickLoginEnabled = () => quickLoginReady(config());
const personas = (): readonly DemoPersona[] => extra.quickLogin?.personas ?? [];
export const quickLoginPersonas = (): readonly DemoPersona[] => (quickLoginEnabled() ? personas() : []);

export async function quickLogin(id: string): Promise<{ ok: true; persona: DemoPersona } | { ok: false; error: string }> {
  const c = config();
  const p = personas().find((x) => x.id === id);
  if (!c?.password || !quickLoginReady(c) || !p) return { ok: false, error: 'Quick Login is not available in this build.' };
  if (currentSession()) await signOut(); // a different persona must be a different session, never a renamed one
  const r = await signIn(p.email, c.password);
  if (!r.ok) return { ok: false, error: r.error };
  const a = await pullAccount();
  if (!a) return { ok: false, error: 'Signed in, but the account could not be loaded. Check the connection and try again.' };
  update((s) => ({
    settings: { ...s.settings, lang: a.lang, demo: true },
    profile: { ...s.profile, name: a.name, sosLang: a.sosLang },
    contacts: a.contacts.filter((x) => x.status !== 'removed').map((x, i) => ({ id: x.id, name: x.name, phone: x.phone_e164, relation: x.relation ?? undefined, liveLocation: x.share_live_location, order: i + 1 })),
  }), { now: true });
  log.trace('quick-login', `signed in as persona ${p.id}`); // never the email or password
  return { ok: true, persona: p };
}
