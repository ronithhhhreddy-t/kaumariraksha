// The Quick Login gate on its own: the shared index exports this, never the persona list, so a production
// phone bundle (Metro keeps whole modules) carries no test accounts. The list lives in demo-personas.ts.
export interface QuickLoginConfig { password?: string | null; stagingRef?: string | null; supabaseUrl?: string | null }

/** Quick Login exists only when a staging build supplied the test password AND the app talks to the staging
 *  project named in that same build configuration. Any missing piece, or any other project, means off. */
export function quickLoginReady(c: QuickLoginConfig | null | undefined): boolean {
  if (!c?.password || c.password.length < 16) return false;
  if (!c.stagingRef || !/^[a-z0-9]{20}$/.test(c.stagingRef)) return false;
  return (c.supabaseUrl ?? '').replace(/\/+$/, '') === `https://${c.stagingRef}.supabase.co`;
}
