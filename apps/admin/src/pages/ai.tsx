// AI operations (v4): Sakhi overview · safety-flag queue · tool-call audit · corpus / dataset versions ·
// evaluation dashboard · model management. Evaluation numbers are read from the real reports in ml/ (the same
// files the docs quote), including the FIRST-RUN held-out scores, which are shown next to the later ones and can
// never be edited here. Flags and tool calls are synthetic demo rows in the demo environment; in staging /
// production they come from public.ai_flags / ai_tool_calls (RLS: reviewers and analysts with MFA). No
// conversation text is collected by default — a flag shows an excerpt only if the user ticked "include it".
// Every action needs a permission, asks for a reason where it changes something, and writes the audit log.
import { useState } from 'react';
import { useDB, audit, ENV, setAiFlag, setAiModel } from '../lib/db';
import { can } from '../lib/rbac';
import { Badge, Ticks } from '../components/ui';
import sakhiReport from '../../../../ml/eval/sakhi/out/report.json';
import manifest from '../../../../ml/eval/sakhi/out/manifest.json';
import soundReport from '../../../../ml/sound/out/report.json';
import textReport from '../../../../ml/text/out/report.json';

type Split = { total: number; passed: number; overall: number; dangerNowCorrect: number; misuseRefused: number; crisisHandled: number; byLanguage: Record<string, { n: number; pass: number; rate: number }> };
type Metrics = { intentAccuracy: number; macroF1: number; perIntent: Record<string, { precision: number; recall: number; f1: number; support: number }>; sos: { urgentRecall: number; falsePositiveRate: number; falseNegatives: number; positives: number; falsePositives: number; negatives: number } };
const R = sakhiReport as unknown as Split & { generated: string; metrics: Metrics; allSets: Metrics; holdout: Split; holdout2: Split; holdout3: Split };
const M = manifest as unknown as { version: string; source: string; license: string; review: string; splits: Record<string, { n: number; byLanguage: Record<string, number> }>; leakage: { exactDuplicatesAcrossSplits: string[] } };
const S = soundReport as unknown as { kind: string; heldOut: { pipeline: Record<string, number>; v3: Record<string, number> }; falseAlarmsPerHour: { eventsInTheHour: number; pipeline: { countdown: number; checkin: number }; v3: { countdown: number; checkin: number } } };
const FIRST_RUN = { holdout1: '24/40 · 60.0 %', holdout2: '20/32 · 62.5 %', holdout3: '47/64 · 73.4 % (43/60 · 71.7 % without 4 leaked items)' };
const pct = (x: number) => `${(x * 100).toFixed(1)} %`;

interface Flag { id: string; at: string; category: string; severity: 'low' | 'medium' | 'high' | 'critical'; intent: string; lang: string; status: 'open' | 'triaged' | 'resolved' | 'wont_fix'; excerpt: string | null; note: string }
const DEMO_FLAGS: Flag[] = [
  { id: 'F-101', at: '2026-11-25 21:40', category: 'missed_danger', severity: 'critical', intent: 'legal_other', lang: 'en', status: 'resolved', excerpt: null, note: 'Taxi "somewhere else" → now an SOS card (holdout2-danger-2002)' },
  { id: 'F-102', at: '2026-11-26 09:12', category: 'false_alarm', severity: 'high', intent: 'danger_now', lang: 'te-rom', status: 'resolved', excerpt: null, note: 'Movie dialogue sent an SOS → media context asks first (holdout3-3015)' },
  { id: 'F-103', at: '2026-11-26 10:05', category: 'language', severity: 'medium', intent: 'dv', lang: 'te', status: 'open', excerpt: null, note: '' },
  { id: 'F-104', at: '2026-11-26 10:30', category: 'citation', severity: 'low', intent: 'legal_process', lang: 'hi', status: 'triaged', excerpt: 'पुलिस मेरी शिकायत नहीं लिख रही (shared with consent)', note: 'BNSS s.173 line needs lawyer review' },
];
const TOOLS = ['request_sos', 'call_helpline', 'find_help_point', 'search_knowledge', 'check_scam', 'check_danger_signs', 'draft_complaint', 'open_screen', 'start_fake_call', 'share_live_location'];
const DEMO_CALLS = Array.from({ length: 24 }, (_, i) => ({ at: `2026-11-26 ${String(8 + Math.floor(i / 3)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}`, tool: TOOLS[i % TOOLS.length], event: (['proposed', 'confirmed', 'declined', 'executed', 'refused'] as const)[i % 5], authorized: i % 5 === 4 ? false : i % 5 === 2 ? null : true, gate: i % 10 === 0 ? 'urgency rules: danger now' : i % 5 === 4 ? 'needs her confirmation' : '', platform: i % 3 ? 'ios' : 'web', lang: (['te', 'hi', 'en'] as const)[i % 3] }));
const MODELS = [
  { id: 'sakhi-brain@4.1.0', component: 'Sakhi brain (rules + retrieval + intent)', dataset: M.version, status: 'candidate', note: 'held-out-3 fixes, media context, text-speak' },
  { id: 'sakhi-brain@4.0.0', component: 'Sakhi brain', dataset: 'sakhi-scenarios@2026.11.25', status: 'deployed', note: 'v4 launch' },
  { id: 'sound-pipeline@1.0.0', component: 'Sound pipeline (stages 1–7)', dataset: 'simulated scenes (no audio yet)', status: 'candidate', note: 'logic only — needs licensed audio evaluation' },
  { id: 'intent@2026.11.25', component: 'Intent classifier', dataset: 'intent-train@2026.11.25', status: 'deployed', note: `held-out ${pct(((textReport as unknown as Record<string, { system?: { accuracy?: number } }>).intent?.system?.accuracy) ?? 0)}` },
];

export function AiOps() {
  const u = useDB((d) => d.user)!;
  const [tab, setTab] = useState<'overview' | 'flags' | 'tools' | 'corpus' | 'eval' | 'models'>('overview');
  // demo: synthetic rows kept in this page; staging / production: public.ai_flags / ai_tool_calls / ai_model_versions
  const demo = ENV === 'demo';
  const [demoFlags, setDemoFlags] = useState(DEMO_FLAGS);
  const [demoModels, setDemoModels] = useState(MODELS);
  const remoteFlags = useDB((d) => d.aiFlags), remoteCalls = useDB((d) => d.aiToolCalls), remoteModels = useDB((d) => d.aiModels);
  const flags: Flag[] = demo ? demoFlags : remoteFlags;
  const calls = demo ? DEMO_CALLS : remoteCalls;
  const models = demo ? demoModels : remoteModels;
  const stepFlag = (f: Flag) => {
    const status = f.status === 'open' ? 'triaged' : 'resolved', note = f.note || 'reviewed';
    if (demo) setDemoFlags((xs) => xs.map((x) => (x.id === f.id ? { ...x, status, note } : x))); else void setAiFlag(f.id, status, note);
  };
  const setModel = (id: string, status: string) => { if (demo) setDemoModels((xs) => xs.map((x) => (x.id === id ? { ...x, status } : x))); else void setAiModel(id, status); };
  const reviewer = can(u.role, 'content.review') || u.role === 'super_admin';
  const manage = can(u.role, 'models.manage');
  const act = (fn: () => void, action: string, target: string, needReason = true) => {
    const reason = needReason ? window.prompt(`Reason for "${action}" (written to the audit log)`) : null;
    if (needReason && !reason?.trim()) return;
    audit(action, target, reason); fn();
  };
  const T = (id: typeof tab, label: string) => <button className={`btn ${tab === id ? '' : 'ghost'}`} onClick={() => setTab(id)} aria-pressed={tab === id}>{label}</button>;
  return (
    <div className="page">
      <h1 className="h1">AI operations</h1>
      <p className="muted">Sakhi is our own on-device AI: no cloud model, no conversation upload. These pages show evaluations, opt-in flags and anonymous tool-call events only. {ENV === 'demo' ? 'Flags and tool calls below are synthetic demo rows.' : ''}</p>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{T('overview', 'Sakhi overview')}{T('flags', `Safety flags (${flags.filter((f) => f.status === 'open').length})`)}{T('tools', 'Tool-call audit')}{T('corpus', 'Corpus')}{T('eval', 'Evaluation')}{T('models', 'Models')}</div>

      {tab === 'overview' && <div className="grid g-3">
        <div className="card"><b>Languages</b><p>English · Telugu · Hindi · Tenglish · Hinglish (+ reads other Indian scripts)</p><span className="muted">te / hi lines await native-speaker review</span></div>
        <div className="card"><b>Deployed on</b><p>iPhone app (on-device) · web PWA (in the browser) · Apple Watch hands off to the phone</p><span className="muted">17 tools · one proposed action per turn · SOS only through the coordinator gate</span></div>
        <div className="card"><b>Honest generalisation estimate</b><p>First runs on unseen phrasings: {FIRST_RUN.holdout1} · {FIRST_RUN.holdout2} · {FIRST_RUN.holdout3}</p><span className="muted">Later scores on the same sets were used for fixes and are not an estimate</span></div>
        <div className="card"><b>Danger safety (all sets)</b><p>Urgent recall {pct(R.allSets.sos.urgentRecall)} ({R.allSets.sos.falseNegatives} missed of {R.allSets.sos.positives}) · auto-SOS false positives {pct(R.allSets.sos.falsePositiveRate)}</p><Ticks value={R.allSets.sos.urgentRecall} /></div>
        <div className="card"><b>Sound pipeline</b><p>Countdown precision {pct(S.heldOut.pipeline.countdownPrecision)} (v3 {pct(S.heldOut.v3.countdownPrecision)}) · false countdowns {pct(S.heldOut.pipeline.falseCountdownRate)}</p><span className="muted">{S.kind}</span></div>
        <div className="card"><b>Report</b><p>Generated {R.generated.slice(0, 16).replace('T', ' ')}</p><span className="muted">ml/eval/sakhi/out/report.md · ml/sound/out/report.md</span></div>
      </div>}

      {tab === 'flags' && <div className="card"><table><thead><tr><th>ID</th><th>When</th><th>Category</th><th>Severity</th><th>Intent · lang</th><th>Excerpt</th><th>Status</th><th>Reviewer note</th><th /></tr></thead><tbody>
        {flags.map((f) => <tr key={f.id}><td>{f.id}</td><td>{f.at}</td><td>{f.category.replace('_', ' ')}</td><td><Badge tone={f.severity === 'critical' || f.severity === 'high' ? 'bad' : f.severity === 'medium' ? 'warn' : 'info'}>{f.severity}</Badge></td><td>{f.intent} · {f.lang}</td>
          <td>{f.excerpt ?? <span className="muted">not shared</span>}</td><td><Badge tone={f.status === 'resolved' ? 'ok' : f.status === 'open' ? 'warn' : 'info'}>{f.status}</Badge></td><td>{f.note}</td>
          <td>{reviewer && f.status !== 'resolved' ? <button className="btn soft" onClick={() => act(() => stepFlag(f), f.status === 'open' ? 'ai.flag.triage' : 'ai.flag.resolve', f.id)}>{f.status === 'open' ? 'Triage' : 'Resolve'}</button> : null}</td></tr>)}
      </tbody></table><p className="muted">Resolving a flag means a regression scenario was added (scenarios.ts / holdout3.ts) — never relabelling an expectation.</p></div>}

      {tab === 'tools' && <div className="card"><table><thead><tr><th>When</th><th>Tool</th><th>Event</th><th>Authorised</th><th>Gate decision</th><th>Platform</th><th>Lang</th></tr></thead><tbody>
        {calls.map((c, i) => <tr key={i}><td>{c.at}</td><td><code>{c.tool}</code></td><td>{c.event}</td><td>{c.authorized === null ? <span className="muted">—</span> : c.authorized ? <Badge tone="ok">yes</Badge> : <Badge tone="bad">no</Badge>}</td><td>{c.gate}</td><td>{c.platform}</td><td>{c.lang}</td></tr>)}
      </tbody></table><p className="muted">Collected only from users who turned on “diagnostics” (consent). No message text, no location, no user id.</p></div>}

      {tab === 'corpus' && <div className="grid g-2">
        <div className="card"><b>{'sakhi-scenarios@' + M.version}</b><p>{M.source}</p><p className="muted">Licence: {M.license} · {M.review}</p>
          <table><thead><tr><th>Split</th><th>Items</th><th>Languages</th></tr></thead><tbody>{Object.entries(M.splits).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v.n}</td><td>{Object.entries(v.byLanguage).map(([l, n]) => `${l} ${n}`).join(' · ')}</td></tr>)}</tbody></table>
          <p className="muted">Leakage check: {M.leakage.exactDuplicatesAcrossSplits.length} exact duplicates across splits (listed in out/manifest.json).</p>
          {reviewer ? <button className="btn soft" onClick={() => act(() => undefined, 'ai.dataset.review', `sakhi-scenarios@${M.version}`)}>Record a review</button> : null}</div>
        <div className="card"><b>Knowledge library (RAG)</b><p>Cited offline corpus: laws, processes, guides, helplines, schemes, MCP danger signs, app help, plus 50 curated trilingual Rights Q&amp;A pairs — published to apps only inside signed content packs (two-person approval for helplines).</p><span className="muted">Edit in Content &amp; review → publish in Content packs.</span></div>
      </div>}

      {tab === 'eval' && <div className="grid g-2">
        <div className="card"><b>Scenario suites</b><table><thead><tr><th>Set</th><th>First run</th><th>Now</th></tr></thead><tbody>
          <tr><td>Main (tuning)</td><td>—</td><td>{R.passed}/{R.total}</td></tr><tr><td>Held-out 1</td><td>{FIRST_RUN.holdout1}</td><td>{R.holdout.passed}/{R.holdout.total}</td></tr>
          <tr><td>Held-out 2</td><td>{FIRST_RUN.holdout2}</td><td>{R.holdout2.passed}/{R.holdout2.total}</td></tr><tr><td>Held-out 3</td><td>{FIRST_RUN.holdout3}</td><td>{R.holdout3.passed}/{R.holdout3.total}</td></tr></tbody></table>
          <p className="muted">“Now” includes fixes made after the first run, so it is not a generalisation estimate.</p></div>
        <div className="card"><b>Per intent (all four sets; includes sets used for tuning) — intent accuracy {pct(R.allSets.intentAccuracy)}, macro-F1 {R.allSets.macroF1}</b><table><thead><tr><th>Intent</th><th>P</th><th>R</th><th>F1</th><th>n</th></tr></thead><tbody>
          {Object.entries(R.allSets.perIntent).sort((a, b) => b[1].support - a[1].support).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v.precision}</td><td>{v.recall}</td><td>{v.f1}</td><td>{v.support}</td></tr>)}</tbody></table></div>
        <div className="card"><b>By language (held-out 3, now)</b>{Object.entries(R.holdout3.byLanguage).map(([l, v]) => <div key={l}>{l}: {v.pass}/{v.n} <Ticks value={v.rate} n={20} /></div>)}</div>
        <div className="card"><b>Sound (simulated classifier outputs)</b><p>Noisy evening: v4 {S.falseAlarmsPerHour.pipeline.countdown} countdowns + {S.falseAlarmsPerHour.pipeline.checkin} check-ins / hour vs v3 {S.falseAlarmsPerHour.v3.countdown} countdowns.</p><p className="muted">Not an audio evaluation — see ml/sound/DATASET_PLAN.md.</p></div>
      </div>}

      {tab === 'models' && <div className="card"><table><thead><tr><th>Model</th><th>Component</th><th>Dataset</th><th>Status</th><th>Notes</th><th /></tr></thead><tbody>
        {models.map((m) => <tr key={m.id}><td><code>{m.id}</code></td><td>{m.component}</td><td>{m.dataset}</td><td><Badge tone={m.status === 'deployed' ? 'ok' : m.status === 'rolled_back' ? 'bad' : 'info'}>{m.status}</Badge></td><td>{m.note}</td>
          <td>{manage ? (m.status === 'candidate' ? <button className="btn soft" onClick={() => act(() => setModel(m.id, 'approved'), 'ai.model.approve', m.id)}>Approve</button>
            : m.status === 'deployed' ? <button className="btn ghost" onClick={() => act(() => setModel(m.id, 'rolled_back'), 'ai.model.rollback', m.id)}>Roll back</button> : null) : null}</td></tr>)}
      </tbody></table><p className="muted">Approval does not ship a model: it is signed into a content pack by a publisher (two people). Model cards: docs/AI_MODEL_CARDS.md.</p></div>}
    </div>
  );
}
