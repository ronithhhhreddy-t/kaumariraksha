// Roles and permissions as DATA (mirrors server/supabase/migrations/0002_rbac.sql, which enforces the same
// rules with Row-Level Security — the UI check here is only for a clean interface, never the real guard).
export type Role = 'super_admin' | 'district_admin' | 'responder' | 'osc_worker' | 'asha_supervisor' | 'asha_worker' | 'verifier' | 'content_editor' | 'reviewer' | 'publisher' | 'analyst' | 'support' | 'auditor';
export type Perm =
  | 'incidents.view' | 'incidents.act' | 'incidents.evidence' | 'map.view' | 'helppoints.edit' | 'helppoints.verify' | 'content.edit' | 'content.review'
  | 'packs.publish' | 'bulletins.edit' | 'bulletins.approve_red' | 'asha.own' | 'asha.sector' | 'child.view' | 'moderation' | 'insights.view'
  | 'models.manage' | 'ai.view' | 'support.tickets' | 'users.manage' | 'audit.view' | 'settings.edit' | 'privacy.requests' | 'breakglass';

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: 'Super admin', district_admin: 'District admin', responder: 'Responder / control room', osc_worker: 'OSC case worker', asha_supervisor: 'ASHA supervisor',
  asha_worker: 'ASHA worker', verifier: 'Verifier', content_editor: 'Content editor', reviewer: 'Reviewer', publisher: 'Publisher', analyst: 'Analyst', support: 'Support', auditor: 'Auditor (read-only)',
};

export const PERMS: Record<Role, Perm[]> = {
  super_admin: ['ai.view', 'incidents.view', 'incidents.act', 'map.view', 'helppoints.edit', 'helppoints.verify', 'content.edit', 'content.review', 'packs.publish', 'bulletins.edit', 'bulletins.approve_red', 'child.view', 'moderation', 'insights.view', 'models.manage', 'support.tickets', 'users.manage', 'audit.view', 'settings.edit', 'privacy.requests', 'breakglass'],
  district_admin: ['map.view', 'helppoints.edit', 'helppoints.verify', 'bulletins.edit', 'bulletins.approve_red', 'insights.view', 'moderation'],
  responder: ['incidents.view', 'incidents.act', 'incidents.evidence', 'map.view', 'child.view'],
  osc_worker: ['incidents.view', 'incidents.act'],
  asha_supervisor: ['asha.sector', 'asha.own'],
  asha_worker: ['asha.own'],
  verifier: ['helppoints.verify', 'map.view'],
  content_editor: ['ai.view', 'content.edit'],
  reviewer: ['ai.view', 'content.review'],
  publisher: ['packs.publish'],
  analyst: ['ai.view', 'insights.view'],
  support: ['support.tickets'],
  auditor: ['ai.view', 'audit.view'],
};
export const can = (role: Role, p: Perm): boolean => PERMS[role].includes(p);

export interface User { id: string; name: string; email: string; role: Role; district: string | null; specialty?: 'legal' | 'clinical' | 'nutrition' | 'language'; mfa: boolean;
  /** staging / production: every role she holds in public.user_roles (district names), for the role switcher */
  grants?: { role: Role; district: string | null; specialty?: 'legal' | 'clinical' | 'nutrition' | 'language' }[] }

/** Row-level district scope: users with a district only see rows of that district. */
export const inScope = (u: User, rowDistrict: string | null | undefined): boolean => !u.district || !rowDistrict || u.district === rowDistrict;

/** Idle timeout: 15 min for responders, 30 min for everyone else. */
export const idleTimeoutMs = (r: Role): number => (r === 'responder' || r === 'osc_worker' ? 15 : 30) * 60_000;
