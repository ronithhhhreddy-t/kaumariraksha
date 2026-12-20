// Settings: profile & language, PINs & disguise, offline pack, permissions, demo mode, about & feature status.
import { html, icon, raw, mount, on, toast, haptic, seg, askPin, confirmSheet, fmtDate } from '../core/ui.js';
import { t, L, lang, setLang, LANGS } from '../core/i18n.js';
import * as store from '../core/store.js';
import { settings, setSetting, patchSettings, isDemo } from '../core/settings.js';
import { pageHead, statusTag, ticks, empty } from '../components/widgets.js';
import { applyTheme, renderChrome } from '../components/shell.js';
import { ROUTES, GROUPS, routesInGroup } from '../routes.js';
import { makePinRecord, checkPin, keyFromPinRecord, decryptJSON, encryptJSON } from '../core/crypto.js';
import * as loc from '../core/location.js';
import { enableMotion } from '../core/triggers.js';
import { HELP_POINTS } from '../data/help-points.js';
import { SCHEMES } from '../data/schemes.js';
import { DANGER_SIGNS, VACCINE_VISITS } from '../data/health.js';
import { HELPLINES } from '../data/helplines.js';
import { KB } from '../data/legal-kb.js';
import { config } from '../config.js';
import * as vk from '../core/vault-key.js';

export function applyDisguise(on = settings().disguise) {
  document.getElementById('manifest-link')?.setAttribute('href', on ? './calc.webmanifest' : './manifest.webmanifest');
  document.querySelector('link[rel="icon"]')?.setAttribute('href', on ? './calc-icon.svg' : './icon.svg');
}

/* ═════════════════════════ Profile & language ═════════════════════════ */
export const profile = {
  render(el, { route }) {
    const draw = () => {
      const s = settings();
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-2">
          <section class="card roomy stack">
            <div class="card-title">${icon('user-round')} You</div>
            <label class="field"><span>Name (used in alerts)</span><input class="input" data-set="name" value="${s.name}" maxlength="40"></label>
            <div class="field"><span class="label">Language · భాష · भाषा</span>${seg('lang', LANGS.map((l) => [l.code, l.name]), lang(), { block: true })}</div>
            <div class="field"><span class="label">Theme</span>${seg('theme', [['light', t('lightTheme')], ['dark', t('darkTheme')], ['auto', 'Auto']], s.theme, { block: true })}</div>
            <div class="field"><span class="label">${L({ en: 'Text size', te: 'అక్షర పరిమాణం', hi: 'अक्षर आकार' })}</span>${seg('textScale', [['normal', 'A'], ['large', 'A+'], ['xlarge', 'A++']], s.textScale || 'normal', { block: true })}</div>
            <label class="lrow"><span class="tile">${icon('vibrate')}</span><span class="grow"><b>Vibration feedback</b></span><span class="switch"><input type="checkbox" data-hap ${s.haptics !== false ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span></label>
            <div class="lrow"><span class="tile">${icon('house')}</span><span class="grow"><b>Home location</b><span>${s.home?.label || loc.fmtCoord(s.home)} · used for “Reached home safely”</span></span><button class="btn btn-sm btn-ghost" data-home>Use current</button></div>
          </section>
          <section class="card roomy stack">
            <div class="card-title" data-focus="medical">${icon('heart-pulse')} Medical info for responders</div>
            <div class="form-row">
              <label class="field"><span>Blood group</span><select class="select" data-med="blood">${['', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−'].map((b) => html`<option ${s.medical.blood === b ? 'selected' : ''} value="${b}">${b || 'Not set'}</option>`)}</select></label>
              <label class="field"><span>Allergies</span><input class="input" data-med="allergies" value="${s.medical.allergies}" maxlength="120"></label>
            </div>
            <label class="field"><span>Conditions / medicines</span><input class="input" data-med="conditions" value="${s.medical.conditions}" maxlength="160" placeholder="Pregnant 30 weeks, asthma…"></label>
            <label class="field"><span>Notes</span><textarea class="textarea" data-med="notes" rows="3" maxlength="400">${s.medical.notes}</textarea></label>
            <p class="hint">Included in the incident summary sent to your contacts during an SOS.</p>
          </section>
        </div>
        <div class="grid g-tiles">${routesInGroup('settings').filter((r) => r.path !== '/settings').map((r) => html`<a class="card ftile" href="#${r.path}" style="min-height:130px"><div class="top"><span class="tile lg">${icon(r.icon)}</span><span class="go">${icon('arrow-up-right')}</span></div><div><h3>${L(r.title)}</h3><p>${L(r.desc)}</p></div></a>`)}</div>
        <section class="card">
          <div class="card-head"><h2 class="card-title">${icon('trash-2')} Erase everything</h2></div>
          <p class="small ink2">Deletes all data on this phone: contacts, journal, recordings, vault, settings. This cannot be undone.</p>
          <button class="btn btn-ghost mt-3" data-wipe style="color:var(--accent)">${icon('trash-2')} Erase all data</button>
        </section>
      </div>`);
    };
    draw();
    let tmr;
    const offs = [
      on(el, 'input', '[data-set]', (e, i) => { clearTimeout(tmr); tmr = setTimeout(() => setSetting(i.dataset.set, i.value.trim().slice(0, 40) || 'Me'), 300); }),
      on(el, 'input', '[data-med]', (e, i) => { clearTimeout(tmr); tmr = setTimeout(() => setSetting('medical', { ...settings().medical, [i.dataset.med]: i.value.slice(0, 400) }), 300); }),
      on(el, 'change', '[data-med]', (e, i) => setSetting('medical', { ...settings().medical, [i.dataset.med]: i.value.slice(0, 400) })),
      on(el, 'change', '[data-hap]', (e, i) => setSetting('haptics', i.checked)),
      on(el, 'click', '[data-home]', async () => { const f = await loc.locate(); setSetting('home', { lat: f.lat, lng: f.lng, label: f.demo ? 'Simulated location' : loc.fmtCoord(f) }); toast('Home location saved', 'ok'); draw(); }),
      on(el, 'click', '[data-wipe]', async () => {
        if (!(await confirmSheet({ title: 'Erase all data?', message: 'Everything stored by MOTHER:001 on this phone will be permanently deleted. This cannot be undone.', okLabel: 'Erase everything', danger: true }))) return;
        await store.wipeAll();
        location.hash = '#/home';
        location.reload();
      }),
    ];
    el.addEventListener('segchange', (e) => {
      if (e.detail.name === 'lang') setLang(e.detail.value);
      if (e.detail.name === 'theme') { setSetting('theme', e.detail.value); applyTheme(e.detail.value); renderChrome(); }
      if (e.detail.name === 'textScale') { setSetting('textScale', e.detail.value); document.documentElement.dataset.textScale = e.detail.value; }
    });
    return () => { clearTimeout(tmr); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ PINs & disguise ═════════════════════════ */
async function newPin(title) {
  const a = await askPin({ title, sub: 'Choose 4 digits' });
  if (a == null) return null;
  const b = await askPin({ title: 'Confirm PIN', sub: 'Type it again' });
  if (b == null) return null;
  if (a !== b) { toast('PINs did not match — try again', 'bad'); return null; }
  return a;
}

/** Re-encrypt PIN-protected data when the real PIN changes. */
async function rekey(oldPin, oldRec, newRec, newPinValue) {
  const oldKey = await keyFromPinRecord(oldPin, oldRec);
  const newKey = await keyFromPinRecord(newPinValue, newRec);
  for (const n of store.list('vaultNotes')) {
    const body = await decryptJSON(oldKey, n.enc).catch(() => null);
    if (body) store.patch('vaultNotes', n.id, { enc: await encryptJSON(newKey, body) });
  }
  const sp = store.get('safetyPlanEnc');
  if (sp) { const body = await decryptJSON(oldKey, sp).catch(() => null); if (body) store.set('safetyPlanEnc', await encryptJSON(newKey, body)); }
}

export async function setDemoPins() {
  const pins = { real: await makePinRecord('1234'), duress: await makePinRecord('9999') };
  setSetting('pins', pins);
}

export const security = {
  render(el, { route }) {
    const draw = () => {
      const s = settings();
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-2">
          <section class="card roomy stack">
            <div class="row between"><div class="card-title">${icon('key-round')} Real PIN</div>${s.pins?.real ? html`<span class="tag tag-ok">Set</span>` : html`<span class="tag tag-danger">Not set</span>`}</div>
            <p class="small ink2">Opens the vault and the calculator disguise, and cancels an SOS. Stored only as a salted PBKDF2 hash (250,000 rounds) — never in plain text.</p>
            <button class="btn" data-real>${icon('key-round')} ${s.pins?.real ? 'Change real PIN' : 'Set real PIN'}</button>
          </section>
          <section class="card grad g-rose roomy stack">
            <div class="row between"><div class="hero-title" style="font-size:1.3rem">Duress PIN</div>${s.pins?.duress ? html`<span class="badge light">Set</span>` : html`<span class="badge light">Not set</span>`}</div>
            <p style="opacity:.85" class="small">If someone forces you to unlock or cancel: this PIN looks like it works — it shows “SOS cancelled” or an innocent-looking vault — but silently sends an SOS.</p>
            <button class="btn btn-white" data-duress ${s.pins?.real ? '' : 'disabled'}>${icon('shield-alert')} ${s.pins?.duress ? 'Change duress PIN' : 'Set duress PIN'}</button>
          </section>
        </div>
        <section class="card roomy">
          <div class="row between"><div class="row" style="gap:14px"><span class="avatar lg" style="--av:#1c1c1e">${icon('calculator')}</span><div><b class="h3">Disguise as calculator</b><p class="small muted">The app opens as a working calculator. Type your real PIN and press “=” to open the vault.</p></div></div>
          <span class="switch accent"><input type="checkbox" data-disguise ${s.disguise ? 'checked' : ''} ${s.pins?.real ? '' : 'disabled'} aria-label="Disguise as calculator"><span class="track"></span><span class="knob"></span></span></div>
          <div class="row wrap mt-4"><a class="btn btn-ghost btn-sm" href="#/calc">${icon('eye')} Preview the calculator</a><span class="small muted">When installed as an app, the icon and name change to “Calculator”. Duress PIN + “=” opens a decoy and sends a silent SOS.</span></div>
          ${!s.pins?.real ? html`<p class="hint mt-3">Set a real PIN first.</p>` : ''}
        </section>
        <section class="card soft"><div class="row-top"><span class="tile">${icon('lock')}</span><p class="small ink2">The vault locks itself after 60 seconds in the background. Journal entries and recordings are encrypted with a device key that cannot be exported; vault notes and the safety plan are encrypted with your PIN key.</p></div></section>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-real]', async () => {
        const pins = settings().pins || {};
        let oldPin = null;
        if (pins.real) {
          oldPin = await askPin({ title: 'Current PIN', sub: 'Enter your current real PIN' });
          if (oldPin == null) return;
          const vr = await vk.verifyPin(oldPin);
          if (vr === 'locked') { toast(vk.lockMessage(), 'bad'); return; }
          if (vr !== 'real') { toast('Wrong PIN', 'bad'); return; }
        }
        const p = await newPin('New real PIN');
        if (!p) return;
        if (pins.duress && (await checkPin(p, pins.duress))) { toast('Real and duress PINs must be different', 'bad'); return; }
        const rec = await makePinRecord(p);
        if (oldPin) await rekey(oldPin, pins.real, rec, p);
        setSetting('pins', { ...pins, real: rec });
        vk.lock();
        toast('Real PIN saved', 'ok', { iconName: 'key-round' });
        draw();
      }),
      on(el, 'click', '[data-duress]', async () => {
        const pins = settings().pins || {};
        const p = await newPin('Duress PIN');
        if (!p) return;
        if (await checkPin(p, pins.real)) { toast('Duress PIN must be different from the real PIN', 'bad'); return; }
        setSetting('pins', { ...pins, duress: await makePinRecord(p) });
        toast('Duress PIN saved', 'ok', { iconName: 'shield-alert' });
        draw();
      }),
      on(el, 'change', '[data-disguise]', (e, i) => { setSetting('disguise', i.checked); applyDisguise(i.checked); toast(i.checked ? 'Disguise on — the app will open as a calculator' : 'Disguise off', 'ok', { iconName: 'calculator' }); if (i.checked) sessionStorage.setItem('m001_unlocked', '1'); }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Offline pack ═════════════════════════ */
export const offlinePack = {
  async render(el, { route }) {
    let busy = false;
    const draw = async () => {
      const s = settings();
      const est = await navigator.storage?.estimate?.().catch(() => null);
      const persisted = await navigator.storage?.persisted?.().catch(() => false);
      const items = [
        ['map-pin', 'Help points (Visakhapatnam + Araku road)', HELP_POINTS.length],
        ['phone-call', 'National helplines', HELPLINES.length],
        ['landmark', 'Schemes', SCHEMES.length],
        ['heart-pulse', 'Danger signs', DANGER_SIGNS.length],
        ['syringe', 'Vaccination visits', VACCINE_VISITS.length],
        ['scale', 'Legal summaries', KB.length],
      ];
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-hero">
          <section class="card grad g-mint roomy score-card">
            <div><div class="hero-title">${s.offlinePack ? 'Saved on this phone' : 'Not saved yet'}</div><div class="hero-sub">${s.offlinePack ? `Last updated ${fmtDate(s.offlinePack.at, lang(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Download once on Wi-Fi'}</div></div>
            <div class="score-row"><span class="big"><span>${est ? (est.usage / 1048576).toFixed(1) : '—'}</span><span class="dim"> MB</span></span><span class="score-label">${persisted ? 'Protected from clean-up' : 'May be cleared if storage is low'}</span></div>
            ${ticks(s.offlinePack ? 100 : 0, { count: 40 })}
            <div class="row wrap"><button class="btn btn-white btn-lg" data-dl ${busy ? 'disabled' : ''}>${icon(busy ? 'loader-circle' : 'download')} ${busy ? 'Saving…' : s.offlinePack ? 'Update pack' : 'Download pack'}</button>${!persisted ? html`<button class="btn btn-glass" data-persist>${icon('shield-check')} Keep data safe</button>` : ''}</div>
          </section>
          <section class="card"><div class="card-head"><h2 class="card-title">${icon('package')} In the pack</h2></div>
            <div class="list">${items.map(([ic, l, n]) => html`<div class="lrow"><span class="tile">${icon(ic)}</span><span class="grow"><b>${l}</b></span><span class="val">${n}</span></div>`)}
              <div class="lrow"><span class="tile">${icon('map')}</span><span class="grow"><b>Map tiles you have viewed</b><span>Up to 600 tiles kept · OpenStreetMap does not allow bulk downloads</span></span></div></div></section>
        </div>
        <section class="card soft"><div class="row-top"><span class="tile warn">${icon('triangle-alert')}</span><p class="small ink2">Help-point pins and names are demo data and must be verified with official sources before public use. Every scheme and helpline shows its source.</p></div></section>
      </div>`);
    };
    await draw();
    const offs = [
      on(el, 'click', '[data-dl]', async () => {
        busy = true; await draw();
        // Loading every page once lets the service worker cache all app code for offline use.
        await Promise.allSettled([...new Set(ROUTES.map((r) => r.load))].map((l) => l()));
        setSetting('offlinePack', { at: Date.now(), version: config.version });
        busy = false;
        toast('Offline pack saved', 'ok', { iconName: 'download' });
        await draw();
      }),
      on(el, 'click', '[data-persist]', async () => { const ok = await navigator.storage?.persist?.(); toast(ok ? 'Your data is protected from automatic clean-up' : 'The browser did not allow it — install the app to improve this', ok ? 'ok' : 'warn'); draw(); }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Permissions ═════════════════════════ */
const PERMS = [
  { id: 'microphone', icon: 'mic', title: 'Microphone', why: 'Safe Mode sound detection, voice SOS and SOS evidence recording. Audio is analysed on the phone.' },
  { id: 'geolocation', icon: 'locate-fixed', title: 'Location', why: 'Shared only during an SOS, a trip or after missed check-ins. Also powers the safety score and compass.' },
  { id: 'notifications', icon: 'bell', title: 'Notifications', why: 'Vaccine reminders and safety check-ins.' },
  { id: 'camera', icon: 'camera', title: 'Camera', why: 'Number plates, MCP card and document photos.' },
  { id: 'motion', icon: 'vibrate', title: 'Motion sensors', why: 'Shake SOS and the false-alarm filter (fall / snatch detection).' },
];
export const permissions = {
  async render(el, { route }) {
    const state = {};
    const query = async () => {
      for (const p of PERMS) {
        if (p.id === 'motion') { state.motion = typeof DeviceMotionEvent === 'undefined' ? 'unsupported' : typeof DeviceMotionEvent.requestPermission === 'function' ? 'prompt' : 'granted'; continue; }
        if (p.id === 'notifications' && 'Notification' in window) { state.notifications = Notification.permission === 'default' ? 'prompt' : Notification.permission; continue; }
        try { state[p.id] = (await navigator.permissions.query({ name: p.id })).state; } catch { state[p.id] = 'unknown'; }
      }
    };
    const draw = async () => {
      await query();
      const s = settings();
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="list">${PERMS.map((p) => {
          const st = state[p.id];
          return html`<div class="card lrow" style="padding:16px"><span class="tile lg ${st === 'granted' ? 'ok' : st === 'denied' ? 'accent' : ''}">${icon(p.icon)}</span>
            <span class="grow"><b>${p.title}</b><span>${p.why}</span></span>
            <span class="tag ${st === 'granted' ? 'tag-ok' : st === 'denied' ? 'tag-danger' : 'tag-plan'}">${st}</span>
            ${st !== 'granted' && st !== 'unsupported' ? html`<button class="btn btn-sm" data-ask="${p.id}">${st === 'denied' ? 'How to fix' : 'Allow'}</button>` : ''}</div>`;
        })}</div>
        <section class="card">
          <label class="lrow"><span class="tile sky">${icon('map-pin')}</span><span class="grow"><b>Use simulated location (Visakhapatnam)</b><span>On for demos anywhere. Turn off to use your real GPS.</span></span><span class="switch"><input type="checkbox" data-sim ${s.useDemoLocation ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span></label>
        </section>
        <section class="card soft"><div class="row-top"><span class="tile">${icon('shield-check')}</span><p class="small ink2">Microphone, motion and camera need HTTPS (or localhost). If something is denied, every feature has a fallback: buttons instead of voice, typed plate numbers, simulated location.</p></div></section>
      </div>`);
    };
    await draw();
    const offs = [
      on(el, 'click', '[data-ask]', async (e, b) => {
        const id = b.dataset.ask;
        if (state[id] === 'denied') { toast('Open the browser site settings (lock icon in the address bar) and allow it', 'info', { ms: 5000 }); return; }
        try {
          if (id === 'microphone') (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t2) => t2.stop());
          if (id === 'camera') (await navigator.mediaDevices.getUserMedia({ video: true })).getTracks().forEach((t2) => t2.stop());
          if (id === 'geolocation') await new Promise((res) => navigator.geolocation.getCurrentPosition(res, res, { timeout: 8000 }));
          if (id === 'notifications') await Notification.requestPermission();
          if (id === 'motion') await enableMotion();
        } catch { /* denied */ }
        draw();
      }),
      on(el, 'change', '[data-sim]', (e, i) => { setSetting('useDemoLocation', i.checked); loc.setSimulated(null); toast(i.checked ? 'Using simulated Visakhapatnam location' : 'Using your real GPS', 'ok'); }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Demo mode ═════════════════════════ */
const SCRIPT = [
  ['Voice SOS', '#/shield/voice', 'Type “kapadandi kapadandi” in practice mode'],
  ['False-alarm filter', '#/shield/safe-mode', 'TV scream → ignored; scream + shake at night → countdown'],
  ['Safe Map + score', '#/map', 'Switch time to 10 pm, tap the map, start check-ins'],
  ['Zero-signal mode', '#/shield/offline', 'Simulate no signal, compass, queued SMS, relay'],
  ['Phone Privacy Check', '#/private/privacy-check', 'Answer the guided checks → advice'],
  ['Hidden Camera Check', '#/private/camera-check', 'Tick the places, try the torch glint method'],
  ['Scam checker', '#/sakhi/scam', 'Try the “digital arrest” example'],
  ['Calculator disguise', '#/calc', 'Type 1234 then = (demo PINs)'],
  ['Hold-to-SOS', '#/shield/sos', 'Hold 3 s → all five actions tick'],
];
export const demo = {
  render(el, { route }) {
    const draw = () => {
      const s = settings();
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-hero">
          <section class="card grad ${s.demo ? 'g-peach' : 'g-dusk'} roomy stack">
            <div class="row between"><div><div class="hero-title">${s.demo ? 'Demo mode is ON' : 'Demo mode is OFF'}</div><div class="hero-sub" style="color:rgba(255,255,255,.75)">${s.demo ? '112, 108 and 181 are never dialled. Actions go to your test number or are simulated.' : 'Real emergency numbers will be called.'}</div></div>
            <span class="switch"><input type="checkbox" data-demo ${s.demo ? 'checked' : ''} aria-label="Demo mode"><span class="track"></span><span class="knob"></span></span></div>
            <label class="field"><span style="color:rgba(255,255,255,.8)">Test phone number (calls, SMS and WhatsApp go here)</span><input class="input" data-phone value="${s.demoPhone}" inputmode="tel" placeholder="+91 9XXXX XXXXX — your own phone" maxlength="16"></label>
            <p class="small" style="opacity:.75">Leave empty to simulate every call and message on screen only.</p>
          </section>
          <section class="card stack">
            <label class="lrow"><span class="tile">${icon('timer')}</span><span class="grow"><b>Fast timers</b><span>Escalation every 20 s, check-ins every 30 s, short walks</span></span><span class="switch"><input type="checkbox" data-fast ${s.fastDemo ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span></label>
            <label class="lrow"><span class="tile">${icon('map-pin')}</span><span class="grow"><b>Simulated location</b><span>Visakhapatnam, wherever you are</span></span><span class="switch"><input type="checkbox" data-sim ${s.useDemoLocation ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span></label>
            <div class="lrow"><span class="tile">${icon('key-round')}</span><span class="grow"><b>Demo PINs</b><span>Real 1234 · duress 9999</span></span><button class="btn btn-sm" data-pins>${s.pins?.real ? 'Reset to demo PINs' : 'Use demo PINs'}</button></div>
            <div class="lrow"><span class="tile">${icon('rotate-ccw')}</span><span class="grow"><b>Reset demo activity</b><span>Clears SOS history, reports, chat, trips and queues</span></span><button class="btn btn-sm btn-ghost" data-reset>Reset</button></div>
          </section>
        </div>
        <section class="card">
          <div class="card-head"><h2 class="card-title">${icon('scroll-text')} Demo script</h2><span class="chip">${SCRIPT.length} scenes</span></div>
          <div class="grid g-2">${SCRIPT.map(([n, href, d], i) => html`<a class="lrow" href="${href}"><span class="tile ink">${i + 1}</span><span class="grow"><b>${n}</b><span>${d}</span></span>${icon('chevron-right', 'class="chev"')}</a>`)}</div>
        </section>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'change', '[data-demo]', async (e, i) => {
        if (!i.checked && !(await confirmSheet({ title: 'Turn off demo mode?', message: 'SOS will call 112 and message your real trusted contacts. Only do this on a phone you will really use.', okLabel: 'Turn off demo', danger: true }))) { i.checked = true; return; }
        setSetting('demo', i.checked); renderChrome(); draw();
      }),
      on(el, 'change', '[data-phone]', (e, i) => {
        const v = i.value.trim();
        if (v && !/^\+?\d{8,15}$/.test(v.replace(/[\s-]/g, ''))) { toast('Enter 8–15 digits, optionally starting with +', 'warn'); return; }
        setSetting('demoPhone', v); toast(v ? 'Test number saved' : 'Test number cleared — everything is simulated', 'ok');
      }),
      on(el, 'change', '[data-fast]', (e, i) => setSetting('fastDemo', i.checked)),
      on(el, 'change', '[data-sim]', (e, i) => { setSetting('useDemoLocation', i.checked); loc.setSimulated(null); }),
      on(el, 'click', '[data-pins]', async () => { await setDemoPins(); vk.lock(); toast('Demo PINs set: 1234 real, 9999 duress', 'ok', { iconName: 'key-round' }); draw(); }),
      on(el, 'click', '[data-reset]', async () => {
        if (!(await confirmSheet({ title: 'Reset demo activity?', message: 'SOS history, recordings, reports, chat, trips and queued SMS on this phone will be deleted.', okLabel: 'Reset', danger: true }))) return;
        for (const k of ['incidents', 'reports', 'chat', 'trips', 'smsQueue', 'threatLog', 'checkins', 'nightRequests', 'qrScans', 'testAlerts', 'gaspLog', 'walks', 'scamChecks']) store.set(k, []);
        store.set('arrivalTimer', null); store.set('timeSim', null); store.set('checkinMissed', 0);
        toast('Demo activity cleared', 'ok');
      }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ About & feature status ═════════════════════════ */
export const about = {
  render(el, { route }) {
    const visible = ROUTES.filter((r) => !r.hidden);
    const n = (s) => visible.filter((r) => r.status === s).length;
    mount(el, html`<div class="page">
      ${pageHead(route)}
      <div class="grid g-hero">
        <section class="card grad g-rose roomy score-card">
          <div><div class="hero-title">MOTHER:001</div><div class="hero-sub">${t('tagline')} · v${config.version}</div></div>
          <div class="score-row"><span class="big"><span data-count="${visible.length}">0</span><span class="dim"> pages</span></span><span class="score-label">every one in the menu</span></div>
          ${ticks((n('ok') / visible.length) * 100, { count: 40 })}
          <div class="score-foot"><span>${t('worksToday')}: <b>${n('ok')}</b></span><span>${t('demoTag')}: <b>${n('demo')}</b></span><span>${t('androidOnly')}: <b>${n('android')}</b></span></div>
        </section>
        <section class="card"><div class="card-head"><h2 class="card-title">${icon('shield-check')} Privacy & safety</h2></div>
          <ul class="stack-sm small ink2" style="list-style:disc;padding-left:18px">
            <li>Location is shared only during an SOS, a trip or after missed check-ins.</li>
            <li>Sound is analysed on the phone; nothing is uploaded.</li>
            <li>Health features give guidance, not a diagnosis — see a doctor or call 108.</li>
            <li>Legal answers cite their source and are not legal advice — NALSA 15100.</li>
            <li>Help points, schemes and helplines carry a source and need re-verification before launch.</li>
            <li>No personal details in lost-child QR codes. Demo data is always labelled.</li>
          </ul>
          <div class="row wrap mt-3"><a class="btn btn-soft" href="#/welcome">${icon('rotate-ccw')} Replay onboarding</a></div></section>
      </div>
      ${GROUPS.filter((g) => g.id !== 'home').map((g) => html`<section class="card">
        <div class="card-head"><h2 class="card-title">${icon(g.icon)} ${L(g.title)}</h2></div>
        <div class="list">${routesInGroup(g.id).map((r) => html`<a class="lrow plain" href="#${r.path}"><span class="tile">${icon(r.icon)}</span><span class="grow"><b>${L(r.title)}</b><span>${L(r.desc)}</span></span>${statusTag(r.status)}</a>`)}</div>
      </section>`)}
      <section class="card"><div class="card-head"><h2 class="card-title">${icon('smartphone')} Needs the Android app (Capacitor)</h2></div>
        <div class="pills wrap">${['Power-button SOS', 'Background / screen-off listening', 'Bluetooth relay', 'Tracker scan', 'Sending SMS without opening the SMS app', 'Background geofences', 'Mock-location check'].map((x) => html`<span class="chip">${x}</span>`)}</div>
        <p class="small muted mt-3">Each has a clearly labelled simulator in the web version.</p></section>
      <section class="card soft"><p class="small ink2">Maps © OpenStreetMap contributors · Icons: Lucide (ISC) · Fonts: Plus Jakarta Sans, Inter Tight, Noto Sans Telugu & Devanagari (OFL). Built with Vite.</p></section>
    </div>`);
  },
};

export { raw, haptic, empty };
