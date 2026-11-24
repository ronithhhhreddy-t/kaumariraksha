// ASHA dashboard (A8), child safety & moderation (A10), insights (A9), AI models / releases / support /
// privacy requests (A11), users & roles (A2), audit log (A1), settings.
import { useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { useDB, set, audit, USERS, ENV } from '../lib/db';
import { can, ROLE_LABEL, PERMS, type Role } from '../lib/rbac';
import { verifyChain } from '../lib/audit';
import { kAnonGrid } from '../lib/kanon';
import { Badge, DataTable, useMemoCols } from '../components/ui';
import report from '../../../../ml/text/out/report.json';
import kws from '../../../../ml/kws/out/eval.json';

export function Asha() {
  const u = useDB((d) => d.user)!;
  const mothers = useDB((d) => d.mothers).filter((m) => (u.role === 'asha_worker' ? m.ashaId === u.id : true));
  const tasks = useDB((d) => d.tasks).filter((t) => (u.role === 'asha_worker' ? t.ashaId === u.id : true));
  if (!can(u.role, 'asha.own')) return <div className="page"><h1 className="h1">ASHA</h1><p className="muted">For ASHA workers and supervisors only.</p></div>;
  return (
    <div className="page" style={{ fontSize: 16 }}>
      <h1 className="h1">{u.role === 'asha_worker' ? 'నా తల్లులు · My mothers' : 'Sector view'}</h1>
      <span className="muted">Only mothers who turned on “share my status with my ASHA” appear. If she withdraws consent, she disappears from this list.</span>
      <div className="card"><b>Tasks</b>{tasks.map((t) => <div key={t.id} className="row"><Badge tone={t.kind === 'visit' ? 'bad' : t.kind === 'manasu' ? 'info' : 'warn'}>{t.kind}</Badge><span style={{ flex: 1 }}>{t.note}</span><span className="muted">due {t.due}</span><button className="btn soft" disabled={t.status === 'done'} onClick={() => { audit('asha.task_done', t.id); set((d) => ({ tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, status: 'done' } : x)) })); }}>{t.status === 'done' ? 'Done' : 'Mark done'}</button></div>)}</div>
      {mothers.map((m) => (
        <div key={m.id} className="card">
          <div className="row"><b>{m.name}</b><span className="muted">{m.village}</span>{m.lastDanger?.result === 'red' ? <Badge tone="bad">danger sign {m.lastDanger.at}</Badge> : null}{m.followUp ? <Badge tone="info">follow-up suggested</Badge> : null}</div>
          <span>{m.dueDate ? `Due date ${m.dueDate}` : `Child ${m.childAgeMonths} months`} · next vaccine {m.nextVaccine} on {m.nextVaccineDue}{m.overdue ? ' · OVERDUE' : ''}</span>
          {m.docsPending.length ? <span className="muted">Documents pending: {m.docsPending.join(', ')}</span> : null}
        </div>
      ))}
      <span className="muted">Never a diagnosis — always the MCP-card guidance and 108. Manasu answers are never shown, only “follow-up suggested”.</span>
    </div>
  );
}

export function ChildSafety() {
  const u = useDB((d) => d.user)!;
  const scans = useDB((d) => d.qrScans);
  const reports = useDB((d) => d.reports);
  const pending = reports.filter((r) => r.status === 'pending');
  return (
    <div className="page">
      <h1 className="h1">Child safety & moderation</h1>
      {can(u.role, 'child.view') ? <div className="card"><b>Lost-child QR scans</b>{scans.map((s) => <div key={s.id} className="row"><Badge tone="warn">{new Date(s.at).toLocaleTimeString('en-IN')}</Badge><span>{s.area}</span><Badge tone={s.parentNotified ? 'ok' : 'bad'}>parent {s.parentNotified ? 'notified' : 'not reached'}</Badge><button className="btn soft" onClick={() => { navigator.clipboard.writeText(`Lost child QR scan ${s.id} near ${s.area}. Parent notified: ${s.parentNotified}.`); audit('child.escalate_1098', s.id, 'formatted for 1098'); }}>Copy for 1098</button></div>)}<span className="muted">The QR holds only a random token — no child data beyond what the parent added.</span></div> : null}
      {can(u.role, 'moderation') ? <div className="card"><b>Crowd reports to moderate ({pending.length})</b>{pending.slice(0, 8).map((r) => <div key={r.id} className="row"><span>{r.category}</span><span className="muted">trust {r.trust.toFixed(1)}</span><button className="btn soft" onClick={() => { audit('report.approve', r.id); set((d) => ({ reports: d.reports.map((x) => (x.id === r.id ? { ...x, status: 'approved' } : x)) })); }}>Approve</button><button className="btn ghost" onClick={() => { const why = prompt('Reason for hiding (names, phone numbers, photos of people, abuse)'); if (why) { audit('report.hide', r.id, why); set((d) => ({ reports: d.reports.map((x) => (x.id === r.id ? { ...x, status: 'hidden' } : x)) })); } }}>Hide…</button></div>)}<span className="muted">Anti-spam: 2+ users within 300 m, 5 reports per day per device, trust score.</span></div> : null}
    </div>
  );
}

export function Insights() {
  const u = useDB((d) => d.user)!;
  const reports = useDB((d) => d.reports);
  if (!can(u.role, 'insights.view')) return <div className="page"><h1 className="h1">Insights</h1><p className="muted">Not available for your role.</p></div>;
  const cells = kAnonGrid(reports, { k: 5, cellDeg: 0.01 });
  const byCat = Object.entries(reports.reduce<Record<string, number>>((a, r) => ({ ...a, [r.category]: (a[r.category] ?? 0) + 1 }), {})).map(([k, n]) => ({ k, n: Math.round(n / 5) * 5 }));
  return (
    <div className="page">
      <h1 className="h1">Insights (anonymised)</h1>
      <div className="grid"><div className="card"><span className="muted">Hotspot cells (k ≥ 5)</span><span className="big">{cells.length}</span></div><div className="card"><span className="muted">Median SMS queue wait on ghat roads (demo)</span><span className="big">4.2<span className="muted" style={{ fontSize: 18 }}> min</span></span></div><div className="card"><span className="muted">Channel that worked first (demo)</span><span>SMS 61% · data 34% · watch 5%</span></div></div>
      <div className="card" style={{ height: 260 }}><b>Reports by category (rounded to 5)</b><ResponsiveContainer><BarChart data={byCat}><XAxis dataKey="k" fontSize={11} /><YAxis fontSize={11} /><Tooltip /><Bar dataKey="n" fill="#e5254f" /></BarChart></ResponsiveContainer></div>
      <button className="btn ghost" onClick={() => { audit('insights.export', 'hotspots', 'watermarked'); const blob = new Blob([`Exported by ${u.name} at ${new Date().toISOString()}\n` + cells.map((c) => `${c.lat},${c.lng},${c.count}`).join('\n')], { type: 'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hotspots.csv'; a.click(); }}>Export (watermarked, audited)</button>
    </div>
  );
}

export function Models() {
  const r = report as unknown as Record<string, { accuracy?: number; testRecall?: number; system?: Record<string, number> }>;
  const k = kws as unknown as { validationAccuracy: number; keywordRecallByCondition: Record<string, number>; falseAcceptRateOnNegativeClips: number };
  const rows = [
    { name: 'MotherKWS (keyword spotting)', v: '1.0', size: '17 KB + Apple feature print', metric: `val ${Math.round(k.validationAccuracy * 100)}% · recall clean ${Math.round(k.keywordRecallByCondition.clean * 100)}% · FA ${Math.round(k.falseAcceptRateOnNegativeClips * 100)}%/clip`, status: 'below target', ch: 'stable' },
    { name: 'Distress sound (Apple SoundAnalysis v1 + mapping)', v: 'OS', size: 'built in', metric: 'not separately evaluated', status: 'OS model', ch: 'stable' },
    { name: 'Scam classifier', v: '1.0.0', size: '88 KB', metric: `held-out ${Math.round((r.scam.accuracy ?? 0) * 100)}% · system detect ${Math.round((r.scam.system?.scamDetectedRate ?? 0) * 100)}%`, status: 'below target', ch: 'beta' },
    { name: 'Danger-sign parser', v: '1.0.0', size: '230 KB', metric: `system red-card recall ${Math.round((r.danger.system?.redCardRecall ?? 0) * 100)}%`, status: 'meets recall target', ch: 'stable' },
    { name: 'Sakhi intent', v: '1.0.0', size: '132 KB', metric: `system ${Math.round((r.intent.system?.accuracy ?? 0) * 100)}%`, status: 'below target', ch: 'beta' },
    { name: 'Sakhi LLM (LoRA)', v: '—', size: '—', metric: 'not trained (needs GPU)', status: 'not shipped', ch: '—' },
  ];
  return (
    <div className="page">
      <h1 className="h1">AI models</h1>
      <div className="card"><table><thead><tr><th>Model</th><th>Version</th><th>Size</th><th>Evaluation</th><th>Status</th><th>Channel</th></tr></thead><tbody>{rows.map((m) => <tr key={m.name}><td>{m.name}</td><td>{m.v}</td><td>{m.size}</td><td>{m.metric}</td><td><Badge tone={m.status.startsWith('meets') || m.status === 'OS model' ? 'ok' : 'warn'}>{m.status}</Badge></td><td>{m.ch}</td></tr>)}</tbody></table></div>
      <span className="muted">Model cards: docs/MODEL_CARDS. Monitoring uses opt-in anonymous telemetry only (not connected in demo). Models ship inside signed content packs.</span>
    </div>
  );
}

export function Users() {
  const roles = Object.keys(ROLE_LABEL) as Role[];
  const perms = [...new Set(Object.values(PERMS).flat())];
  return (
    <div className="page">
      <h1 className="h1">Users & roles</h1>
      <DataTable name="users" data={USERS} columns={useMemoCols<(typeof USERS)[number]>(() => [{ header: 'Name', accessorKey: 'name' }, { header: 'Role', accessorFn: (r) => ROLE_LABEL[r.role] }, { header: 'District', accessorFn: (r) => r.district ?? 'all' }, { header: 'MFA', accessorFn: (r) => (r.mfa ? 'TOTP ✓' : 'missing') }])} />
      <div className="card" style={{ overflowX: 'auto' }}><b>Permission matrix (enforced by RLS in the database)</b>
        <table><thead><tr><th>Permission</th>{roles.map((r) => <th key={r} style={{ writingMode: 'vertical-rl' }}>{ROLE_LABEL[r]}</th>)}</tr></thead><tbody>{perms.map((p) => <tr key={p}><td>{p}</td>{roles.map((r) => <td key={r}>{PERMS[r].includes(p) ? '●' : ''}</td>)}</tr>)}</tbody></table>
      </div>
      <div className="card"><b>Break-glass access</b><span className="muted">Super admin grants temporary elevated access with a mandatory reason and expiry; another super admin is alerted. Edge Function: break-glass.</span></div>
    </div>
  );
}

export function Audit() {
  const rows = useDB((d) => d.audit);
  const [check, setCheck] = useState<string | null>(null);
  return (
    <div className="page">
      <div className="row"><h1 className="h1">Audit log</h1><span style={{ flex: 1 }} /><button className="btn" onClick={() => { const r = verifyChain(rows); setCheck(r.ok ? `Hash chain verified: ${rows.length} rows intact.` : `Chain BROKEN at row ${r.brokenAt}.`); }}>Verify hash chain</button></div>
      {check ? <div className="card">{check}</div> : null}
      <DataTable name="audit" data={rows.slice().reverse()} pageSize={15} columns={useMemoCols<(typeof rows)[number]>(() => [{ header: '#', accessorKey: 'seq' }, { header: 'Time', accessorKey: 'at' }, { header: 'Actor', accessorKey: 'actor' }, { header: 'Role', accessorKey: 'role' }, { header: 'Action', accessorKey: 'action' }, { header: 'Target', accessorKey: 'target' }, { header: 'Reason', accessorKey: 'reason' }, { header: 'Hash', accessorKey: 'hash', cell: (c) => <code>{String(c.getValue()).slice(0, 12)}…</code> }])} />
    </div>
  );
}

export function Support() {
  const tickets = useDB((d) => d.tickets);
  const privacy = useDB((d) => d.privacy);
  return (
    <div className="page">
      <h1 className="h1">Feedback, support & privacy requests</h1>
      <div className="card"><b>Tickets</b>{tickets.map((t) => <span key={t.id}>{t.id} · {t.category} · {t.app} · {t.text} <Badge>{t.status}</Badge></span>)}<span className="muted">Personal data is never auto-attached.</span></div>
      <div className="card"><b>DPDP Act 2023 requests</b>{privacy.map((p) => <span key={p.id}>{p.id} · {p.kind} · received {p.received} · due {p.due} <Badge tone={p.status === 'done' ? 'ok' : 'warn'}>{p.status}</Badge></span>)}<span className="muted">“What we hold about this user” is generated from server tables only — the vault, journal and recordings are never uploaded.</span></div>
      <div className="card"><b>App releases</b><span>iOS 3.0.0 · minimum 3.0.0 · forced update: off</span><span>Android: planned</span><span>Web PWA 3.0.0</span></div>
    </div>
  );
}

export function Settings() {
  return (
    <div className="page">
      <h1 className="h1">Settings</h1>
      <div className="card"><span>Environment: <Badge tone="warn">{ENV}</Badge></span><span>Incident location trails are deleted 30 days after an incident closes (scheduled job), unless a legal hold applies.</span><span>Responder session timeout 15 min; others 30 min. MFA (TOTP) required for every admin role.</span><span>Escalation timing for responders: unacknowledged after 3 min → alert the district admin.</span></div>
      {ENV === 'demo' ? <button className="btn ghost" onClick={() => location.reload()}>Reset demo data</button> : null}
    </div>
  );
}
