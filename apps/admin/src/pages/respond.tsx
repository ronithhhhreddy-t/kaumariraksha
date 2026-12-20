// Overview (A2), Live incidents (A3) and Map operations (A4).
import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, BarChart, Bar } from 'recharts';
import { agent, data } from '@mother/core';
import { useDB, audit, updateIncident, type Incident } from '../lib/db';
import { can, inScope } from '../lib/rbac';
import { Badge, DataTable, Ticks, useReasonGate, useMemoCols } from '../components/ui';
import { SosAudio } from '../components/sos-audio';
import { kAnonGrid } from '../lib/kanon';

const mins = (ms: number) => `${Math.max(0, Math.round(ms / 60000))} min`;

export function Overview() {
  const u = useDB((d) => d.user)!;
  const inc = useDB((d) => d.incidents).filter((i) => inScope(u, i.district));
  const hp = useDB((d) => d.helpPoints);
  const content = useDB((d) => d.content);
  const mothers = useDB((d) => d.mothers);
  const auditRows = useDB((d) => d.audit);
  const active = inc.filter((i) => !['resolved', 'false_alarm', 'cancelled'].includes(i.status));
  const verified = hp.filter((p) => p.verified === true).length / Math.max(1, hp.length);
  const series = Array.from({ length: 14 }, (_, i) => ({ d: `${i + 11} Nov`, sos: 2 + ((i * 7) % 5), ack: 1 + ((i * 3) % 4) }));
  return (
    <div className="page">
      <h1 className="h1">Overview</h1>
      <div className="grid">
        {can(u.role, 'incidents.view') ? <div className="card"><span className="muted">Active SOS</span><span className="big">{active.length}</span><Badge tone={active.some((i) => i.status === 'new') ? 'bad' : 'ok'}>{active.filter((i) => i.status === 'new').length} unacknowledged</Badge></div> : null}
        {can(u.role, 'incidents.view') ? <div className="card"><span className="muted">Avg. time to first acknowledgement (today, demo)</span><span className="big">2.4<span className="muted" style={{ fontSize: 18 }}> min</span></span></div> : null}
        <div className="card"><span className="muted">Help points verified</span><span className="big">{Math.round(verified * 100)}%</span><Ticks value={verified} /></div>
        <div className="card"><span className="muted">Content awaiting review</span><span className="big">{content.filter((c) => c.status === 'in_review').length}</span></div>
        {can(u.role, 'asha.own') ? <div className="card"><span className="muted">Mothers with vaccines due this week</span><span className="big">{mothers.filter((m) => m.ashaId === u.id || u.role === 'asha_supervisor').length}</span><Badge tone="bad">{mothers.filter((m) => m.lastDanger?.result === 'red').length} danger-sign alerts (48 h)</Badge></div> : null}
        <div className="card"><span className="muted">System</span><span>Backend: <Badge tone="warn">demo data</Badge></span><span>SMS provider: <Badge>not connected</Badge></span><span>112 / ERSS: <Badge>not connected</Badge></span></div>
      </div>
      <div className="split">
        <div className="card"><b>SOS per day (demo)</b><div style={{ height: 220 }}><ResponsiveContainer><AreaChart data={series}><XAxis dataKey="d" fontSize={11} /><YAxis fontSize={11} /><Tooltip /><Area dataKey="sos" stroke="#e5254f" fill="#e5254f33" /><Area dataKey="ack" stroke="#12a06a" fill="#12a06a22" /></AreaChart></ResponsiveContainer></div></div>
        <div className="card"><b>Recent activity</b>{auditRows.slice(-8).reverse().map((a) => <span key={a.seq} className="muted">{a.at.slice(11, 19)} · {a.actor} · {a.action} · {a.target}</span>)}</div>
      </div>
    </div>
  );
}

export function Incidents() {
  const u = useDB((d) => d.user)!;
  const all = useDB((d) => d.incidents).filter((i) => inScope(u, i.district));
  const noFix = useDB((d) => d.incidentsNoFix);
  const [sel, setSel] = useState<string | null>(null);
  const seen = useRef(new Set(all.map((i) => i.id)));
  const [alertNew, setAlertNew] = useState<string | null>(null);
  useEffect(() => { for (const i of all) if (!seen.current.has(i.id)) { seen.current.add(i.id); setAlertNew(i.id); try { new AudioContext().resume(); } catch { /* */ } } }, [all]);
  const cols = useMemoCols<Incident>(() => [
    { header: 'Incident', accessorKey: 'id', cell: (c) => <b>{c.getValue() as string}</b> },
    { header: 'Status', accessorKey: 'status', cell: (c) => <Badge tone={c.getValue() === 'new' ? 'bad' : c.getValue() === 'resolved' ? 'ok' : 'warn'}>{String(c.getValue())}</Badge> },
    { header: 'Trigger', accessorKey: 'source', cell: (c) => <span>{String(c.getValue())}{c.row.original.duress ? <> <Badge tone="bad">DURESS</Badge></> : null}</span> },
    { header: 'Kind', accessorKey: 'kind' },
    { header: 'Since', accessorFn: (r) => Date.now() - r.startedAt, cell: (c) => mins(c.getValue() as number) },
    { header: 'Battery', accessorKey: 'battery', cell: (c) => `${Math.round((c.getValue() as number) * 100)}%` },
    { header: 'Network', accessorKey: 'network' },
    { header: 'Contact ack', accessorKey: 'contactsAck', cell: (c) => (c.getValue() ? <Badge tone="ok">{String(c.getValue())}</Badge> : <Badge>none</Badge>) },
    { header: 'District', accessorKey: 'district' },
  ]);
  if (!can(u.role, 'incidents.view')) return <div className="page"><h1 className="h1">Live incidents</h1><p className="muted">Your role cannot see incidents.</p></div>;
  const inc = all.find((i) => i.id === sel) ?? null;
  return (
    <div className="page">
      <div className="row"><h1 className="h1">Live incidents</h1><Badge tone="warn">Only incidents that the user’s SOS shared appear here</Badge>{noFix ? <Badge tone="bad">{noFix} more without a location fix yet</Badge> : null}</div>
      {alertNew ? <div className="card" role="alert" style={{ borderColor: 'var(--accent)' }}><b>New SOS {alertNew}</b><div className="row"><button className="btn accent" onClick={() => { setSel(alertNew); setAlertNew(null); }}>Open</button><button className="btn ghost" onClick={() => setAlertNew(null)}>Dismiss</button></div></div> : null}
      <DataTable name="incidents" data={all} columns={cols} onRow={(r) => { audit('incident.open', r.id, 'opened from live list'); setSel(r.id); }} />
      {inc ? <IncidentPanel inc={inc} close={() => setSel(null)} /> : null}
    </div>
  );
}

function IncidentPanel({ inc, close }: { inc: Incident; close: () => void }) {
  const u = useDB((d) => d.user)!;
  const gate = useReasonGate();
  const [note, setNote] = useState('');
  const mapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mapRef.current) return;
    const m = new maplibregl.Map({ container: mapRef.current, style: 'https://tiles.openfreemap.org/styles/liberty', center: [inc.trail.at(-1)!.lng, inc.trail.at(-1)!.lat], zoom: 14, attributionControl: { compact: true } });
    m.on('load', () => {
      m.addSource('trail', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: inc.trail.map((p) => [p.lng, p.lat]) } } });
      m.addLayer({ id: 'trail', type: 'line', source: 'trail', paint: { 'line-color': '#e5254f', 'line-width': 4 } });
      new maplibregl.Marker({ color: '#e5254f' }).setLngLat([inc.trail.at(-1)!.lng, inc.trail.at(-1)!.lat]).addTo(m);
    });
    return () => m.remove();
  }, [inc.id]);
  const upd = (p: Partial<Incident>, action: string) => { void updateIncident(inc.id, p, action); };
  const nearest = useMemo(() => (data.HELP_POINTS as unknown as { name: { en: string }; lat: number; lng: number; staffed24x7: boolean }[]).filter((p) => p.staffed24x7).map((p) => ({ p, d: Math.hypot(p.lat - inc.trail.at(-1)!.lat, p.lng - inc.trail.at(-1)!.lng) * 111 })).sort((a, b) => a.d - b.d).slice(0, 3), [inc.id]);
  const last = inc.trail.at(-1)!;
  const summary = `MOTHER:001 SOS ${inc.id}${inc.demo ? ' (DEMO)' : ''} — ${inc.kind.toUpperCase()}\nWhere: ${last.lat.toFixed(5)}, ${last.lng.toFixed(5)} ±${last.acc} m\nWhen: started ${new Date(inc.startedAt).toLocaleTimeString('en-IN')}, last update ${new Date(inc.lastUpdate).toLocaleTimeString('en-IN')}\nTrigger: ${inc.source}${inc.duress ? ' (DURESS — do not call the user back)' : ''}\nBattery ${Math.round(inc.battery * 100)}%, network ${inc.network}${inc.medical ? `\nMedical: ${inc.medical}` : ''}`;
  return (
    <div className="panel" role="dialog" aria-label={`Incident ${inc.id}`}>
      <div className="row"><h2 style={{ margin: 0 }}>{inc.id}</h2><Badge tone="bad">{inc.status}</Badge>{inc.duress ? <Badge tone="bad">DURESS</Badge> : null}<span style={{ flex: 1 }} /><button className="btn ghost" onClick={close}>Close</button></div>
      <span className="muted">Shared by SOS at {new Date(inc.startedAt).toLocaleTimeString('en-IN')}, visible to the {inc.district} control room {inc.visibleUntil}.</span>
      {inc.duress ? <div className="card" style={{ borderColor: 'var(--accent)' }}><b>Duress SOS</b><span>Never call the user back or send a visible message until she marks herself safe.</span></div> : null}
      <div ref={mapRef} className="map" style={{ height: 260 }} />
      <div className="card"><b>Nearest staffed help</b>{nearest.map(({ p, d }) => <span key={p.name.en}>{p.name.en} · {d.toFixed(1)} km</span>)}</div>
      <div className="card"><b>Summary</b><pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{summary}</pre>
        <div className="row"><button className="btn soft" onClick={() => { navigator.clipboard.writeText(summary); audit('incident.copy_for_112', inc.id, 'copied for phone call'); }}>Copy for 112 / Shakti call</button><Badge>112 / ERSS: not connected</Badge><Badge>AP Shakti: not connected</Badge></div></div>
      <div className="card"><b>Medical ID</b>{inc.medical ? (gate.allowed(inc.id) ? <span>{inc.medical}</span> : <button className="btn ghost" onClick={() => gate.ask(inc.id, 'the medical ID')}>Show (reason required)</button>) : <span className="muted">Not shared</span>}</div>
      {can(u.role, 'incidents.evidence') ? <SosAudio key={inc.id} incidentId={inc.id} /> : null}
      {can(u.role, 'incidents.act') ? (
        <div className="card"><b>Actions</b>
          <div className="row">
            <button className="btn accent" disabled={inc.status !== 'new'} onClick={() => upd({ status: 'acknowledged' }, 'incident.ack')}>Acknowledge</button>
            <button className="btn soft" onClick={() => upd({ status: 'assigned', assignedTo: 'Dwaraka PS' }, 'incident.assign')}>Assign: Dwaraka PS</button>
            <button className="btn soft" onClick={() => upd({ status: 'assigned', assignedTo: 'OSC KGH' }, 'incident.refer_osc')}>Refer to OSC</button>
            <button className="btn soft" onClick={() => upd({ status: 'en_route' }, 'incident.en_route')}>En route</button>
            <button className="btn" onClick={() => { if (window.prompt('Type CLOSE to resolve this incident') === 'CLOSE') upd({ status: 'resolved', outcome: 'Resolved by responder' }, 'incident.close'); }}>Resolve…</button>
          </div>
          <span className="muted">Acknowledging stops the app’s escalation ladder and tells the user “Help has seen your alert”{inc.duress ? ' — silently, for a duress SOS' : ''}.</span>
          <div className="row"><input className="field" style={{ flex: 1 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note" /><button className="btn soft" onClick={() => { if (note.trim()) { upd({ notes: [...inc.notes, { at: Date.now(), by: u.name, text: note.trim() }] }, 'incident.note'); setNote(''); } }}>Add</button></div>
          {inc.notes.map((n) => <span key={n.at} className="muted">{new Date(n.at).toLocaleTimeString('en-IN')} · {n.by}: {n.text}</span>)}
        </div>
      ) : null}
      <div className="card"><b>App steps (from the phone)</b>{inc.trail.slice(-5).map((p, i) => <span key={i} className="muted">{agent ? new Date(p.t).toLocaleTimeString('en-IN') : ''} · location ±{p.acc} m</span>)}</div>
    </div>
  );
}

export function MapOps() {
  const u = useDB((d) => d.user)!;
  const inc = useDB((d) => d.incidents);
  const hp = useDB((d) => d.helpPoints);
  const reports = useDB((d) => d.reports);
  const ref = useRef<HTMLDivElement>(null);
  const [layers, setLayers] = useState({ incidents: can(u.role, 'incidents.view'), help: true, heat: can(u.role, 'insights.view') || u.role === 'super_admin' });
  useEffect(() => {
    if (!ref.current) return;
    const m = new maplibregl.Map({ container: ref.current, style: 'https://tiles.openfreemap.org/styles/liberty', center: [83.25, 17.72], zoom: 11.3 });
    m.on('load', () => {
      if (layers.heat) {
        const cells = kAnonGrid(reports, { k: 3, cellDeg: 0.01 });
        m.addSource('cells', { type: 'geojson', data: { type: 'FeatureCollection', features: cells.map((c) => ({ type: 'Feature', properties: { n: c.count }, geometry: { type: 'Point', coordinates: [c.lng, c.lat] } })) } });
        m.addLayer({ id: 'cells', type: 'circle', source: 'cells', paint: { 'circle-radius': ['*', 3, ['sqrt', ['get', 'n']]], 'circle-color': '#ff7a45', 'circle-opacity': 0.45 } });
      }
      if (layers.help) {
        m.addSource('hp', { type: 'geojson', data: { type: 'FeatureCollection', features: hp.map((p) => ({ type: 'Feature', properties: { name: p.name.en, v: p.verified === true ? 1 : 0 }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })) } });
        m.addLayer({ id: 'hp', type: 'circle', source: 'hp', paint: { 'circle-radius': 6, 'circle-color': ['case', ['==', ['get', 'v'], 1], '#12a06a', '#94949c'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
      }
      if (layers.incidents) for (const i of inc.filter((x) => inScope(u, x.district) && x.status !== 'resolved')) new maplibregl.Marker({ color: '#e5254f' }).setLngLat([i.trail.at(-1)!.lng, i.trail.at(-1)!.lat]).setPopup(new maplibregl.Popup().setText(`${i.id} · ${i.status}`)).addTo(m);
    });
    return () => m.remove();
  }, [layers]);
  return (
    <div className="page">
      <h1 className="h1">Map</h1>
      <div className="row">{(Object.keys(layers) as (keyof typeof layers)[]).map((k) => <label key={k} className="badge"><input type="checkbox" checked={layers[k]} onChange={(e) => setLayers({ ...layers, [k]: e.target.checked })} disabled={k === 'incidents' && !can(u.role, 'incidents.view')} /> {k}</label>)}</div>
      <div ref={ref} className="map" style={{ height: '70vh' }} />
      <span className="muted">Heat cells are anonymised (minimum count per cell, rounded); no individual reports are shown. © OpenStreetMap contributors · OpenFreeMap.</span>
      <div className="card" style={{ height: 180 }}><ResponsiveContainer><BarChart data={['police', 'osc', 'phc', 'shelter'].map((t) => ({ t, n: hp.filter((p) => p.type === t).length }))}><XAxis dataKey="t" /><YAxis /><Bar dataKey="n" fill="#6e56cf" /></BarChart></ResponsiveContainer></div>
    </div>
  );
}
