// Community safety reports: the moderation queue behind the app's safety zones and nearby alerts.
// A report counts in the app only after a district admin approves it here. Approving is a judgement about the report
// (is it plausible, is it about a place and not a person); it never labels a neighbourhood by itself.
import { useEffect, useState } from 'react';
import { ENV, backendConnected, audit, useDB } from '../lib/db';
import { loadSafetyReports, moderateSafetyReport, type SafetyReportRow } from '../lib/remote';
import { Badge } from '../components/ui';

const KIND: Record<string, string> = {
  well_lit: 'Well lit', poorly_lit: 'Poorly lit', crowded: 'Crowded', isolated: 'Isolated', police_presence: 'Police presence',
  harassment_seen: 'Harassment seen', unsafe_road: 'Unsafe road',
};
/** phone numbers, e-mails and vehicle plates are masked on screen: a report is about a place, not a person */
export const maskNote = (t: string) => t
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail]')
  .replace(/(\+?\d[\d\s-]{8,}\d)/g, '[phone]')
  .replace(/\b[A-Z]{2}\s?\d{1,2}\s?[A-Z]{0,3}\s?\d{3,4}\b/gi, '[plate]');
const rounded = (n: number) => n.toFixed(3); // ≈ 100 m

export function SafetyReports() {
  const demo = useDB((d) => d.reports);
  const [filter, setFilter] = useState<SafetyReportRow['status'] | 'all'>('pending');
  const [rows, setRows] = useState<SafetyReportRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [local, setLocal] = useState<Record<string, SafetyReportRow['status']>>({});
  const refresh = () => {
    setErr(null);
    if (!backendConnected) {
      const all: SafetyReportRow[] = demo.map((r, i) => ({ id: r.id, kind: r.category, note: i % 3 ? '' : 'Street light out near the bus stop', lat: r.lat, lng: r.lng, district: 'Visakhapatnam (demo)', status: local[r.id] ?? r.status, createdAt: new Date(Date.now() - i * 3_600_000).toISOString().slice(0, 16).replace('T', ' ') }));
      setRows(filter === 'all' ? all : all.filter((r) => r.status === filter));
      return;
    }
    loadSafetyReports(filter).then(setRows).catch((e) => setErr(String(e?.message ?? e)));
  };
  useEffect(refresh, [filter, demo, local]);
  const act = async (r: SafetyReportRow, status: 'approved' | 'hidden') => {
    setBusy(r.id);
    try {
      if (backendConnected) await moderateSafetyReport(r.id, status);
      else setLocal((m) => ({ ...m, [r.id]: status }));
      await audit(`report.${status === 'approved' ? 'approve' : 'hide'}`, r.id);
      if (backendConnected) refresh();
    } catch (e) { setErr(String((e as Error).message)); } finally { setBusy(null); }
  };
  const count = (st: SafetyReportRow['status']) => demo.filter((r) => (local[r.id] ?? r.status) === st).length;
  return (
    <div className="page">
      <h1>Safety reports</h1>
      <p className="muted">Reports people filed about a place (lighting, isolation, harassment seen). Only <b>approved</b> reports count in the app's safety zones and nearby alerts; a zone is rated HIGHER RISK only from approved reports. Approve a report when it is about a place and plausible; hide it when it names or describes a person, is abusive, or is clearly wrong. Every decision is written to the audit log.{ENV === 'demo' ? ' Demo environment: synthetic reports.' : ''}</p>
      <div style={{ display: 'flex', gap: 8, margin: '8px 0' }} role="tablist" aria-label="Status">
        {(['pending', 'approved', 'hidden', 'all'] as const).map((f) => (
          <button key={f} role="tab" aria-selected={filter === f} className={`btn small ${filter === f ? '' : 'ghost'}`} onClick={() => setFilter(f)}>
            {f[0].toUpperCase() + f.slice(1)}{!backendConnected && f !== 'all' ? ` (${count(f)})` : ''}
          </button>
        ))}
      </div>
      {err ? <div className="banner bad">{err}</div> : null}
      {rows && !rows.length ? <p className="muted">Nothing here.</p> : null}
      {rows?.length ? (
        <table className="table">
          <thead><tr><th>Filed</th><th>Kind</th><th>Note</th><th>Place (≈ 100 m)</th><th>District</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.createdAt}</td>
                <td>{KIND[r.kind] ?? r.kind}</td>
                <td>{r.note ? maskNote(r.note) : <span className="muted">—</span>}</td>
                <td><a href={`https://www.openstreetmap.org/?mlat=${rounded(r.lat)}&mlon=${rounded(r.lng)}#map=16/${rounded(r.lat)}/${rounded(r.lng)}`} target="_blank" rel="noopener noreferrer">{rounded(r.lat)}, {rounded(r.lng)}</a></td>
                <td>{r.district}</td>
                <td><Badge tone={r.status === 'approved' ? 'ok' : r.status === 'hidden' ? undefined : 'warn'}>{r.status}</Badge></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {r.status !== 'approved' ? <button className="btn small" disabled={busy === r.id} onClick={() => void act(r, 'approved')}>Approve</button> : null}{' '}
                  {r.status !== 'hidden' ? <button className="btn small ghost" disabled={busy === r.id} onClick={() => void act(r, 'hidden')}>Hide</button> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
