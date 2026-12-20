import { describe, it, expect } from 'vitest';
import { append, verifyChain, type AuditRow } from './audit';
import { kAnonGrid } from './kanon';
import { approve, canPublish, type ChangeRequest } from './approvals';
import { can, inScope, type User } from './rbac';
import { buildPack, signPackDemo, DEMO_KEYS } from './packs';
import { pack } from '@mother/core';

describe('audit hash chain', () => {
  const log = [1, 2, 3].reduce<AuditRow[]>((l, i) => append(l, { actor: 'u' + i, role: 'responder', action: 'view', target: 'incident:' + i, reason: 'response', ip: '10.0.0.1' }), []);
  it('verifies an untouched chain', () => expect(verifyChain(log)).toEqual({ ok: true }));
  it('detects an edited row', () => { const t = structuredClone(log); t[1].target = 'incident:999'; expect(verifyChain(t)).toEqual({ ok: false, brokenAt: 2 }); });
  it('detects a deleted row', () => expect(verifyChain([log[0], log[2]])).toEqual({ ok: false, brokenAt: 3 }));
});

describe('k-anonymity', () => {
  it('drops cells with fewer than k points and rounds counts', () => {
    const pts = [...Array.from({ length: 7 }, () => ({ lat: 17.7001, lng: 83.3001 })), { lat: 17.9, lng: 83.9 }];
    const cells = kAnonGrid(pts, { k: 5 });
    expect(cells).toHaveLength(1);
    expect(cells[0].count % 5).toBe(0);
  });
});

describe('two-person approval', () => {
  const cr: ChangeRequest = { id: 'c1', kind: 'helpline', target: 'helpline:181', before: '181', after: '1810', requestedBy: 'editor', approvals: [], status: 'pending' };
  it('an edited helpline cannot publish with one approval', () => {
    const one = approve(cr, 'a1') as ChangeRequest;
    expect(canPublish(one)).toBe(false);
    expect(canPublish(approve(one, 'a2') as ChangeRequest)).toBe(true);
  });
  it('nobody approves their own change', () => expect(approve(cr, 'editor')).toEqual({ error: 'You cannot approve your own change' }));
});

describe('RBAC', () => {
  const u: User = { id: 'r', name: 'R', email: '', role: 'responder', district: 'Visakhapatnam', mfa: true };
  it('responders cannot edit content or see other districts', () => {
    expect(can('responder', 'content.edit')).toBe(false);
    expect(inScope(u, 'Anakapalli')).toBe(false);
    expect(inScope(u, 'Visakhapatnam')).toBe(true);
  });
  it('analysts get insights only', () => { expect(can('analyst', 'insights.view')).toBe(true); expect(can('analyst', 'incidents.view')).toBe(false); });
});

describe('content packs', () => {
  it('a signed pack verifies; a tampered pack is rejected; rollback works', () => {
    const p = signPackDemo(buildPack({ helplines: [{ number: '181', name: { en: 'Women Helpline', te: 'మహిళా', hi: 'महिला' } }] }, '1.0.1', 'stable'));
    expect(pack.verifyPack(p, DEMO_KEYS, '1.0.0')).toEqual({ ok: true });
    const bad = structuredClone(p); (bad.files.helplines as { number: string }[])[0].number = '9999';
    expect(pack.verifyPack(bad, DEMO_KEYS).ok).toBe(false);
    const rb = signPackDemo(buildPack({ helplines: [] }, '1.0.0', 'stable', { rollback: true, supersedes: '1.0.1' }));
    expect(pack.verifyPack(rb, DEMO_KEYS, '1.0.1')).toEqual({ ok: true });
  });
});

describe('safety report notes are masked on screen', () => {
  it('hides phone numbers, e-mails and plates', async () => {
    const { maskNote } = await import('../pages/reports');
    expect(maskNote('call 98480 12345 or a@b.in, car AP 31 TX 1234')).toBe('call [phone] or [e-mail], car [plate]');
    expect(maskNote('Street light out')).toBe('Street light out');
  });
});
