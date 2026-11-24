// Boot: storage → language → settings/theme → shell → emergency UI → router → service worker.
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/noto-sans-telugu';
import '@fontsource-variable/noto-sans-devanagari';
import 'leaflet/dist/leaflet.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/pages.css';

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
  seedIfNeeded();
  applyTheme();
  setHaptics(settings().haptics !== false);
  document.documentElement.style.setProperty('--flower', flowerPolygon());
  buildShell();
  initEmergencyUi();
  startRouter();
  initTriggers();
  ensureTicking();
  migrateLegacy();
  if (settings().disguise) {
    document.getElementById('manifest-link')?.setAttribute('href', './calc.webmanifest');
    document.querySelector('link[rel="icon"]')?.setAttribute('href', './calc-icon.svg');
  } else checkReminders();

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
