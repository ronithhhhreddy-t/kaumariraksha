// Small hash router (#/shield/sos). Lazy-loads page modules, runs cleanup, staggers entrance motion,
// keeps Recent pages, moves focus to the page title for screen readers, and enforces the disguise gate.
import { matchRoute } from './routes.js';
import { closeAllSheets, wireSegs } from './core/ui.js';
import { L, t } from './core/i18n.js';
import { settings, setSetting } from './core/settings.js';
import { setActive } from './components/shell.js';
import { isDecoy, onVault } from './core/vault-key.js';

let cleanup = null;
let seq = 0;
let view = null;

export const navigate = (path) => { if (location.hash !== '#' + path) location.hash = path; else render(); };
export const rerender = () => render({ keepScroll: true });

export const isUnlocked = () => sessionStorage.getItem('m001_unlocked') === '1';
export const setUnlocked = (v) => (v ? sessionStorage.setItem('m001_unlocked', '1') : sessionStorage.removeItem('m001_unlocked'));

export function startRouter() {
  view = document.getElementById('view');
  window.addEventListener('hashchange', () => render());
  // leaving the decoy (lock / auto-lock) restores the normal shell
  onVault(() => document.body.classList.toggle('bare', isDecoy() && location.hash === '#/vault'));
  render();
}

function scrollTop() {
  const main = document.querySelector('[data-main]');
  if (main) main.scrollTop = 0;
  window.scrollTo(0, 0);
}

async function render({ keepScroll = false } = {}) {
  let path = (location.hash || '#/home').slice(1).split('?')[0] || '/home';
  if (!path.startsWith('/')) path = '/' + path;
  const focus = new URLSearchParams((location.hash.split('?')[1] || '')).get('focus');
  // pages for other people (a contact's tracking link, the found-a-child page) never show the disguise or her app
  const external = path.startsWith('/track/') || path.startsWith('/found');
  if (!external && settings().disguise && !isUnlocked() && !isDecoy() && !path.startsWith('/calc')) {
    location.replace('#/calc');
    return;
  }
  // A duress unlock only ever shows the decoy vault — never the rest of the app.
  if (isDecoy() && path !== '/vault' && !path.startsWith('/calc') && !external) {
    location.replace('#/vault');
    return;
  }
  const m = matchRoute(path) || matchRoute('/home');
  // first install: guided onboarding before the app (existing installs have no onboarding record and skip it)
  const ob = settings().onboarding;
  if (ob && !ob.done && !m.route.public) { location.replace('#/welcome'); return; }
  const token = ++seq;
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;
  closeAllSheets();
  document.body.classList.toggle('bare', Boolean(m.route.bare) || (isDecoy() && m.route.path === '/vault'));
  document.body.dataset.route = m.route.path;
  setActive(m.route, false, focus);
  view.setAttribute('aria-busy', 'true');

  let page;
  try {
    page = await m.route.load();
  } catch (e) {
    console.error(e);
    view.innerHTML = '<div class="card"><b>Could not load this page.</b><p class="muted">If you are offline, open it once online so it is cached.</p></div>';
    view.removeAttribute('aria-busy');
    return;
  }
  if (token !== seq) return;
  const prevScroll = document.querySelector('[data-main]')?.scrollTop || window.scrollY;
  view.innerHTML = '';
  try {
    const res = await page.render(view, { params: m.params, route: m.route, rerender });
    if (token !== seq) { if (typeof res === 'function') res(); return; }
    cleanup = typeof res === 'function' ? res : null;
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card"><b>Something went wrong on this page.</b><p class="muted small">Go back and try again. Your SOS button and saved data are not affected.</p></div>`;
  }
  view.removeAttribute('aria-busy');
  if (!keepScroll) {
    scrollTop();
    view.querySelector('[data-page-title]')?.focus({ preventScroll: true });
  } else {
    const main = document.querySelector('[data-main]');
    if (main && matchMedia('(min-width:1024px)').matches) main.scrollTop = prevScroll; else window.scrollTo(0, prevScroll);
  }
  wireSegs(view);
  if (focus) {
    const target = view.querySelector(`[data-focus="${CSS.escape(focus)}"]`);
    if (target) {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || settings().reduceMotion;
      target.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
      target.classList.add('focus-flash');
      setTimeout(() => target.classList.remove('focus-flash'), 1600);
    }
  }
  document.title = m.route.bare && m.route.path === '/calc' ? 'Calculator' : isDecoy() ? 'Files' : `${L(m.route.title)} · MOTHER:001`;

  if (!m.route.hidden) {
    const recent = [m.route.path, ...(settings().recent || []).filter((p) => p !== m.route.path)].slice(0, 6);
    setSetting('recent', recent);
  }
}

export { t };
