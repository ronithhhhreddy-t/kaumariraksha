// Pure session logic for staging / production (no network, unit-tested in session.test.ts):
//  * which step the sign-in is at — the portal shows NO admin page until the session's JWT says aal2;
//  * roles come from public.user_roles rows (never from JWT user_metadata, which the user can edit herself);
//  * user_roles.district holds district ids ('vsp'), the UI shows names ('Visakhapatnam').
// RLS is the real guard (every admin policy checks private.mfa_ok() = aal2); this keeps the UI honest.
import { ROLE_LABEL, type Role, type User } from './rbac';

export const DISTRICTS: Record<string, string> = { vsp: 'Visakhapatnam', akp: 'Anakapalli', asr: 'Alluri Sitharama Raju' };
export const districtName = (id: string | null | undefined): string | null => (id ? DISTRICTS[id] ?? id : null);

/** Highest-privilege first; the first held role is the one the portal opens with. */
export const ROLE_ORDER = Object.keys(ROLE_LABEL) as Role[];
const SPECIALTIES = ['legal', 'clinical', 'nutrition', 'language'] as const;

export interface RoleRow { user_id: string; role: string; district: string | null; specialty: string | null }
export interface Grant { role: Role; district: string | null; specialty?: User['specialty'] }

/** Rows → the grants this user holds. Ignores other users' rows (a super admin with aal2 can read every
 *  user_roles row) and any role the portal does not know. Sorted by ROLE_ORDER. */
export function grantsFromRows(userId: string, rows: RoleRow[]): Grant[] {
  const out: Grant[] = [];
  for (const r of rows) {
    if (r.user_id !== userId || !ROLE_ORDER.includes(r.role as Role)) continue;
    const specialty = SPECIALTIES.find((s) => s === r.specialty);
    out.push({ role: r.role as Role, district: districtName(r.district), ...(specialty ? { specialty } : {}) });
  }
  return out.sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
}

/** The portal user for one grant (the top bar can switch between the grants she holds). */
export function userFromGrants(id: string, email: string, name: string | null, grants: Grant[], active?: Role): User | null {
  const g = grants.find((x) => x.role === active) ?? grants[0];
  if (!g) return null;
  return { id, email, name: name?.trim() || email, role: g.role, district: g.district, ...(g.specialty ? { specialty: g.specialty } : {}), mfa: true, grants };
}

/** The `aal` claim of a Supabase access token (the same claim RLS reads). Not a signature check — the
 *  server verifies the token on every request; this only decides what the UI shows. */
export function aalOf(accessToken: string | null | undefined): 'aal1' | 'aal2' | null {
  const part = accessToken?.split('.')[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const claims = JSON.parse(atob(b64)) as { aal?: unknown };
    return claims.aal === 'aal2' ? 'aal2' : claims.aal === 'aal1' ? 'aal1' : null;
  } catch { return null; }
}

export interface Factor { id: string; factor_type: string; status: string }
export type Gate =
  | { step: 'signed_out' }
  | { step: 'enrol' }                                   // signed in with a password, no verified TOTP yet
  | { step: 'verify'; factorId: string }                // has TOTP, session still aal1
  | { step: 'no_role' }                                 // aal2, but no admin role in user_roles
  | { step: 'ready'; user: User };

export interface GateInput {
  session: { access_token: string; user: { id: string; email?: string | null } } | null;
  factors: Factor[];
  /** user_roles rows; only consulted once the session is aal2 (null = not loaded yet). */
  roles: RoleRow[] | null;
  name?: string | null;
  active?: Role;
}

/** Decides what the portal may show. Only `ready` renders admin pages, and only an aal2 token gets there. */
export function gate(s: GateInput): Gate {
  if (!s.session) return { step: 'signed_out' };
  const totp = s.factors.find((f) => f.factor_type === 'totp' && f.status === 'verified');
  if (aalOf(s.session.access_token) !== 'aal2') return totp ? { step: 'verify', factorId: totp.id } : { step: 'enrol' };
  const u = s.roles ? userFromGrants(s.session.user.id, s.session.user.email ?? '', s.name ?? null, grantsFromRows(s.session.user.id, s.roles), s.active) : null;
  return u ? { step: 'ready', user: u } : { step: 'no_role' };
}
