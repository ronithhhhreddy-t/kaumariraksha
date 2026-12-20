// App shell: desktop icon rail + sidebar tree, phone top bar + bottom tab bar + menu drawer,
// and the floating hold-to-SOS button that is on every screen.
import { GROUPS, ROUTES, routesInGroup, routeByPath } from '../routes.js';
import { html, icon, raw, seg, wireSegs, refreshSegs, haptic, on, toast } from '../core/ui.js';
import { t, L, lang, setLang, LANGS } from '../core/i18n.js';
import { settings, setSetting, isDemo } from '../core/settings.js';
import * as store from '../core/store.js';
import * as alerts from '../core/alerts.js';
import { isVisible } from '../core/sos-engine.js';
import { spring, project, VelocityTracker } from '../core/spring.js';
import { avatar } from './widgets.js';
import { badgeCounts } from '../core/badges.js';
import { NAV, navFor, searchNav } from '../nav.js';
import * as acct from '../core/account.js';

// phone tab bar = the iPhone / Android tabs: Home · Protect · Map · Sakhi · More
const TABS = ['home', 'shield', 'map', 'sakhi', 'more'];
const RAIL = ['home', 'shield', 'map', 'private', 'sakhi'];
let currentRoute = null;

export function applyTheme(theme = settings().theme) {
  const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#120a14' : '#f6eff3');
  document.documentElement.dataset.scale = settings().scale || 'normal';
}

/* ───────── menu (sidebar + drawer): HOME · EMERGENCY · TRAVEL SAFE · STAY PRIVATE · HELP & RIGHTS · ACCOUNT ───────── */
let navQuery = '';
let currentFocus = null;
function navHtml() {
  const s = settings();
  const counts = badgeCounts();
  const open = s.treeOpen || {};
  const sections = searchNav(navQuery);
  const a = acct.accountLabel();
  return html`
    <div class="side-head">
      <a class="side-brand" href="#/home" aria-label="${L({ en: 'Kaumari Raksha home', te: 'కౌమారి రక్ష హోమ్', hi: 'कौमारी रक्षा होम' })}">${logoMark()}<span><b class="brand-name">MOTHER<span>:001</span></b><span class="xs muted">Kaumari Raksha</span></span></a>
      <button class="ib sm side-collapse" data-side-collapse aria-label="${s.sidebarCollapsed ? L({ en: 'Expand menu', te: 'మెనూ విస్తరించు', hi: 'मेनू खोलें' }) : L({ en: 'Collapse menu', te: 'మెనూ మూసివేయి', hi: 'मेनू बंद करें' })}" title="Collapse menu ( [ )">${icon(s.sidebarCollapsed ? 'panel-left-open' : 'panel-left-close')}</button>
    </div>
    <label class="side-search">${icon('search')}<input type="search" data-nav-search placeholder="${t('search') || 'Search'} ( / )" value="${navQuery}" aria-label="${L({ en: 'Search the menu', te: 'మెనూలో వెతకండి', hi: 'मेनू खोजें' })}" autocomplete="off"></label>
    ${navQuery ? '' : html`<div class="side-quick" aria-label="${L({ en: 'Quick actions', te: 'త్వరిత చర్యలు', hi: 'त्वरित कार्य' })}">
      <a class="sq sos" href="#/shield/sos">${icon('siren')}<span>SOS</span></a>
      <a class="sq" href="#/shield/walk">${icon('footprints')}<span>${L({ en: 'Walk with me', te: 'నాతో నడువు', hi: 'साथ चलो' })}</span></a>
      <a class="sq" href="#/shield/fake-call">${icon('phone-incoming')}<span>${L({ en: 'Fake call', te: 'నకిలీ కాల్', hi: 'नकली कॉल' })}</span></a>
    </div>`}
    <nav class="tree" aria-label="All pages" data-tree>
      ${sections.map((sec) => {
        const isOpen = navQuery ? true : open[sec.id] !== false;
        const groupCount = sec.items.reduce((n, r) => n + (r.focus ? 0 : counts[r.path] || 0), 0);
        if (sec.items.length === 1 && sec.id === 'dashboard') {
          const r = sec.items[0];
          return html`<a class="tree-link top" href="${r.href}" data-path="${r.path}" data-focus-key="">${icon(r.icon)}<span>${L(r.label)}</span></a>`;
        }
        return html`
          <button class="tree-toggle" aria-expanded="${isOpen}" data-group="${sec.id}">
            ${icon(sec.icon)}<span>${L(sec.title)}</span>
            ${groupCount && !isOpen ? html`<span class="count" aria-label="${groupCount} new">${groupCount}</span>` : ''}
            ${icon('chevron-down', 'class="chev"')}
          </button>
          <div class="tree-children ${isOpen ? '' : 'collapsed'}" data-children="${sec.id}"><div>
            ${sec.items.map((r) => html`<a class="tree-link" data-tint="${sec.id}" href="${r.href}" data-path="${r.path}" data-focus-key="${r.focus || ''}">${icon(r.icon)}<span class="tl-text"><span>${L(r.label)}</span>${r.hint ? html`<small>${L(r.hint)}</small>` : ''}</span>${!r.focus && counts[r.path] ? html`<span class="count" aria-label="${counts[r.path]} new">${counts[r.path]}</span>` : ''}</a>`)}
          </div></div>`;
      })}
      ${sections.length ? '' : html`<p class="tree-empty">No page matches “${navQuery}”.</p>`}
    </nav>
    <div class="side-foot">
      <div class="side-account">
        ${s.photo ? html`<img class="avatar sm" src="${s.photo}" alt="">` : avatar(a.title, { size: 'sm' })}
        <span class="grow"><b>${a.title}</b><span class="xs muted">${a.sub}</span></span>
        <a class="ib sm" href="#/account/notifications" aria-label="${L({ en: 'Notifications', te: 'నోటిఫికేషన్లు', hi: 'सूचनाएँ' })}">${icon('bell')}</a>
      </div>
      <div class="side-actions">
        <select class="select sm" data-side-lang aria-label="${L({ en: 'Language', te: 'భాష', hi: 'भाषा' })}">${LANGS.map((l) => html`<option value="${l.code}" ${l.code === lang() ? 'selected' : ''}>${l.name}</option>`)}</select>
        <a class="ib sm" href="#/settings" aria-label="${L({ en: 'Settings', te: 'సెట్టింగ్‌లు', hi: 'सेटिंग्स' })}">${icon('settings')}</a>
        <a class="ib sm" href="#/help" aria-label="${L({ en: 'Help centre', te: 'సహాయ కేంద్రం', hi: 'सहायता केंद्र' })}">${icon('circle-help')}</a>
        ${a.mode === 'signed-in' ? html`<button class="ib sm" data-logout aria-label="${L({ en: 'Sign out', te: 'సైన్ అవుట్', hi: 'साइन आउट' })}">${icon('log-out')}</button>` : acct.authConfigured() ? html`<a class="ib sm" href="#/login" aria-label="${L({ en: 'Sign in', te: 'సైన్ ఇన్', hi: 'साइन इन' })}">${icon('log-in')}</a>` : ''}
      </div>
    </div>`;
}
const treeHtml = navHtml;
export const logoMark = () => html`<span class="logo-mark" aria-hidden="true"><svg viewBox="0 0 48 48"><defs><linearGradient id="lm-s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff6a88"/><stop offset="1" stop-color="#6e56cf"/></linearGradient></defs><rect width="48" height="48" rx="15" fill="url(#lm-s)"/><path d="M13 33V16l11 11 11-11v17" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;

function wireTree(root) {
  on(root, 'click', '.tree-toggle', (e, b) => {
    const id = b.dataset.group;
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open));
    root.querySelector(`[data-children="${id}"]`)?.classList.toggle('collapsed', !open);
    if (!navQuery) setSetting('treeOpen', { ...(settings().treeOpen || {}), [id]: open });
  });
  on(root, 'input', '[data-nav-search]', (e, i) => {
    navQuery = i.value;
    const pos = i.selectionStart;
    renderChrome();
    const again = root.querySelector('[data-nav-search]');
    again?.focus(); again?.setSelectionRange(pos, pos);
  });
  on(root, 'keydown', '[data-nav-search]', (e, i) => {
    if (e.key === 'Escape') { i.value = ''; navQuery = ''; renderChrome(); root.querySelector('[data-nav-search]')?.focus(); }
    if (e.key === 'Enter') { const first = root.querySelector('.tree-link'); if (first) { location.hash = first.getAttribute('href'); i.blur(); } }
    if (e.key === 'ArrowDown') { e.preventDefault(); root.querySelector('.tree-link, .tree-toggle')?.focus(); }
  });
  // arrow keys move between menu items; Home / End jump
  root.addEventListener('keydown', (e) => {
    if (!e.target.closest?.('.tree') || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const items = [...root.querySelectorAll('.tree-toggle, .tree-children:not(.collapsed) .tree-link, .tree-link.top')].filter((x) => x.offsetParent !== null);
    const i = items.indexOf(document.activeElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
    if (items[next]) { e.preventDefault(); items[next].focus(); }
  });
  on(root, 'click', '[data-side-collapse]', () => { setSetting('sidebarCollapsed', !settings().sidebarCollapsed); applySidebar(); renderChrome(); });
  on(root, 'change', '[data-side-lang]', (e, sel) => setLang(sel.value));
  on(root, 'click', '[data-logout]', async () => { await acct.signOut(); toast('Signed out — your data stays on this device', 'ok', { iconName: 'log-out' }); renderChrome(); });
}

export function applySidebar() {
  document.body.classList.toggle('side-collapsed', Boolean(settings().sidebarCollapsed));
}

/* ───────── render ───────── */
export function buildShell() {
  const app = document.getElementById('app');
  app.innerHTML = String(html`
    <a class="skip-link" href="#view">Skip to content</a>
    <div class="app">
      <nav class="rail" aria-label="Sections" data-rail></nav>
      <aside class="sidebar" aria-label="All pages" data-sidebar></aside>
      <div class="main" data-main>
        <header class="topbar" data-topbar></header>
        <nav class="crumbs" aria-label="Breadcrumb" data-crumbs></nav>
        <main id="view" tabindex="-1"></main>
      </div>
    </div>
    <nav class="tabbar" aria-label="Main tabs" data-tabbar></nav>
    <div class="sos-hint" data-sos-hint aria-hidden="true">${t('holdSos')}</div>
    <button class="sos-fab" data-sos aria-label="${t('holdSos')}" aria-describedby="sos-desc"><span class="sos-label">SOS</span><span class="sos-sub">HOLD</span></button>
    <span id="sos-desc" class="sr-only">Press and hold for three seconds to send an SOS. A quick tap does nothing.</span>
    <div class="scrim for-drawer" data-drawer-scrim></div>
    <nav class="drawer" aria-label="Menu" data-drawer aria-hidden="true" inert></nav>
  `);
  renderChrome();
  wireTree(app.querySelector('[data-sidebar]'));
  on(app.querySelector('[data-rail]'), 'click', '[data-side-expand]', () => { setSetting('sidebarCollapsed', false); applySidebar(); renderChrome(); });
  wireTree(app.querySelector('[data-drawer]'));
  wireDrawer();
  wireSos();
  wireTopbar();
  applySidebar();
  acct.onAuth(() => scheduleChrome());
  document.addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.key === '/' && matchMedia('(min-width:1024px)').matches) { e.preventDefault(); document.querySelector('[data-sidebar] [data-nav-search]')?.focus(); }
    if (e.key === '[') { setSetting('sidebarCollapsed', !settings().sidebarCollapsed); applySidebar(); renderChrome(); }
  });

  store.subscribe('*', (name) => {
    if (['contacts', 'checkinMissed', 'smsQueue', 'settings'].includes(name)) scheduleChrome();
  });
  let resizeT;
  window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { placePuck(true); refreshSegs(document.querySelector('[data-topbar]')); }, 80); });
}

let chromeQueued = false;
function scheduleChrome() {
  if (chromeQueued) return;
  chromeQueued = true;
  requestAnimationFrame(() => { chromeQueued = false; renderChrome(); });
}

export function renderChrome() {
  const app = document.getElementById('app');
  const s = settings();
  document.body.classList.toggle('is-demo', isDemo());
  const counts = badgeCounts();

  app.querySelector('[data-rail]').innerHTML = String(html`
    <a class="brand-mark rail-logo" href="#/home" aria-label="Kaumari Raksha home">${logoMark()}</a>
    ${settings().sidebarCollapsed ? html`<button class="rail-btn" data-side-expand aria-label="Expand menu">${icon('panel-left-open')}<span class="tip">Expand menu</span></button>` : ''}
    ${RAIL.map((id) => GROUPS.find((x) => x.id === id)).map((g) => {
      const has = routesInGroup(g.id).some((r) => counts[r.path]);
      return html`<a class="rail-btn" href="#${g.path}" data-group="${g.id}" aria-label="${L(g.title)}">${icon(g.icon)}<span class="tip">${L(g.title)}</span>${has ? html`<span class="dot"></span>` : ''}</a>`;
    })}
    <span class="grow"></span>
    <a class="rail-btn" href="#/settings" data-group="settings" aria-label="${L(GROUPS.find((x) => x.id === 'settings').title)}">${icon('settings')}<span class="tip">${L(GROUPS.find((x) => x.id === 'settings').title)}</span></a>
  `);

  app.querySelector('[data-sidebar]').innerHTML = String(html`${treeHtml()}`);
  app.querySelector('[data-drawer]').innerHTML = String(html`
    <div class="drawer-head"><div class="row">${logoMark()}<div><div class="brand-name" style="font-weight:800">MOTHER<span>:001</span></div><div class="xs muted">${t('tagline')}</div></div></div>
    <button class="ib sm" data-drawer-close aria-label="${t('close')}">${icon('x')}</button></div>
    ${treeHtml()}`);

  app.querySelector('[data-tabbar]').innerHTML = String(html`
    <span class="tab-puck none" data-puck aria-hidden="true"></span>
    ${TABS.map((id) => {
      const g = GROUPS.find((x) => x.id === id);
      return html`<a class="tab" href="#${g.path}" data-group="${id}"><span style="display:contents">${icon(g.icon)}</span><span>${L(g.short || g.title)}</span></a>`;
    })}`);

  const contacts = [...store.list('contacts')].sort((a, b) => (a.order || 9) - (b.order || 9));
  app.querySelector('[data-topbar]').innerHTML = String(html`
    <button class="ib menu-btn" data-drawer-open aria-label="${t('menu')}">${icon('menu')}</button>
    <a class="brand" href="#/home"><span class="brand-mark">M</span><span class="brand-name">MOTHER<span>:001</span></span></a>
    <div class="contacts-pills">
      <a class="ib sm" href="#/shield/contacts" aria-label="Add trusted contact">${icon('plus')}</a>
      ${contacts.slice(0, 4).map((c) => html`<a class="pill avatar-pill" href="#/shield/contacts">${avatar(c.name, { size: 'xs' })}${c.name}</a>`)}
    </div>
    <span class="topbar-title" data-topbar-title></span>
    <span class="spacer"></span>
    <a class="demo-banner" href="#/settings/demo" title="${t('demoBanner')}"><span class="dot"></span><span class="db-long">${t('demoBanner')}</span><span class="db-short">${t('demo')}</span></a>
    <span class="chip net-chip" data-net title="Network">${icon(navigator.onLine ? 'wifi' : 'wifi-off')}<span>${navigator.onLine ? t('online') : t('offline')}</span></span>
    <div class="lang-switch seg" data-seg="lang" role="group" aria-label="${L({ en: 'Language', te: 'భాష', hi: 'भाषा' })}">
      <span class="seg-thumb" aria-hidden="true"></span>
      ${LANGS.map((l) => html`<button type="button" data-v="${l.code}" aria-pressed="${l.code === lang()}" aria-label="${l.name}">${l.label}</button>`)}
    </div>
    <button class="ib" data-theme-toggle aria-label="${L({ en: 'Switch theme', te: 'థీమ్ మార్చండి', hi: 'थीम बदलें' })}">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon-star')}</button>
  `);
  wireSegs(app.querySelector('[data-topbar]'));
  if (currentRoute) setActive(currentRoute, true);
}

function wireTopbar() {
  const app = document.getElementById('app');
  const top = app.querySelector('[data-topbar]');
  top.addEventListener('segchange', (e) => {
    if (e.detail.name === 'lang') setLang(e.detail.value);
  });
  on(top, 'click', '[data-theme-toggle]', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setSetting('theme', next);
    applyTheme(next);
    renderChrome();
  });
  const updateNet = () => {
    const c = top.querySelector('[data-net]');
    if (c) c.innerHTML = String(html`${icon(navigator.onLine ? 'wifi' : 'wifi-off')}<span>${navigator.onLine ? t('online') : t('offline')}</span>`);
  };
  window.addEventListener('online', () => { updateNet(); toast(t('online'), 'ok', { iconName: 'wifi' }); });
  window.addEventListener('offline', () => { updateNet(); toast(`${t('offline')} — SOS SMS will queue and retry`, 'warn', { iconName: 'wifi-off' }); });

  // shadow + compact title when the page scrolls
  const main = app.querySelector('[data-main]');
  const onScroll = () => {
    const y = matchMedia('(min-width:1024px)').matches ? main.scrollTop : window.scrollY;
    top.classList.toggle('scrolled', y > 24);
  };
  main.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
}

/** Highlight the current route everywhere. */
export function setActive(route, instant = false, focus = currentFocus) {
  currentRoute = route;
  currentFocus = focus || null;
  const app = document.getElementById('app');
  const links = [...app.querySelectorAll('[data-path]')];
  const exact = (a) => a.dataset.path === route.path && (a.dataset.focusKey || '') === (currentFocus || '');
  const hasExact = links.some(exact);
  links.forEach((a) => {
    const cur = hasExact ? exact(a) : a.dataset.path === route.path && !a.dataset.focusKey;
    if (cur) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  app.querySelectorAll('.rail-btn').forEach((a) => a.setAttribute('aria-current', String(a.dataset.group === route.group)));
  app.querySelectorAll('.tab').forEach((a) => {
    if (a.dataset.group === route.group) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const crumbs = app.querySelector('[data-crumbs]');
  if (crumbs) {
    const hit = navFor(route.path, currentFocus);
    const parts = [hit?.section && hit.section.id !== 'home' ? L(hit.section.title) : null, hit?.item ? L(hit.item.label) : L(route.title)].filter(Boolean);
    crumbs.innerHTML = route.path === '/home' ? '' : String(html`<a href="#/home">${icon('house')}<span class="sr-only">Home</span></a>${parts.map((p, i) => html`<span aria-hidden="true">›</span>${i === parts.length - 1 ? html`<span aria-current="page">${p}</span>` : html`<span>${p}</span>`}`)}`);
  }
  const tt = app.querySelector('[data-topbar-title]');
  if (tt) tt.textContent = L(route.title);
  placePuck(instant);
}

function placePuck(instant) {
  const bar = document.querySelector('[data-tabbar]');
  const puck = bar?.querySelector('[data-puck]');
  const act = bar?.querySelector('.tab[aria-current="page"]');
  if (!puck) return;
  if (!act) { puck.classList.add('none'); return; }
  const wasHidden = puck.classList.contains('none');
  if (instant || wasHidden) puck.style.transition = 'none';
  puck.classList.remove('none');
  puck.style.width = act.offsetWidth + 'px';
  puck.style.transform = `translateX(${act.offsetLeft - 6}px)`;
  puck.style.left = '6px';
  if (instant || wasHidden) requestAnimationFrame(() => { puck.style.transition = ''; });
}

/* ───────── drawer (drag to close, spring) ───────── */
let drawerOpen = false;
let drawerAnim = null;
function wireDrawer() {
  const app = document.getElementById('app');
  const drawer = app.querySelector('[data-drawer]');
  const scrim = app.querySelector('[data-drawer-scrim]');
  let x = -1; // -1 closed, 0 open (fraction of width)
  const apply = (v) => {
    x = v;
    drawer.style.transform = `translate3d(${Math.min(0, v) * (drawer.offsetWidth + 20)}px,0,0)`;
    scrim.style.opacity = String(Math.max(0, 1 + v));
  };
  const setOpen = (open, velocity = 0) => {
    drawerOpen = open;
    drawer.toggleAttribute('inert', !open);
    drawer.setAttribute('aria-hidden', String(!open));
    scrim.classList.toggle('show', open);
    scrim.style.pointerEvents = open ? 'auto' : 'none';
    drawerAnim?.stop();
    drawerAnim = spring({ from: x, to: open ? 0 : -1, velocity, response: 0.38, damping: 1, precision: 0.001, onUpdate: apply });
    if (open) setTimeout(() => drawer.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'center' }), 50);
  };
  on(app, 'click', '[data-drawer-open]', () => { haptic(8); setOpen(true); });
  on(app, 'click', '[data-drawer-close]', () => setOpen(false));
  scrim.addEventListener('click', () => setOpen(false));
  drawer.addEventListener('click', (e) => { if (e.target.closest('a[href^="#/"]')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawerOpen) setOpen(false); });

  // swipe-to-close with velocity projection
  const vt = new VelocityTracker();
  let sx = null; let sy = 0; let start = 0; let dragging = false;
  drawer.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; sx = e.clientX; sy = e.clientY; start = x; dragging = false; vt.reset(); vt.add(e.clientX); drawerAnim?.stop(); });
  drawer.addEventListener('pointermove', (e) => {
    if (sx == null) return;
    const dx = e.clientX - sx;
    if (!dragging) {
      if (Math.abs(dx) < 10 || Math.abs(e.clientY - sy) > Math.abs(dx)) { if (Math.abs(e.clientY - sy) > 10) sx = null; return; }
      dragging = true;
      drawer.setPointerCapture(e.pointerId);
    }
    vt.add(e.clientX);
    apply(Math.min(0, start + dx / drawer.offsetWidth));
  });
  const end = () => {
    if (sx == null) return;
    sx = null;
    if (!dragging) return;
    const v = vt.velocity();
    const projected = x + project(v, 0.994) / drawer.offsetWidth;
    setOpen(projected > -0.45, v / drawer.offsetWidth);
  };
  drawer.addEventListener('pointerup', end);
  drawer.addEventListener('pointercancel', end);
}
export const closeDrawer = () => { if (drawerOpen) document.querySelector('[data-drawer-close]')?.click(); };

/* ───────── hold-to-SOS ───────── */
function wireSos() {
  const btn = document.querySelector('[data-sos]');
  const hint = document.querySelector('[data-sos-hint]');
  const HOLD = 3000;
  let raf = 0; let t0 = 0; let holding = false; let lastSec = 0; let hideHint = 0;
  const setHold = (p) => btn.style.setProperty('--hold', String(p));
  const showHint = (txt, ms = 1600) => {
    hint.textContent = txt;
    hint.classList.add('show');
    clearTimeout(hideHint);
    if (ms) hideHint = setTimeout(() => hint.classList.remove('show'), ms);
  };
  const frame = (now) => {
    if (!holding) return;
    const p = Math.min(1, (now - t0) / HOLD);
    setHold(p);
    const sec = Math.floor((now - t0) / 1000);
    if (sec !== lastSec) { lastSec = sec; haptic(30); }
    if (p >= 1) {
      holding = false;
      btn.classList.remove('holding');
      hint.classList.remove('show');
      setHold(0);
      alerts.trigger({ source: 'hold' });
      return;
    }
    raf = requestAnimationFrame(frame);
  };
  const start = (e) => {
    if (alerts.isActive()) return;
    if (e?.button > 0) return;
    holding = true; t0 = performance.now(); lastSec = 0;
    btn.classList.add('holding');
    haptic(20);
    showHint(t('keepHolding'), 0);
    raf = requestAnimationFrame(frame);
  };
  const cancel = () => {
    if (!holding) return;
    holding = false;
    cancelAnimationFrame(raf);
    btn.classList.remove('holding');
    const from = Number(getComputedStyle(btn).getPropertyValue('--hold')) || 0;
    spring({ from, to: 0, response: 0.3, damping: 1, precision: 0.002, onUpdate: setHold });
    showHint(t('holdSos'));
  };
  btn.addEventListener('pointerdown', (e) => { btn.setPointerCapture?.(e.pointerId); start(e); });
  btn.addEventListener('pointerup', cancel);
  btn.addEventListener('pointercancel', cancel);
  btn.addEventListener('lostpointercapture', cancel);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('click', () => { if (isVisible(alerts.getActive())) alerts.trigger(); });
  btn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } });
  btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') cancel(); });
  alerts.onSos((inc) => {
    const live = isVisible(inc);
    btn.querySelector('.sos-sub').textContent = live ? 'LIVE' : 'HOLD';
    btn.setAttribute('aria-label', live ? 'SOS is active — open status' : t('holdSos'));
  });
}
