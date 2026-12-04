import { describe, it, expect } from 'vitest';
import { aalOf, gate, grantsFromRows, userFromGrants, type Factor, type RoleRow } from './session';
import { can } from './rbac';
import { mapIncident } from './remote';

// unsigned test tokens: only the payload matters to the UI gate (Supabase verifies real ones server-side)
const b64u = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (claims: object) => `${b64u({ alg: 'none' })}.${b64u(claims)}.sig`;
const ME = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';
const session = (aal: string, extra: object = {}) => ({ access_token: jwt({ sub: ME, aal, ...extra }), user: { id: ME, email: 'r@example.org' } });
const totp: Factor = { id: 'f1', factor_type: 'totp', status: 'verified' };
const row = (role: string, district: string | null = null, user_id = ME, specialty: string | null = null): RoleRow => ({ user_id, role, district, specialty });

describe('role mapping (public.user_roles → rbac)', () => {
  it('maps rows to grants with district names and the highest role first', () => {
    const g = grantsFromRows(ME, [row('auditor'), row('responder', 'vsp'), row('reviewer', null, ME, 'legal')]);
    expect(g.map((x) => x.role)).toEqual(['responder', 'reviewer', 'auditor']);
    expect(g[0].district).toBe('Visakhapatnam');
    expect(g[1].specialty).toBe('legal');
  });
  it("ignores other users' rows (a super admin can read all of user_roles) and unknown roles", () => {
    const g = grantsFromRows(ME, [row('super_admin', null, OTHER), row('root'), row('analyst')]);
    expect(g).toEqual([{ role: 'analyst', district: null }]);
  });
  it('drops an unknown specialty rather than trusting it', () => {
    expect(grantsFromRows(ME, [row('reviewer', null, ME, 'surgeon')])[0].specialty).toBeUndefined();
  });
  it('builds the portal user for the chosen grant; permissions come from rbac.ts', () => {
    const grants = grantsFromRows(ME, [row('responder', 'akp'), row('auditor')]);
    const u = userFromGrants(ME, 'r@example.org', null, grants)!;
    expect(u).toMatchObject({ id: ME, name: 'r@example.org', role: 'responder', district: 'Anakapalli', mfa: true });
    expect(can(u.role, 'incidents.view')).toBe(true);
    const a = userFromGrants(ME, 'r@example.org', 'Ramya', grants, 'auditor')!;
    expect(a).toMatchObject({ role: 'auditor', district: null, name: 'Ramya' });
    expect(can(a.role, 'incidents.view')).toBe(false);
    expect(userFromGrants(ME, 'x', null, [])).toBeNull();
  });
});

describe('aal2 gate', () => {
  it('reads the aal claim and rejects garbage', () => {
    expect(aalOf(jwt({ aal: 'aal2' }))).toBe('aal2');
    expect(aalOf(jwt({ aal: 'aal1' }))).toBe('aal1');
    expect(aalOf(jwt({}))).toBeNull();
    expect(aalOf('not-a-token')).toBeNull();
    expect(aalOf(null)).toBeNull();
  });
  it('signed out without a session', () => expect(gate({ session: null, factors: [], roles: null })).toEqual({ step: 'signed_out' }));
  it('aal1 with no verified TOTP → enrol, never an admin page — even if roles are present', () => {
    expect(gate({ session: session('aal1'), factors: [], roles: [row('super_admin')] }).step).toBe('enrol');
    expect(gate({ session: session('aal1'), factors: [{ ...totp, status: 'unverified' }], roles: null }).step).toBe('enrol');
  });
  it('aal1 with a verified TOTP → verify that factor', () => {
    expect(gate({ session: session('aal1'), factors: [totp], roles: [row('super_admin')] })).toEqual({ step: 'verify', factorId: 'f1' });
  });
  it('roles in JWT user_metadata do not count — only user_roles rows', () => {
    const s = session('aal2', { user_metadata: { role: 'super_admin' }, app_metadata: { role: 'super_admin' } });
    expect(gate({ session: s, factors: [totp], roles: [] })).toEqual({ step: 'no_role' });
    expect(gate({ session: s, factors: [totp], roles: null })).toEqual({ step: 'no_role' });
  });
  it('aal2 with a role → ready, using the active role when she holds it', () => {
    const g = gate({ session: session('aal2'), factors: [totp], roles: [row('responder', 'vsp'), row('auditor')], active: 'auditor' });
    expect(g.step).toBe('ready');
    if (g.step === 'ready') expect(g.user.role).toBe('auditor');
  });
});

describe('incident rows', () => {
  it('keeps an incident without a location fix off the map instead of inventing one', () => {
    expect(mapIncident({ id: 'i1', status: 'new', kind: 'safety', district: 'vsp' }, [])).toBeNull();
    const i = mapIncident({ id: 'i2', status: 'new', kind: 'last-gasp', district: 'vsp', demo: false, created_at: '2026-11-26T10:00:00Z' },
      [{ lat: 17.7, lng: 83.3, acc: 9, at: '2026-11-26T10:01:00Z' }, { lat: 17.71, lng: 83.31, acc: 5, at: '2026-11-26T10:00:30Z' }])!;
    expect(i).toMatchObject({ district: 'Visakhapatnam', kind: 'safety', demo: false });
    expect(i.trail.map((p) => p.acc)).toEqual([5, 9]); // oldest first
  });
});
