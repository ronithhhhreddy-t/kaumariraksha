// App shell: desktop icon rail + sidebar tree, phone top bar + bottom tab bar + menu drawer,
// and the floating hold-to-SOS button that is on every screen.
import { GROUPS, ROUTES, routesInGroup, routeByPath } from '../routes.js';
import { html, icon, raw, seg, wireSegs, refreshSegs, haptic, on, toast } from '../core/ui.js';
import { t, L, lang, setLang, LANGS } from '../core/i18n.js';
import { settings, setSetting, isDemo } from '../core/settings.js';
import * as store from '../core/store.js';
import * as alerts from '../core/alerts.js';
import { spring, project, VelocityTracker } from '../core/spring.js';
import { avatar } from './widgets.js';
import { badgeCounts } from '../core/badges.js';

const TABS = ['shield', 'map', 'mother', 'yojana', 'sakhi'];
let currentRoute = null;

export function applyTheme(theme = settings().theme) {
  const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#09090c' : '#f2f0ed');
  document.documentElement.dataset.scale = settings().scale || 'normal';
}

/* ───────── tree (sidebar + drawer) ───────── */
function treeHtml() {
  const s = settings();
  const counts = badgeCounts();
  const open = s.treeOpen || {};
  const starred = (s.starred || []).map(routeByPath).filter(Boolean);
  const recent = (s.recent || []).map(routeByPath).filter(Boolean).slice(0, 5);
  return html`
    <div class="tree-section-label">${icon('star', 'style="width:12px;height:12px;display:inline;vertical-align:-1px"')} ${t('starred')}</div>
    <div class="tree-mini">${starred.map((r) => html`<a href="#${r.path}">${L(r.title)}</a>`)}</div>
    <div class="tree-section-label">${icon('clock', 'style="width:12px;height:12px;display:inline;vertical-align:-1px"')} ${t('recent')}</div>
    ${recent.length ? html`<div class="tree-mini">${recent.map((r) => html`<a href="#${r.path}">${L(r.title)}</a>`)}</div>` : html`<p class="tree-empty">${t('noRecent')}</p>`}
    <div class="tree" style="margin-top:10px">
      <a class="tree-link" href="#/home" data-path="/home">${icon('house')}<span>${L(GROUPS[0].title)}</span></a>
      ${GROUPS.slice(1).map((g) => {
        const items = routesInGroup(g.id);
        const isOpen = open[g.id] !== false;
        const groupCount = items.reduce((n, r) => n + (counts[r.path] || 0), 0);
        return html`
          <button class="tree-toggle" aria-expanded="${isOpen}" data-group="${g.id}">
            ${icon(g.icon)}<span>${L(g.title)}</span>
            ${groupCount && !isOpen ? html`<span class="count">${groupCount}</span>` : ''}
            ${icon('chevron-down', 'class="chev"')}
          </button>
          <div class="tree-children ${isOpen ? '' : 'collapsed'}" data-children="${g.id}"><div>
            ${items.map((r) => html`<a class="tree-link" href="#${r.path}" data-path="${r.path}">${icon(r.icon)}<span>${L(r.title)}</span>${counts[r.path] ? html`<span class="count">${counts[r.path]}</span>` : ''}</a>`)}
          </div></div>`;
      })}
    </div>`;
}

function wireTree(root) {
  on(root, 'click', '.tree-toggle', (e, b) => {
    const id = b.dataset.group;
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open));
    root.querySelector(`[data-children="${id}"]`)?.classList.toggle('collapsed', !open);
    setSetting('treeOpen', { ...(settings().treeOpen || {}), [id]: open });
  });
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
  wireTree(app.querySelector('[data-drawer]'));
  wireDrawer();
  wireSos();
  wireTopbar();

  store.subscribe('*', (name) => {
    if (['contacts', 'checkinMissed', 'smsQueue', 'applications', 'children', 'vaccineGiven', 'settings'].includes(name)) scheduleChrome();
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
    <a class="brand-mark" href="#/home" aria-label="MOTHER:001 home">M</a>
    ${GROUPS.slice(0, 6).map((g) => {
      const has = routesInGroup(g.id).some((r) => counts[r.path]);
      return html`<a class="rail-btn" href="#${g.path}" data-group="${g.id}" aria-label="${L(g.title)}">${icon(g.icon)}<span class="tip">${L(g.title)}</span>${has ? html`<span class="dot"></span>` : ''}</a>`;
    })}
    <span class="grow"></span>
    <a class="rail-btn" href="#/settings" data-group="settings" aria-label="${L(GROUPS[6].title)}">${icon('settings')}<span class="tip">${L(GROUPS[6].title)}</span></a>
  `);

  app.querySelector('[data-sidebar]').innerHTML = String(html`
    <div style="padding:8px 12px 4px"><div class="brand-name" style="font-weight:800;letter-spacing:-.02em;font-size:16px">MOTHER<span>:001</span></div><div class="xs muted">${t('tagline')}</div></div>
    ${treeHtml()}`);
  app.querySelector('[data-drawer]').innerHTML = String(html`
    <div class="drawer-head"><div class="row"><span class="brand-mark">M</span><div><div class="brand-name" style="font-weight:800">MOTHER<span>:001</span></div><div class="xs muted">${t('tagline')}</div></div></div>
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
    <div class="lang-switch seg" data-seg="lang" role="group" aria-label="Language">
      <span class="seg-thumb" aria-hidden="true"></span>
      ${LANGS.map((l) => html`<button type="button" data-v="${l.code}" aria-pressed="${l.code === lang()}" aria-label="${l.name}">${l.label}</button>`)}
    </div>
    <button class="ib" data-theme-toggle aria-label="Switch theme">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon-star')}</button>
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
export function setActive(route, instant = false) {
  currentRoute = route;
  const app = document.getElementById('app');
  app.querySelectorAll('[data-path]').forEach((a) => {
    if (a.dataset.path === route.path) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  app.querySelectorAll('.rail-btn').forEach((a) => a.setAttribute('aria-current', String(a.dataset.group === route.group)));
  app.querySelectorAll('.tab').forEach((a) => {
    if (a.dataset.group === route.group) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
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
      alerts.trigger({ source: 'button' });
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
  btn.addEventListener('click', () => { if (alerts.isActive() && !alerts.getActive()?.silent) alerts.trigger(); });
  btn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } });
  btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') cancel(); });
  alerts.onSos((inc) => {
    const live = inc && !inc.silent;
    btn.querySelector('.sos-sub').textContent = live ? 'LIVE' : 'HOLD';
    btn.setAttribute('aria-label', live ? 'SOS is active — open status' : t('holdSos'));
  });
}
