// Admin portal shell: login (demo: user picker + any 6 digits; staging / production: Supabase Auth email +
// password, TOTP enrolment on first sign-in, and NO admin page until the session is aal2), sidebar,
// top bar (search, language, theme, role), environment banner, ⌘K command palette, idle timeout, routes.
import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useNavigate } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useDB, login, logout, startDemoRealtime, USERS, ENV, backendConnected, enterRemote, leaveRemote, getDB } from './lib/db';
import { can, ROLE_LABEL, idleTimeoutMs, type Perm, type Role } from './lib/rbac';
import * as R from './lib/remote';
import type { Gate } from './lib/session';
import { Overview, Incidents, MapOps } from './pages/respond';
import { HelpPoints, Content, Packs, Bulletins } from './pages/trust';
import { Asha, ChildSafety, Insights, Models, Users, Audit, Support, Settings } from './pages/care';
import { AiOps } from './pages/ai';
import { Rides } from './pages/rides';
import { SafetyReports } from './pages/reports';

const qc = new QueryClient();
const NAV: { to: string; label: { en: string; te: string; hi: string }; perm?: Perm; el: React.ReactNode }[] = [
  { to: '/', label: { en: 'Overview', te: 'అవలోకనం', hi: 'अवलोकन' }, el: <Overview /> },
  { to: '/incidents', label: { en: 'Live incidents', te: 'ప్రత్యక్ష ఘటనలు', hi: 'लाइव घटनाएँ' }, perm: 'incidents.view', el: <Incidents /> },
  { to: '/map', label: { en: 'Map', te: 'మ్యాప్', hi: 'मैप' }, perm: 'map.view', el: <MapOps /> },
  { to: '/rides', label: { en: 'Cab rides', te: 'క్యాబ్ ప్రయాణాలు', hi: 'कैब यात्राएँ' }, perm: 'incidents.view', el: <Rides /> },
  { to: '/reports', label: { en: 'Safety reports', te: 'భద్రతా రిపోర్టులు', hi: 'सुरक्षा रिपोर्ट' }, perm: 'moderation', el: <SafetyReports /> },
  { to: '/help-points', label: { en: 'Help points', te: 'సహాయ కేంద్రాలు', hi: 'मदद केंद्र' }, perm: 'helppoints.verify', el: <HelpPoints /> },
  { to: '/content', label: { en: 'Content & review', te: 'కంటెంట్', hi: 'सामग्री' }, perm: 'ai.view', el: <Content /> },
  { to: '/packs', label: { en: 'Content packs', te: 'కంటెంట్ ప్యాక్‌లు', hi: 'कंटेंट पैक' }, perm: 'packs.publish', el: <Packs /> },
  { to: '/bulletins', label: { en: 'Alerts & bulletins', te: 'హెచ్చరికలు', hi: 'अलर्ट' }, perm: 'bulletins.edit', el: <Bulletins /> },
  { to: '/asha', label: { en: 'ASHA', te: 'ఆశా', hi: 'आशा' }, perm: 'asha.own', el: <Asha /> },
  { to: '/child', label: { en: 'Child safety & moderation', te: 'పిల్లల భద్రత', hi: 'बाल सुरक्षा' }, perm: 'child.view', el: <ChildSafety /> },
  { to: '/insights', label: { en: 'Insights', te: 'అంతర్దృష్టులు', hi: 'इनसाइट्स' }, perm: 'insights.view', el: <Insights /> },
  { to: '/models', label: { en: 'AI models', te: 'AI మోడల్స్', hi: 'AI मॉडल' }, perm: 'models.manage', el: <Models /> },
  { to: '/ai', label: { en: 'AI operations', te: 'AI కార్యకలాపాలు', hi: 'AI संचालन' }, perm: 'ai.view', el: <AiOps /> },
  { to: '/support', label: { en: 'Feedback & privacy', te: 'సహాయం', hi: 'सहायता' }, perm: 'support.tickets', el: <Support /> },
  { to: '/users', label: { en: 'Users & roles', te: 'యూజర్లు', hi: 'उपयोगकर्ता' }, perm: 'users.manage', el: <Users /> },
  { to: '/audit', label: { en: 'Audit log', te: 'ఆడిట్ లాగ్', hi: 'ऑडिट लॉग' }, perm: 'audit.view', el: <Audit /> },
  { to: '/settings', label: { en: 'Settings', te: 'సెట్టింగ్స్', hi: 'सेटिंग्स' }, perm: 'settings.edit', el: <Settings /> },
];

function Login() { return ENV === 'demo' ? <DemoLogin /> : <RemoteLogin />; }

const sixDigits = (v: string) => v.replace(/\D/g, '').slice(0, 6);
const msg = (e: unknown) => { const m = e instanceof Error ? e.message : String(e); return /failed to fetch|network|load failed/i.test(m) ? 'Cannot reach Supabase. Check the connection and VITE_SUPABASE_URL.' : m; };

/** staging / production: password → (first time) TOTP enrolment → TOTP verify → aal2 → roles from user_roles. */
function RemoteLogin() {
  const [g, setG] = useState<Gate | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [enrol, setEnrol] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const check = async () => {
    const next = await R.currentGate();
    if (next.step === 'ready') { await enterRemote(next.user); return; }
    setG(next);
  };
  const run = (fn: () => Promise<void>) => { setBusy(true); setErr(null); fn().catch((e) => setErr(msg(e))).finally(() => setBusy(false)); };
  useEffect(() => { if (R.remoteConfigured) run(check); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (g?.step === 'enrol' && !enrol) run(async () => setEnrol(await R.startEnrol())); }, [g?.step]); // eslint-disable-line react-hooks/exhaustive-deps
  const factorId = g?.step === 'verify' ? g.factorId : enrol?.factorId;
  const env = <span className={`envbar ${ENV}`} style={{ borderRadius: 10 }}>{ENV.toUpperCase()} · real data · invite-only</span>;
  if (!R.remoteConfigured) return <div className="login"><div className="card"><h1 className="h1">MOTHER:001 Admin</h1>{env}<span>Supabase is not configured for this build. Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> (docs/ENVIRONMENT_SETUP.md). The portal stays locked.</span></div></div>;
  return (
    <div className="login">
      <form className="card" onSubmit={(e) => {
        e.preventDefault();
        if (!g || g.step === 'signed_out') run(async () => { await R.signIn(email, password); setPassword(''); await check(); });
        else if (factorId && code.length === 6) run(async () => { await R.verifyTotp(factorId, code); setCode(''); setEnrol(null); await check(); });
      }}>
        <h1 className="h1">MOTHER:001 Admin</h1>
        {env}
        {!g || g.step === 'signed_out' ? (<>
          <label>Email<input className="field" style={{ width: '100%' }} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label>Password<input className="field" style={{ width: '100%' }} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <button className="btn" type="submit" disabled={busy || !email || !password}>Continue</button>
        </>) : g.step === 'no_role' ? (<>
          <span>Signed in, but this account has no admin role. A super admin grants roles (public.user_roles); ask them, then sign in again.</span>
          <button className="btn soft" type="button" onClick={() => run(async () => { await R.signOut(); setG({ step: 'signed_out' }); })}>Sign out</button>
        </>) : (<>
          {g.step === 'enrol' ? (enrol ? (<>
            <b>Set up your authenticator (first sign-in)</b>
            <img src={enrol.qr} alt="TOTP QR code — scan with your authenticator app" width={180} height={180} style={{ background: '#fff', borderRadius: 8, alignSelf: 'center' }} />
            <span className="muted">Can't scan? Enter this key: <code style={{ userSelect: 'all' }}>{enrol.secret}</code></span>
          </>) : <span className="muted">Preparing authenticator set-up…</span>) : <b>Two-step verification</b>}
          <label>Authenticator code (TOTP)<input className="field" style={{ width: '100%' }} inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={(e) => setCode(sixDigits(e.target.value))} placeholder="6 digits" /></label>
          <button className="btn" type="submit" disabled={busy || code.length !== 6 || !factorId}>{g.step === 'enrol' ? 'Verify and finish set-up' : 'Verify'}</button>
          <button className="btn ghost" type="button" onClick={() => run(async () => { await R.signOut(); setEnrol(null); setG({ step: 'signed_out' }); })}>Use a different account</button>
        </>)}
        {err ? <span className="badge bad" role="alert">{err}</span> : null}
        <span className="muted">MFA (TOTP) is required for every admin role; no admin page opens until Supabase Auth reports aal2. Accounts are invite-only.</span>
      </form>
    </div>
  );
}

/** Keeps the shell honest: if the session ends or falls below aal2 (another tab signed out, factor removed,
 *  token refresh lost aal2), the admin pages close at once. */
function useRemoteGuard() {
  useEffect(() => {
    if (ENV === 'demo' || !R.remoteConfigured) return;
    let off: (() => void) | undefined;
    let alive = true;
    void R.onAuthChange(() => {
      const u = getDB().user;
      if (!u) return;
      R.currentGate(u.role).then((g) => { if (g.step !== 'ready' || g.user.id !== u.id) leaveRemote(); }).catch(() => leaveRemote());
    }).then((f) => { if (alive) off = f; else f(); });
    return () => { alive = false; off?.(); };
  }, []);
}

function DemoLogin() {
  const [uid, setUid] = useState(USERS[0].id);
  const [code, setCode] = useState('');
  const u = USERS.find((x) => x.id === uid)!;
  return (
    <div className="login">
      <form className="card" onSubmit={(e) => { e.preventDefault(); if (/^\d{6}$/.test(code)) login(u); }}>
        <h1 className="h1">MOTHER:001 Admin</h1>
        <span className={`envbar ${ENV}`} style={{ borderRadius: 10 }}>{ENV === 'demo' ? 'DEMO environment · seeded fake data · never mixed with real data' : ENV.toUpperCase()}</span>
        <label>Demo user<select className="field" style={{ width: '100%' }} value={uid} onChange={(e) => setUid(e.target.value)}>{USERS.map((x) => <option key={x.id} value={x.id}>{x.name} — {ROLE_LABEL[x.role]}</option>)}</select></label>
        <label>Authenticator code (TOTP)<input className="field" style={{ width: '100%' }} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6 digits" /></label>
        <button className="btn" type="submit" disabled={code.length !== 6}>Sign in</button>
        <span className="muted">MFA is required for every admin role. Demo accepts any 6 digits. Accounts are invite-only.</span>
      </form>
    </div>
  );
}

function Shell() {
  const u = useDB((d) => d.user)!;
  const remoteError = useDB((d) => d.remoteError);
  const loading = useDB((d) => d.loading);
  const nav = useNavigate();
  const [lang, setLang] = useState<'en' | 'te' | 'hi'>(u.role.startsWith('asha') ? 'te' : 'en');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [palette, setPalette] = useState(false);
  const [q, setQ] = useState('');
  const allowed = NAV.filter((n) => !n.perm || can(u.role, n.perm) || (n.perm === 'asha.own' && can(u.role, 'asha.sector')));
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { startDemoRealtime(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); } if (e.key === 'Escape') setPalette(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  useEffect(() => { // idle timeout: 15 min responders, 30 min others
    let t = setTimeout(logout, idleTimeoutMs(u.role));
    const reset = () => { clearTimeout(t); t = setTimeout(logout, idleTimeoutMs(u.role)); };
    ['mousemove', 'keydown', 'click'].forEach((ev) => window.addEventListener(ev, reset));
    return () => { clearTimeout(t); ['mousemove', 'keydown', 'click'].forEach((ev) => window.removeEventListener(ev, reset)); };
  }, [u.role]);
  return (
    <div className="app">
      <nav className="side" aria-label="Sections">
        <div className="brand"><span className="dot" style={{ background: '#e5254f' }} />MOTHER:001</div>
        {allowed.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'}>{n.label[lang]}</NavLink>)}
      </nav>
      <div className="main">
        <div className={`envbar ${ENV}`}>{ENV === 'demo' ? 'DEMO · fake data, clearly labelled' : ENV.toUpperCase()} · backend {backendConnected ? 'connected' : 'not connected'}{loading ? ' · loading…' : ''}{remoteError ? ` · error: ${remoteError}` : ''} · 112 / ERSS not connected · IMD feed not connected</div>
        <header className="top">
          <input placeholder="Search incidents, help points, content… (⌘K)" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setPalette(true)} style={{ flex: 1 }} aria-label="Global search" />
          <select value={lang} onChange={(e) => setLang(e.target.value as never)} aria-label="Language"><option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option></select>
          <button className="btn ghost" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label="Theme">{theme === 'light' ? '☾' : '☀'}</button>
          {u.grants && u.grants.length > 1 ? (
            <select value={u.role} aria-label="Active role" onChange={(e) => { const g = u.grants!.find((x) => x.role === e.target.value as Role)!; void enterRemote({ ...u, role: g.role, district: g.district, specialty: g.specialty }, false); nav('/'); }}>
              {u.grants.map((g) => <option key={g.role} value={g.role}>{ROLE_LABEL[g.role]}{g.district ? ` · ${g.district}` : ''}</option>)}
            </select>
          ) : null}
          <span className="badge info">{u.name} · {ROLE_LABEL[u.role]}{u.district ? ` · ${u.district}` : ''}</span>
          <button className="btn soft" onClick={logout}>Sign out</button>
        </header>
        <Routes>
          {allowed.map((n) => <Route key={n.to} path={n.to} element={n.el} />)}
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </div>
      {palette ? (
        <div className="palette" onClick={() => setPalette(false)}>
          <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Command palette">
            <input className="field" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Go to…" />
            {allowed.filter((n) => n.label.en.toLowerCase().includes(q.toLowerCase())).map((n) => <button key={n.to} onClick={() => { nav(n.to); setPalette(false); }}>{n.label[lang]}</button>)}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function App() {
  const user = useDB((d) => d.user);
  useRemoteGuard();
  return <QueryClientProvider client={qc}><BrowserRouter>{user ? <Shell /> : <Login />}</BrowserRouter></QueryClientProvider>;
}
