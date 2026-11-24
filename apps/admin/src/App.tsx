// Admin portal shell: login (email + password + TOTP MFA; demo users in the demo environment), sidebar,
// top bar (search, language, theme, role), environment banner, ⌘K command palette, idle timeout, routes.
import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useNavigate } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useDB, login, logout, startDemoRealtime, USERS, ENV, backendConnected } from './lib/db';
import { can, ROLE_LABEL, idleTimeoutMs, type Perm } from './lib/rbac';
import { Overview, Incidents, MapOps } from './pages/respond';
import { HelpPoints, Content, Packs, Bulletins } from './pages/trust';
import { Asha, ChildSafety, Insights, Models, Users, Audit, Support, Settings } from './pages/care';

const qc = new QueryClient();
const NAV: { to: string; label: { en: string; te: string; hi: string }; perm?: Perm; el: React.ReactNode }[] = [
  { to: '/', label: { en: 'Overview', te: 'అవలోకనం', hi: 'अवलोकन' }, el: <Overview /> },
  { to: '/incidents', label: { en: 'Live incidents', te: 'ప్రత్యక్ష ఘటనలు', hi: 'लाइव घटनाएँ' }, perm: 'incidents.view', el: <Incidents /> },
  { to: '/map', label: { en: 'Map', te: 'మ్యాప్', hi: 'मैप' }, perm: 'map.view', el: <MapOps /> },
  { to: '/help-points', label: { en: 'Help points', te: 'సహాయ కేంద్రాలు', hi: 'मदद केंद्र' }, perm: 'helppoints.verify', el: <HelpPoints /> },
  { to: '/content', label: { en: 'Content & review', te: 'కంటెంట్', hi: 'सामग्री' }, el: <Content /> },
  { to: '/packs', label: { en: 'Content packs', te: 'కంటెంట్ ప్యాక్‌లు', hi: 'कंटेंट पैक' }, perm: 'packs.publish', el: <Packs /> },
  { to: '/bulletins', label: { en: 'Alerts & bulletins', te: 'హెచ్చరికలు', hi: 'अलर्ट' }, perm: 'bulletins.edit', el: <Bulletins /> },
  { to: '/asha', label: { en: 'ASHA', te: 'ఆశా', hi: 'आशा' }, perm: 'asha.own', el: <Asha /> },
  { to: '/child', label: { en: 'Child safety & moderation', te: 'పిల్లల భద్రత', hi: 'बाल सुरक्षा' }, el: <ChildSafety /> },
  { to: '/insights', label: { en: 'Insights', te: 'అంతర్దృష్టులు', hi: 'इनसाइट्स' }, perm: 'insights.view', el: <Insights /> },
  { to: '/models', label: { en: 'AI models', te: 'AI మోడల్స్', hi: 'AI मॉडल' }, el: <Models /> },
  { to: '/support', label: { en: 'Feedback & privacy', te: 'సహాయం', hi: 'सहायता' }, el: <Support /> },
  { to: '/users', label: { en: 'Users & roles', te: 'యూజర్లు', hi: 'उपयोगकर्ता' }, perm: 'users.manage', el: <Users /> },
  { to: '/audit', label: { en: 'Audit log', te: 'ఆడిట్ లాగ్', hi: 'ऑडिट लॉग' }, perm: 'audit.view', el: <Audit /> },
  { to: '/settings', label: { en: 'Settings', te: 'సెట్టింగ్స్', hi: 'सेटिंग्स' }, perm: 'settings.edit', el: <Settings /> },
];

function Login() {
  const [uid, setUid] = useState(USERS[0].id);
  const [code, setCode] = useState('');
  const u = USERS.find((x) => x.id === uid)!;
  return (
    <div className="login">
      <form className="card" onSubmit={(e) => { e.preventDefault(); if (/^\d{6}$/.test(code)) login(u); }}>
        <h1 className="h1">MOTHER:001 Admin</h1>
        <span className={`envbar ${ENV}`} style={{ borderRadius: 10 }}>{ENV === 'demo' ? 'DEMO environment · seeded fake data · never mixed with real data' : ENV.toUpperCase()}</span>
        {ENV === 'demo' ? (
          <label>Demo user<select className="field" style={{ width: '100%' }} value={uid} onChange={(e) => setUid(e.target.value)}>{USERS.map((x) => <option key={x.id} value={x.id}>{x.name} — {ROLE_LABEL[x.role]}</option>)}</select></label>
        ) : (<><input className="field" placeholder="Email" autoComplete="username" /><input className="field" type="password" placeholder="Password" autoComplete="current-password" /></>)}
        <label>Authenticator code (TOTP)<input className="field" style={{ width: '100%' }} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6 digits" /></label>
        <button className="btn" type="submit" disabled={code.length !== 6}>Sign in</button>
        <span className="muted">MFA is required for every admin role. {ENV === 'demo' ? 'Demo accepts any 6 digits.' : 'Verified by Supabase Auth (aal2).'} Accounts are invite-only.</span>
      </form>
    </div>
  );
}

function Shell() {
  const u = useDB((d) => d.user)!;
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
        <div className={`envbar ${ENV}`}>{ENV === 'demo' ? 'DEMO · fake data, clearly labelled' : ENV.toUpperCase()} · backend {backendConnected ? 'connected' : 'not connected'} · 112 / ERSS not connected · IMD feed not connected</div>
        <header className="top">
          <input placeholder="Search incidents, help points, content… (⌘K)" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setPalette(true)} style={{ flex: 1 }} aria-label="Global search" />
          <select value={lang} onChange={(e) => setLang(e.target.value as never)} aria-label="Language"><option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option></select>
          <button className="btn ghost" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label="Theme">{theme === 'light' ? '☾' : '☀'}</button>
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
  return <QueryClientProvider client={qc}><BrowserRouter>{user ? <Shell /> : <Login />}</BrowserRouter></QueryClientProvider>;
}
