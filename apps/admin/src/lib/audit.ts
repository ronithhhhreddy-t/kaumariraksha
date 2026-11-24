// Append-only, hash-chained audit log. Each row stores the SHA-256 of (previous hash + canonical row), so
// deleting or editing any row breaks the chain — verifyChain() finds the first broken row. The database
// version (server/supabase/migrations/0003_audit.sql) computes the same chain in a trigger and has
// insert-only policies (no UPDATE / DELETE).
import { crypto as C, pack } from '@mother/core';

export interface AuditRow { seq: number; at: string; actor: string; role: string; action: string; target: string; reason: string | null; ip: string; prev: string; hash: string }

export const GENESIS = '0'.repeat(64);
export function rowHash(prev: string, r: Omit<AuditRow, 'hash' | 'prev'>): string {
  return C.sha256Hex(prev + pack.canonicalJSON(r));
}
export function append(log: AuditRow[], r: Omit<AuditRow, 'hash' | 'prev' | 'seq' | 'at'> & { at?: string }): AuditRow[] {
  const prev = log.at(-1)?.hash ?? GENESIS;
  const base = { seq: log.length + 1, at: r.at ?? new Date().toISOString(), actor: r.actor, role: r.role, action: r.action, target: r.target, reason: r.reason ?? null, ip: r.ip };
  return [...log, { ...base, prev, hash: rowHash(prev, base) }];
}
export function verifyChain(log: AuditRow[]): { ok: true } | { ok: false; brokenAt: number } {
  let prev = GENESIS;
  for (const r of log) {
    const { hash, prev: p, ...rest } = r;
    if (p !== prev || rowHash(prev, rest) !== hash) return { ok: false, brokenAt: r.seq };
    prev = hash;
  }
  return { ok: true };
}
