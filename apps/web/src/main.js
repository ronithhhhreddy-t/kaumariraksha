// Boot: storage → language → settings/theme → shell → emergency UI → router → service worker.
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/noto-sans-telugu';
import '@fontsource-variable/noto-sans-devanagari';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import 'leaflet/dist/leaflet.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/pages.css';
import './styles/v4.css';
import './styles/redesign.css';
import './styles/v5.css';

import { initStore, flush, add, list } from './core/store.js';
import { initLang, onLang } from './core/i18n.js';
import { settings, seedIfNeeded } from './core/settings.js';
import { setHaptics } from './core/ui.js';
import { buildShell, applyTheme, renderChrome } from './components/shell.js';
import { initEmergencyUi } from './core/emergency-ui.js';
import { startRouter, rerender, setUnlocked } from './router.js';
import { initTriggers } from './core/triggers.js';
import { ensureTicking } from './core/arrival.js';
import { checkReminders } from './core/reminders.js';
import { flowerPolygon } from './components/widgets.js';
import { deviceKey, encryptJSON, sha256 } from './core/crypto.js';
import { initAccount } from './core/account.js';
import { initLive } from './core/live.js';
import { playLaunch } from './core/launch.js';
import { patchSettings } from './core/settings.js';

async function migrateLegacy() {
  // The prototype kept the journal and threat log in localStorage — move them into the encrypted store once.
  try {
    const raw = localStorage.getItem('mother001_journal_entries');
    if (raw) {
      const entries = JSON.parse(raw) || [];
      const key = await deviceKey();
      for (const e of entries) {
        const body = { text: e.text || e.content || '', mood: e.mood || 'safe', severity: e.severity || 1, anonymous: Boolean(e.anonymous), location: e.location || null };
        add('journal', { createdAt: new Date(e.timestamp || e.date || Date.now()).getTime(), hash: await sha256(JSON.stringify(body)), enc: await encryptJSON(key, body), migrated: true }, { append: true });
      }
      localStorage.removeItem('mother001_journal_entries');
    }
    const tl = localStorage.getItem('mother001_threat_logs');
    if (tl) {
      for (const x of JSON.parse(tl) || []) add('threatLog', { kind: x.type || 'threat', createdAt: new Date(x.timestamp || Date.now()).getTime(), migrated: true }, { append: true });
      localStorage.removeItem('mother001_threat_logs');
    }
  } catch (e) { console.warn('legacy migration skipped', e); }
}

async function boot() {
  await initStore();
  initLang();
  // first install → guided onboarding (existing installs already have seeded settings and skip it)
  if (!settings().seeded && !settings().onboarding) patchSettings({ onboarding: { step: 0, done: false, skipped: [] } });
  seedIfNeeded();
  applyTheme();
  setHaptics(settings().haptics !== false);
  document.documentElement.style.setProperty('--flower', flowerPolygon());
  buildShell();
  // Her SOS engine, triggers (mic / motion) and timers never start on a page meant for someone else (a contact's
  // tracking link, the found-a-child page): they start when this tab first shows her own app.
  const external = () => /^#\/(track|found)\//.test(location.hash);
  let ownStarted = false;
  const startOwn = () => { if (ownStarted || external()) return; ownStarted = true; initEmergencyUi(); initTriggers(); ensureTicking(); };
  startOwn();
  window.addEventListener('hashchange', startOwn);
  startRouter();
  playLaunch({ disguise: Boolean(settings().disguise) });
  initAccount();
  initLive(); // live account updates while signed in (never needed for SOS)
  migrateLegacy();
  if (settings().disguise) {
    document.getElementById('manifest-link')?.setAttribute('href', './calc.webmanifest');
    document.querySelector('link[rel="icon"]')?.setAttribute('href', './calc-icon.svg');
  } else if (!/^#\/(track|found)\//.test(location.hash)) checkReminders(); // never on a page meant for someone else

  onLang(() => { renderChrome(); rerender(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (settings().theme === 'auto') { applyTheme(); renderChrome(); } });

  // Vault / disguise auto-lock: 60 s in the background
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); flush(); }
    else if (hiddenAt && Date.now() - hiddenAt > 60_000) {
      window.dispatchEvent(new CustomEvent('m001:autolock'));
      if (settings().disguise) { setUnlocked(false); location.hash = '#/calc'; }
    }
  });
  window.addEventListener('pagehide', flush);

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  document.documentElement.classList.add('booted');
  void list;
}

boot();
