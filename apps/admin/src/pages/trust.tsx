// Help points & verification (A5), content review (A6), signed content packs (A6.4–6), bulletins (A7).
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { pack, data } from '@mother/core';
import { useDB, set, audit, type HelpPoint, type ContentItem } from '../lib/db';
import { can, inScope } from '../lib/rbac';
import { approve, canPublish, approversNeeded, type ChangeRequest, type CriticalKind } from '../lib/approvals';
import { buildPack, signPackDemo, DEMO_KEYS } from '../lib/packs';
import { Badge, DataTable, Verify, Diff, useMemoCols } from '../components/ui';

const hpSchema = z.object({ name: z.string().min(3), type: z.enum(['osc', 'police', 'phc', 'shelter', 'anganwadi', 'checkpost', 'relief']), phone: z.string().regex(/^(\+91\d{10}|\d{3,5}|)$/, 'E.164 (+91…) or a short code'), lat: z.coerce.number().min(16).max(19.5), lng: z.coerce.number().min(81).max(85), staffed24x7: z.boolean() });

export function HelpPoints() {
  const u = useDB((d) => d.user)!;
  const rows = useDB((d) => d.helpPoints).filter((p) => inScope(u, p.district));
  const changes = useDB((d) => d.changes);
  const [sel, setSel] = useState<HelpPoint | null>(null);
  const { register, handleSubmit, formState: { errors }, reset } = useForm({ defaultValues: { name: '', type: 'police', phone: '', lat: 17.72, lng: 83.3, staffed24x7: false } });
  const cols = useMemoCols<HelpPoint>(() => [
    { header: 'Name', accessorFn: (r) => r.name.en },
    { header: 'Type', accessorKey: 'type' },
    { header: 'District', accessorKey: 'district' },
    { header: '24×7', accessorKey: 'staffed24x7', cell: (c) => (c.getValue() ? <Badge tone="info">staffed</Badge> : '—') },
    { header: 'Status', accessorKey: 'verified', cell: (c) => <Verify v={c.getValue() as boolean | string} on={c.row.original.verified_on} /> },
    { header: 'Method', accessorKey: 'method' },
    { header: 'Re-check', accessorKey: 'nextCheck' },
  ]);
  const add = handleSubmit((v) => {
    const parsed = hpSchema.safeParse(v);
    if (!parsed.success) return alert(parsed.error.issues.map((i) => `${i.path}: ${i.message}`).join('\n'));
    const p = parsed.data;
    const id = `hp-${Date.now()}`;
    const kind: CriticalKind = p.staffed24x7 ? 'staffed_24x7' : p.phone ? 'helppoint_phone' : 'normal';
    if (kind === 'normal') { set((d) => ({ helpPoints: [...d.helpPoints, { id, type: p.type, name: { en: p.name }, lat: p.lat, lng: p.lng, district: u.district ?? 'Visakhapatnam', phone: p.phone, staffed24x7: false, verified: false, verified_on: null, method: 'not verified', nextCheck: '', source: `added by ${u.name}` }] })); audit('helppoint.create', id); }
    else { set((d) => ({ changes: [...d.changes, { id: `CR-${d.changes.length + 18}`, kind, target: `helppoint:${id}`, before: null, after: p, requestedBy: u.id, approvals: [], status: 'pending' }] })); audit('change.request', `helppoint:${id}`, `${kind} needs approval`); }
    reset();
  });
  const verify = (p: HelpPoint, method: string) => { audit('helppoint.verify', p.id, method); set((d) => ({ helpPoints: d.helpPoints.map((x) => (x.id === p.id ? { ...x, verified: true, verified_on: new Date().toISOString().slice(0, 10), method, nextCheck: new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10) } : x)) })); setSel(null); };
  return (
    <div className="page">
      <h1 className="h1">Help points & safe spaces</h1>
      <DataTable name="help-points" data={rows} columns={cols} onRow={setSel} />
      {sel ? (
        <div className="panel"><div className="row"><h2 style={{ margin: 0 }}>{sel.name.en}</h2><span style={{ flex: 1 }} /><button className="btn ghost" onClick={() => setSel(null)}>Close</button></div>
          <Verify v={sel.verified} on={sel.verified_on} /><span className="muted">Source: {sel.source}</span><span>{sel.lat.toFixed(4)}, {sel.lng.toFixed(4)} · {sel.type} · {sel.district}</span>
          {can(u.role, 'helppoints.verify') ? <div className="row">{['official list', 'phone call', 'field visit'].map((m) => <button key={m} className="btn soft" onClick={() => verify(sel, m)}>Verified by {m}</button>)}</div> : <span className="muted">Your role cannot verify.</span>}
          <span className="muted">Field view: open the pin, call the number, take a photo, confirm hours. Proof attachments go to Storage (not connected in demo).</span>
        </div>
      ) : null}
      {can(u.role, 'helppoints.edit') ? (
        <form className="card" onSubmit={add}>
          <b>Add help point</b>
          <div className="row"><input className="field" placeholder="Name" {...register('name')} /><select {...register('type')}>{['osc', 'police', 'phc', 'shelter', 'anganwadi', 'checkpost', 'relief'].map((t) => <option key={t}>{t}</option>)}</select><input className="field" placeholder="Phone (+91…)" {...register('phone')} /><input className="field" type="number" step="any" {...register('lat')} /><input className="field" type="number" step="any" {...register('lng')} /><label><input type="checkbox" {...register('staffed24x7')} /> staffed 24×7</label></div>
          {Object.keys(errors).length ? <span className="muted">Check the fields.</span> : null}
          <button className="btn" type="submit">Save (24×7 or phone → needs a second approver)</button>
        </form>
      ) : null}
      <Approvals list={changes} />
      <div className="card"><b>Bulk import (CSV / GeoJSON)</b><span className="muted">Preview, validation and a diff before saving — the same Zod schema as the form. File upload is disabled in demo.</span></div>
    </div>
  );
}

function Approvals({ list }: { list: ChangeRequest[] }) {
  const u = useDB((d) => d.user)!;
  const act = (cr: ChangeRequest) => {
    const r = approve(cr, u.id);
    if ('error' in r) return alert(r.error);
    audit('change.approve', cr.id, `${r.approvals.length}/${approversNeeded(cr.kind)} approvals`);
    set((d) => ({ changes: d.changes.map((x) => (x.id === cr.id ? r : x)) }));
  };
  return (
    <div className="card">
      <b>Two-person approvals</b>
      {list.map((cr) => (
        <div key={cr.id} className="row">
          <Badge tone={canPublish(cr) ? 'ok' : 'warn'}>{cr.id}</Badge><span>{cr.kind} · {cr.target}</span><span className="muted">requested by {cr.requestedBy} · {cr.approvals.length}/{approversNeeded(cr.kind)} approvals</span>
          <button className="btn soft" onClick={() => act(cr)} disabled={canPublish(cr)}>Approve as {u.name}</button>
          {canPublish(cr) ? <Badge tone="ok">ready to publish</Badge> : null}
        </div>
      ))}
      <span className="muted">Helplines and emergency numbers need two approvers other than the requester; other safety-critical edits need one. Nobody approves their own change.</span>
    </div>
  );
}

export function Content() {
  const u = useDB((d) => d.user)!;
  const items = useDB((d) => d.content);
  const [sel, setSel] = useState<ContentItem | null>(null);
  const cols = useMemoCols<ContentItem>(() => [
    { header: 'Item', accessorKey: 'title' }, { header: 'Type', accessorKey: 'type' },
    { header: 'Status', accessorKey: 'status', cell: (c) => <Badge tone={c.getValue() === 'published' ? 'ok' : c.getValue() === 'in_review' ? 'warn' : 'info'}>{String(c.getValue())}</Badge> },
    { header: 'Reviewer needed', accessorKey: 'specialty' }, { header: 'v', accessorKey: 'version' },
    { header: 'te / hi', accessorFn: (r) => `${r.translations.te ? '✓' : '✗'} / ${r.translations.hi ? '✓' : '✗'}` },
    { header: 'Source', accessorKey: 'source', cell: (c) => <span className="muted">{String(c.getValue()).slice(0, 40)}</span> },
  ]);
  const review = (c: ContentItem, ok: boolean) => {
    if (u.role !== 'reviewer' && u.role !== 'super_admin') return alert('Only reviewers can review');
    if (u.role === 'reviewer' && c.specialty && u.specialty !== c.specialty) return alert(`Needs a ${c.specialty} reviewer`);
    audit(ok ? 'content.approve' : 'content.reject', c.id);
    set((d) => ({ content: d.content.map((x) => (x.id === c.id ? { ...x, status: ok ? 'approved' : 'draft', reviews: [...x.reviews, { by: u.id, at: new Date().toISOString().slice(0, 10), ok, note: '' }], needsReview: !ok } : x)) }));
    setSel(null);
  };
  return (
    <div className="page">
      <h1 className="h1">Content & review</h1>
      <DataTable name="content" data={items} columns={cols} onRow={setSel} />
      {sel ? (
        <div className="panel"><div className="row"><h2 style={{ margin: 0 }}>{sel.title}</h2><span style={{ flex: 1 }} /><button className="btn ghost" onClick={() => setSel(null)}>Close</button></div>
          <Badge tone={sel.needsReview ? 'warn' : 'ok'}>{sel.needsReview ? 'needs professional review — apps show this flag' : 'reviewed'}</Badge>
          <b>Changes since the last version</b><Diff before={sel.previous} after={sel.body} />
          <span className="muted">Source: {sel.source} · verified {sel.verified_on ?? '—'}</span>
          {sel.reviews.map((r, i) => <span key={i}>{r.at} · {r.by}: {r.ok ? 'approved' : 'changes requested'}</span>)}
          {can(u.role, 'content.review') ? <div className="row"><button className="btn" onClick={() => review(sel, true)}>Approve</button><button className="btn ghost" onClick={() => review(sel, false)}>Request changes</button></div> : <span className="muted">Content is rendered as plain text only (no HTML) — XSS-safe.</span>}
        </div>
      ) : null}
      <div className="card"><b>Scheme research queue</b>{(data.SCHEME_RESEARCH_QUEUE as { id: string; name: string; where: string; status: string }[]).map((s) => <span key={s.id}>{s.name} · <span className="muted">{s.where}</span> <Badge>{s.status}</Badge></span>)}</div>
    </div>
  );
}

export function Packs() {
  const u = useDB((d) => d.user)!;
  const packs = useDB((d) => d.packs);
  const changes = useDB((d) => d.changes);
  const [result, setResult] = useState<string | null>(null);
  const files = { helplines: data.HELPLINES as unknown[], schemes: (data.SCHEMES as unknown as { id: string; link: string; verified_on: string }[]).map(({ id, link, verified_on }) => ({ id, link, verified_on })) };
  const problems = pack.packChecks(files);
  const pendingCritical = changes.filter((c) => !canPublish(c));
  const publish = (channel: 'demo' | 'beta' | 'stable') => {
    if (!can(u.role, 'packs.publish')) return alert('Only publishers can publish');
    if (problems.length) return alert(problems.join('\n'));
    const version = `2026.11.${packs.length + 1}`;
    const signed = signPackDemo(buildPack(files as Record<string, unknown[]>, version, channel));
    const ok = pack.verifyPack(signed, DEMO_KEYS, packs.at(-1)?.version);
    audit('pack.publish', version, `channel ${channel}, signature ${ok.ok ? 'valid' : 'INVALID'}`);
    set((d) => ({ packs: [...d.packs, { version, channel, createdAt: new Date().toISOString().slice(0, 10), items: Object.values(files).reduce((a, f) => a + f.length, 0), rollout: channel === 'stable' ? 10 : 100, signedBy: 'demo-2026' }] }));
    setResult(`Signed ${version} (Ed25519, key demo-2026). Manifest hash checks: ${ok.ok ? 'pass' : ok.reason}.`);
  };
  const tamperTest = () => {
    const s = signPackDemo(buildPack({ helplines: [{ number: '181', name: { en: 'Women Helpline', te: 'మహిళా', hi: 'महिला' } }] }, '9.0.0', 'demo'));
    (s.files.helplines as { number: string }[])[0].number = '1800-FAKE';
    const r = pack.verifyPack(s, DEMO_KEYS);
    setResult(`Tampered pack → app verification: ${r.ok ? 'accepted (BUG)' : `rejected (${r.reason})`}`);
  };
  const rollback = () => {
    const prev = packs.at(-2);
    if (!prev) return;
    audit('pack.rollback', prev.version, 'one-click signed rollback');
    set((d) => ({ packs: [...d.packs, { ...prev, version: `${prev.version}-rb`, createdAt: new Date().toISOString().slice(0, 10), rollback: true }] }));
    setResult(`Signed rollback to ${prev.version} published.`);
  };
  return (
    <div className="page">
      <h1 className="h1">Content packs</h1>
      <div className="card"><b>Automated checks</b>{problems.length ? problems.map((p) => <Badge key={p} tone="bad">{p}</Badge>) : <Badge tone="ok">schema · E.164 / short codes · official links · dates · translations — pass</Badge>}
        {pendingCritical.length ? <Badge tone="warn">{pendingCritical.length} safety-critical change(s) waiting for approval — not included</Badge> : null}</div>
      <div className="row"><button className="btn" onClick={() => publish('beta')}>Build + sign → beta</button><button className="btn soft" onClick={() => publish('stable')}>Build + sign → stable (10 % rollout)</button><button className="btn ghost" onClick={rollback}>Roll back</button><button className="btn ghost" onClick={tamperTest}>Test: tampered pack</button></div>
      {result ? <div className="card">{result}</div> : null}
      <div className="card"><b>Releases</b>{packs.slice().reverse().map((p) => <span key={p.version}>{p.version} · {p.channel} · {p.items} items · rollout {p.rollout}% · signed {p.signedBy}{p.rollback ? ' · rollback' : ''}</span>)}</div>
      <span className="muted">Demo signs with a labelled demo key. Production signs only in the publish-pack Edge Function (key ceremony, two key holders — docs/SECURITY.md).</span>
    </div>
  );
}

export function Bulletins() {
  const u = useDB((d) => d.user)!;
  const list = useDB((d) => d.bulletins);
  const [title, setTitle] = useState('');
  const [sev, setSev] = useState<'yellow' | 'orange' | 'red'>('orange');
  const create = () => {
    if (!title.trim()) return;
    const id = `B-${list.length + 1}`;
    audit('bulletin.create', id, sev);
    set((d) => ({ bulletins: [...d.bulletins, { id, district: u.district ?? 'Visakhapatnam', title, severity: sev, startsAt: new Date().toISOString().slice(0, 10), endsAt: '', approvals: [u.id], createdBy: u.id, status: sev === 'red' ? 'draft' : 'live', source: 'entered manually — IMD / APSDMA feed not connected' }] }));
    setTitle('');
  };
  const approveRed = (id: string) => set((d) => ({ bulletins: d.bulletins.map((b) => (b.id === id && b.createdBy !== u.id && !b.approvals.includes(u.id) ? (audit('bulletin.approve_red', id), { ...b, approvals: [...b.approvals, u.id], status: 'live' as const }) : b)) }));
  return (
    <div className="page">
      <h1 className="h1">Alerts & bulletins</h1>
      {can(u.role, 'bulletins.edit') ? <div className="card"><div className="row"><input className="field" style={{ flex: 1 }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Bulletin (te / hi / en)" /><select value={sev} onChange={(e) => setSev(e.target.value as never)}><option>yellow</option><option>orange</option><option>red</option></select><button className="btn" onClick={create}>Create</button></div><span className="muted">Red alerts need a second approver. Delivery: in-app banner + push; no SMS blasts without a DLT-registered template.</span></div> : null}
      {list.map((b) => <div key={b.id} className="card"><div className="row"><Badge tone={b.severity === 'red' ? 'bad' : 'warn'}>{b.severity}</Badge><b>{b.title}</b><Badge>{b.status}</Badge></div><span className="muted">{b.district} · {b.source}</span>{b.status === 'draft' && b.severity === 'red' ? <button className="btn soft" onClick={() => approveRed(b.id)}>Approve red alert (second person)</button> : null}</div>)}
    </div>
  );
}
