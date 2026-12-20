// Shield (1/2): overview, SOS, voice SOS + code word, Safe Mode (false-alarm filter), Walk With Me, fake call.
import { html, icon, raw, mount, on, toast, haptic, openSheet, openTakeover, clock, fmtTime, ago, seg, esc, downloadBlob } from '../core/ui.js';
import { t, L, lang, speechLang, LANGS } from '../core/i18n.js';
import * as store from '../core/store.js';
import { settings, setSetting, isDemo } from '../core/settings.js';
import * as alerts from '../core/alerts.js';
import { openStatus, startCountdown, askCheckin, cancelFlow, stepsHtml, stepTitle } from '../core/emergency-ui.js';
import * as engine from '../core/sos-engine.js';
import { agent } from '@mother/core';
import { pageHead, groupTiles, ticks, dialSvg, setDial, empty, avatar } from '../components/widgets.js';
import { listen, speak, stopSpeaking, canListen, canSpeak, matchKeyword, tokenMatch, SOS_KEYWORDS } from '../core/voice.js';
import { startMic, pagePlayingMedia } from '../ai/sound.js';
import { evaluate, isNight } from '../ai/fusion.js';
import { motionSnapshot, simulateMotion, enableMotion } from '../core/triggers.js';
import { scoreHere } from '../core/reports.js';
import { PLACES } from '../data/help-points.js';
import * as loc from '../core/location.js';
import { post, extractReply, n8nEnabled } from '../core/n8n.js';
import { deviceKey, decryptBytes } from '../core/crypto.js';
import { spring } from '../core/spring.js';

/* ───────── shared: press-and-hold binding ───────── */
function bindHold(btn, onDone, { ms = 3000, hint } = {}) {
  let raf = 0; let t0 = 0; let holding = false; let lastSec = -1;
  const set = (p) => btn.style.setProperty('--hold', String(p));
  const frame = (now) => {
    if (!holding) return;
    const p = Math.min(1, (now - t0) / ms);
    set(p);
    const sec = Math.floor((now - t0) / 1000);
    if (sec !== lastSec) { lastSec = sec; haptic(30); if (hint) hint.textContent = p < 1 ? `${3 - sec}…` : ''; }
    if (p >= 1) { holding = false; btn.classList.remove('holding'); set(0); onDone(); return; }
    raf = requestAnimationFrame(frame);
  };
  const start = (e) => { if (e?.button > 0) return; holding = true; t0 = performance.now(); lastSec = -1; btn.classList.add('holding'); raf = requestAnimationFrame(frame); };
  const stop = () => {
    if (!holding) return;
    holding = false; cancelAnimationFrame(raf); btn.classList.remove('holding');
    const from = Number(btn.style.getPropertyValue('--hold')) || 0;
    spring({ from, to: 0, response: 0.3, damping: 1, precision: 0.002, onUpdate: set });
    if (hint) hint.textContent = t('holdSos');
  };
  btn.addEventListener('pointerdown', (e) => { btn.setPointerCapture?.(e.pointerId); start(e); });
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointercancel', stop);
  btn.addEventListener('lostpointercapture', stop);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } });
  btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stop(); });
}

/* ═════════════════════════ Shield overview ═════════════════════════ */
function readiness() {
  const s = settings();
  const items = [
    { ok: store.list('contacts').length >= 2, text: 'At least two trusted contacts', href: '#/shield/contacts' },
    { ok: Boolean(s.pins?.real && s.pins?.duress), text: 'Real PIN and duress PIN set', href: '#/settings/security' },
    { ok: Boolean(s.codeWord), text: 'Code word chosen', href: '#/shield/voice' },
    { ok: Boolean(s.offlinePack), text: 'Offline pack saved', href: '#/settings/offline' },
    { ok: Boolean(s.medical?.blood), text: 'Medical info for responders', href: '#/settings' },
    { ok: store.list('incidents').some((i) => i.demo) || Boolean(s.testedSos), text: 'SOS tested once in demo mode', href: '#/shield/sos' },
  ];
  return { items, pct: Math.round((items.filter((i) => i.ok).length / items.length) * 100) };
}

export const overview = {
  render(el, { route }) {
    const r = readiness();
    const last = store.list('incidents')[0];
    mount(el, html`<div class="page">
      ${pageHead(route)}
      <div class="grid g-hero">
        <section class="card grad g-rose roomy score-card">
          <div><div class="hero-title">Protection readiness</div><div class="hero-sub">${settings().name}'s Shield</div></div>
          <div class="score-row"><span class="big"><span data-count="${r.pct}">0</span><span class="dim">%</span></span><span class="score-label">${r.items.filter((i) => i.ok).length} of ${r.items.length} ready</span></div>
          ${ticks(r.pct, { count: 40 })}
          <div class="list">${r.items.filter((i) => !i.ok).slice(0, 2).map((i) => html`<a class="lrow" href="${i.href}"><span class="tile">${icon('circle-alert')}</span><span class="grow"><b>${i.text}</b></span>${icon('chevron-right', 'class="chev"')}</a>`)}</div>
        </section>
        <div class="stack">
          <a class="card dark roomy" href="#/shield/sos" style="display:grid;gap:18px">
            <div class="row between"><span class="caps">${t('holdSos')}</span><span class="ib glass-ib sm">${icon('arrow-up-right')}</span></div>
            <div class="row" style="gap:16px"><span class="avatar lg" style="--av:var(--g-rose)">${icon('siren')}</span><div><div class="h2">SOS</div><div class="muted small">WhatsApp · SMS · 112 · recording · live location</div></div></div>
          </a>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('clock')} Last SOS</h2>${last ? html`<span class="tag ${last.status === 'active' ? 'tag-danger' : 'tag-plan'}">${last.status}</span>` : ''}</div>
            ${last ? html`<p class="small ink2">${new Date(last.startedAt).toLocaleString('en-IN')} · via ${last.source}${last.demo ? ' · demo' : ''}</p><p class="small muted mt-1">${(last.chunks || []).length} evidence chunks · ${(last.trail || []).length} location fixes</p>` : html`<p class="small muted">No SOS yet. Try one in demo mode — nobody real is contacted.</p>`}
          </section>
        </div>
      </div>
      <div class="grid g-tiles">${groupTiles('shield', { tones: { '/shield/sos': 'accent', '/shield/safe-mode': 'info', '/shield/walk': 'sky', '/shield/fake-call': 'warn', '/shield/offline': 'ok' } })}</div>
    </div>`);
  },
};

/* ═════════════════════════ SOS ═════════════════════════ */
/** What the coordinator would plan right now (idle preview: same planner, current network, demo routing). */
const previewPlan = () => agent.buildPlan({ kind: 'safety', silent: false, contacts: engine.contactsInOrder(), ladder: null }, engine.envNow());

async function playIncident(inc) {
  if (!inc.chunks?.length) { toast('No audio was recorded for this SOS', 'warn'); return null; }
  const vk = await import('../core/vault-key.js');
  if (!(await vk.requireVault('Unlock to play the recording'))) return null;
  const key = await deviceKey();
  const parts = [];
  for (const c of inc.chunks) {
    const b = await store.getBlob(c.id);
    if (!b) continue;
    try { parts.push(new Uint8Array(await decryptBytes(key, c.iv, b))); } catch { /* skip */ }
  }
  return new Blob(parts, { type: inc.chunks[0].type || 'audio/webm' });
}

function incidentSheet(inc) {
  const s = openSheet({
    title: `SOS · ${new Date(inc.startedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`,
    content: html`
      <div class="row wrap" style="gap:8px"><span class="tag ${inc.status === 'active' ? 'tag-danger' : 'tag-plan'}">${inc.status}</span><span class="chip">${icon('zap')} ${inc.source}</span>${inc.silent ? html`<span class="chip">${icon('eye-off')} silent</span>` : ''}${inc.demo ? html`<span class="tag tag-demo">${t('demoTag')}</span>` : ''}</div>
      <h3 class="caps mt-4">Summary for responders</h3>
      <pre class="small mt-2" style="white-space:pre-wrap;font-family:var(--font-mono);background:var(--surface-2);padding:14px;border-radius:16px">${inc.summary || alerts.localSummary(inc)}</pre>
      <h3 class="caps mt-4">Evidence</h3>
      <div class="list mt-2">${(inc.chunks || []).slice(0, 8).map((c, i) => html`<div class="lrow"><span class="tile">${icon('audio-lines')}</span><span class="grow"><b>Chunk ${i + 1} · ${Math.round(c.size / 1024)} KB</b><span class="mono" style="font-size:11px;overflow-wrap:anywhere">SHA-256 ${c.hash}</span></span></div>`)}
        ${(inc.chunks || []).length > 8 ? html`<p class="small muted">+ ${(inc.chunks.length - 8)} more in the Vault</p>` : ''}
        ${!(inc.chunks || []).length ? html`<p class="small muted">No audio chunks (microphone may have been blocked).</p>` : ''}</div>
      <div class="row wrap mt-4"><button class="btn" data-play>${icon('play')} Play recording</button><button class="btn btn-ghost" data-dl>${icon('download')} Download</button><a class="btn btn-ghost" href="#/vault">${icon('folder-lock')} Open Vault</a></div>
      <audio controls class="mt-3" style="width:100%" hidden></audio>`,
  });
  on(s.body, 'click', '[data-play]', async () => {
    const blob = await playIncident(inc);
    if (!blob) return;
    const a = s.body.querySelector('audio');
    a.hidden = false;
    a.src = URL.createObjectURL(blob);
    a.play().catch(() => {});
  });
  on(s.body, 'click', '[data-dl]', async () => {
    const blob = await playIncident(inc);
    if (blob) downloadBlob(blob, `sos-${inc.id}.webm`);
  });
}

export const sos = {
  render(el, { route }) {
    const draw = () => {
      const active = alerts.getActive();
      const incs = store.list('incidents');
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-main">
          <section class="card roomy">
            <div class="sos-stage">
              ${engine.isVisible(active)
                ? html`<button class="sos-big" data-open style="background:var(--g-ember)"><span><span class="t1">LIVE</span><br><span class="t2">${t('sosActive')} · tap for status</span></span></button>`
                : html`<button class="sos-big" data-hold aria-label="${t('holdSos')}"><span><span class="t1">SOS</span><br><span class="t2" data-hint>${t('holdSos')}</span></span></button>`}
              <p class="muted small" style="max-width:40ch">A quick tap does nothing. Hold for 3 seconds — the ring fills, the phone vibrates and every action below starts at once.</p>
            </div>
            <div class="grid g-2 mt-3">
              ${active?.phase === 'active' && !active.displayCancelled ? stepsHtml(active) : previewPlan().steps.map((s) => html`<div class="step" data-state="idle"><span class="st">${icon('circle-dashed')}</span><div class="grow"><b>${stepTitle(s)}</b><span>${s.reason}</span></div></div>`)}
            </div>
          </section>
          <div class="stack">
            ${active?.silent && !active.displayCancelled ? html`<section class="card grad g-dusk"><div class="card-head"><h2 class="card-title">${icon('eye-off')} Silent SOS running</h2></div><p class="small" style="opacity:.8">Started ${new Date(active.startedAt).toLocaleTimeString('en-IN')} via ${active.source}. Your contacts are being alerted quietly.</p><button class="btn btn-white btn-block mt-3" data-stopsilent>${icon('lock')} I'm safe — stop with PIN</button></section>` : ''}
            <section class="card">
              <div class="card-head"><h2 class="card-title">${icon('eye-off')} Silent SOS</h2></div>
              <p class="small ink2">Sends everything without any sound or screen change — for when someone is watching.</p>
              <button class="btn btn-ghost btn-block mt-3" data-silent data-focus="silent">${icon('eye-off')} Send silent SOS</button>
              <p class="hint mt-2">Also triggered by your duress PIN, your code word, and the calculator disguise.</p>
            </section>
            <section class="card">
              <div class="card-head"><h2 class="card-title" data-focus="medical-sos">${icon('heart-pulse')} Medical SOS</h2></div>
              <p class="small ink2">For a medical emergency (fainting, bleeding, chest pain): alerts your contacts with your Medical ID and points them to 108.</p>
              <button class="btn btn-ghost btn-block mt-3" data-medical>${icon('ambulance')} Send medical SOS</button>
              <a class="hint mt-2" href="#/settings?focus=medical" style="display:block">Check your Medical ID (blood group, allergies) →</a>
            </section>
            <section class="card">
              <div class="card-head"><h2 class="card-title" data-focus="history">${icon('scroll-text')} History</h2><span class="badge ink">${incs.length}</span></div>
              ${incs.length ? html`<div class="list">${incs.slice(0, 6).map((i) => html`<button class="lrow" data-inc="${i.id}"><span class="tile ${i.status === 'active' ? 'accent' : ''}">${icon(i.silent ? 'eye-off' : 'siren')}</span><span class="grow"><b>${new Date(i.startedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</b><span>${i.source} · ${i.status}${i.demo ? ' · demo' : ''} · ${(i.chunks || []).length} chunks</span></span>${icon('chevron-right', 'class="chev"')}</button>`)}</div>`
                : empty('siren', 'No SOS yet', 'Hold the button to try it in demo mode.')}
            </section>
          </div>
        </div>
      </div>`);
      const hb = el.querySelector('[data-hold]');
      if (hb) bindHold(hb, () => { setSetting('testedSos', true); alerts.trigger({ source: 'hold' }); }, { hint: el.querySelector('[data-hint]') });
    };
    draw();
    const off1 = on(el, 'click', '[data-open]', () => openStatus());
    const off5 = on(el, 'click', '[data-stopsilent]', () => cancelFlow());
    const off6 = on(el, 'click', '[data-tapstep]', (e, a) => engine.tapStep(a.dataset.tapstep));
    const off7 = on(el, 'click', '[data-retry]', () => engine.retryRecording());
    const off2 = on(el, 'click', '[data-silent]', async () => {
      await alerts.trigger({ source: 'silent-button', silent: true });
      toast(isDemo() ? 'Silent SOS running (demo). Nothing else will change on screen.' : 'Silent SOS sent', 'ok', { iconName: 'eye-off', ms: 2400 });
    });
    const off8 = on(el, 'click', '[data-medical]', async () => {
      await alerts.trigger({ source: 'medical-button', kind: 'medical' });
      if (isDemo()) toast('Medical SOS running (demo). Nobody real is called.', 'ok', { iconName: 'heart-pulse', ms: 2400 });
    });
    const off3 = on(el, 'click', '[data-inc]', (e, b) => { const inc = store.find('incidents', b.dataset.inc); if (inc) incidentSheet(inc); });
    let lastState = '';
    const off4 = alerts.onSos((inc) => {
      const sig = inc ? `${inc.id}:${inc.phase}:${inc.silent}:${inc.displayCancelled}:${Object.values(inc.steps).map((s) => s.state + s.note).join('|')}` : 'none';
      if (sig !== lastState) { lastState = sig; draw(); }
    });
    return () => { off1(); off2(); off3(); off4(); off5(); off6(); off7(); off8(); };
  },
};

/* ═════════════════════════ Voice SOS & code word ═════════════════════════ */
export const voice = {
  render(el, { route }) {
    let vl = settings().voiceLang || lang();
    let listener = null;
    let hits = [];
    const logLines = [];
    let practice = settings().voicePractice ?? true;

    const handle = (text, src = 'mic') => {
      const kw = matchKeyword(text, SOS_KEYWORDS[vl] || SOS_KEYWORDS.en);
      const cw = settings().codeWord ? tokenMatch(text, settings().codeWord) : 0;
      const now = Date.now();
      if (cw >= 0.8) {
        logLines.unshift({ t: now, text, note: `Code word matched (${Math.round(cw * 100)} %) → silent SOS${practice ? ' (practice: not sent)' : ''}` });
        if (!practice) alerts.trigger({ source: 'codeword', silent: true });
      } else if (kw) {
        hits = hits.filter((h) => now - h < 4000);
        hits.push(now);
        const twice = hits.length >= 2;
        logLines.unshift({ t: now, text, note: twice ? `“${kw}” twice within 4 s → SOS${practice ? ' (practice: not sent)' : ''}` : `Heard “${kw}” — say it again within 4 s` });
        if (twice) { hits = []; if (!practice) alerts.trigger({ source: 'voice' }); else haptic([40, 40, 40]); }
      } else if (src === 'typed') {
        logLines.unshift({ t: now, text, note: 'Normal talk — no action' });
      }
      renderLog();
    };

    const renderLog = () => {
      const box = el.querySelector('[data-log]');
      if (!box) return;
      box.innerHTML = logLines.length ? String(html`${logLines.slice(0, 8).map((l) => html`<div class="lrow plain"><span class="tile ${/SOS/.test(l.note) ? 'accent' : ''}">${icon(/SOS/.test(l.note) ? 'siren' : 'message-circle')}</span><span class="grow"><b>“${l.text}”</b><span>${l.note} · ${fmtTime(l.t)}</span></span></div>`)}`) : String(empty('mic', 'Nothing heard yet', 'Start listening or type a test phrase.'));
    };

    const draw = () => {
      const kws = SOS_KEYWORDS[vl] || [];
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-hero">
          <section class="card grad g-dusk roomy" style="display:grid;gap:20px;align-content:space-between">
            <div class="row between wrap"><div><div class="hero-title">Voice SOS</div><div class="hero-sub">Say a keyword twice within 4 seconds</div></div>${seg('vl', LANGS.map((l) => [l.code, l.name]), vl, { label: 'Voice language' })}</div>
            <div class="pills wrap">${kws.map((k) => html`<span class="pill sm">${k}</span>`)}</div>
            <div class="meter" data-meter aria-hidden="true" style="color:#fff">${Array.from({ length: 36 }, () => html`<i></i>`)}</div>
            <div class="row wrap">
              <button class="btn btn-white btn-lg" data-listen ${canListen ? '' : 'disabled'}>${icon(listener ? 'mic-off' : 'mic')} ${listener ? t('stop') : 'Start listening'}</button>
              <label class="row small" style="gap:10px;color:rgba(255,255,255,.8)"><span class="switch"><input type="checkbox" data-practice ${practice ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span>Practice mode (no SOS sent)</label>
            </div>
            ${canListen ? '' : html`<p class="small" style="opacity:.75">${icon('info')} Speech recognition is not available in this browser. Use Chrome on Android, or type below. On the phone, Telugu and Hindi need an internet connection; offline, sound detection and the SOS button still work.</p>`}
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('key-round')} Code word</h2><span class="tag tag-info">Silent</span></div>
            <p class="small ink2">An everyday sentence that quietly sends an SOS. Whoever is near you hears nothing unusual, and your screen does not change.</p>
            <label class="field mt-3"><span>Your sentence</span><input class="input" data-cw value="${settings().codeWord || ''}" placeholder="Amma, perugu teesukuravali" maxlength="120"></label>
            <p class="hint mt-2">Matches when about 80 % of its words are heard. Pick words you would not say by accident.</p>
            <button class="btn btn-block mt-3" data-savecw>${icon('check')} Save code word</button>
          </section>
        </div>
        <div class="grid g-2">
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('keyboard')} Test by typing</h2></div>
            <form class="row" data-typed><input class="input grow" name="q" placeholder="Type what you would say… e.g. kapadandi" autocomplete="off"><button class="btn">${t('test')}</button></form>
            <div class="pills wrap mt-3">${['kapadandi kapadandi', 'bachao bachao', 'help me help me', settings().codeWord || '', 'I am going to the market'].filter(Boolean).map((p) => html`<button class="pill sm" data-try="${p}">${p}</button>`)}</div>
          </section>
          <section class="card"><div class="card-head"><h2 class="card-title">${icon('audio-lines')} What was heard</h2></div><div data-log></div></section>
        </div>
      </div>`);
      renderLog();
    };

    let meterRaf = 0;
    const startListening = () => {
      listener = listen({
        lang: speechLang(vl),
        onResult: ({ text, alts, final }) => {
          const bars = el.querySelectorAll('[data-meter] i');
          bars.forEach((b) => { b.style.height = `${10 + Math.random() * 80}%`; });
          if (final) [text, ...alts].some((x, i) => { if (i === 0) handle(x); return false; });
          else { const kw = matchKeyword(text, SOS_KEYWORDS[vl] || []); if (kw) handle(text); }
        },
        onError: (e) => { toast(e === 'not-allowed' ? 'Microphone permission was denied' : `Voice: ${e}`, 'warn'); stopListening(); },
      });
      draw();
    };
    const stopListening = () => { listener?.stop(); listener = null; cancelAnimationFrame(meterRaf); draw(); };

    draw();
    const offs = [
      on(el, 'click', '[data-listen]', () => (listener ? stopListening() : startListening())),
      on(el, 'change', '[data-practice]', (e, i) => { practice = i.checked; setSetting('voicePractice', practice); }),
      on(el, 'click', '[data-savecw]', () => { const v = el.querySelector('[data-cw]').value.trim(); setSetting('codeWord', v); toast(v ? 'Code word saved' : 'Code word cleared', 'ok'); }),
      on(el, 'submit', '[data-typed]', (e, f) => { e.preventDefault(); const q = f.q.value.trim(); if (q) handle(q, 'typed'); f.reset(); }),
      on(el, 'click', '[data-try]', (e, b) => handle(b.dataset.try, 'typed')),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name === 'vl') { vl = e.detail.value; setSetting('voiceLang', vl); if (listener) { listener.stop(); startListening(); } else draw(); } });
    return () => { listener?.stop(); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ Safe Mode ═════════════════════════ */
const sm = { mic: null, frames: [], events: [], state: 'off', last: null, lastEval: 0, level: [], nightSim: false, subs: new Set() };
const smEmit = () => sm.subs.forEach((fn) => fn());

function smConsider(kind = 'scream', override = {}) {
  const now = Date.now();
  if (now - sm.lastEval < 8000 && !override.force) return;
  sm.lastEval = now;
  const sc = scoreHere();
  const res = evaluate({
    frames: override.frames || sm.frames,
    events: override.events || sm.events,
    motion: override.motion || motionSnapshot(),
    context: { night: override.night ?? (sm.nightSim || isNight()), score: sc.score, awayFromHome: loc.haversine(loc.current(), settings().home) > 2000 },
    phonePlaying: override.phonePlaying ?? pagePlayingMedia(),
    festival: settings().festivalMode,
    kind,
  });
  sm.last = { ...res, t: now, kind };
  store.add('threatLog', { kind, decision: res.decision, reasons: res.reasons, signals: res.signals, sim: Boolean(override.sim) });
  smEmit();
  if (res.decision === 'countdown') startCountdown({ reasons: res.reasons, source: 'safe-mode' });
  else if (res.sound) toast(res.reasons[0] || 'Sound noted — not enough signals for SOS', 'warn', { iconName: 'audio-lines' });
}

async function smStart() {
  if (sm.mic) return;
  sm.state = 'starting'; smEmit();
  enableMotion();
  sm.mic = await startMic({
    onError: (e) => { sm.state = 'off'; sm.mic = null; smEmit(); toast(e === 'denied' ? 'Microphone permission denied — Safe Mode needs the mic' : 'No microphone found', 'bad'); },
    onFrame: (f) => {
      sm.level = f.data;
      if (f.calibrating) { sm.state = 'calibrating'; sm.calib = f.progress; smEmit(); return; }
      if (sm.state !== 'listening') { sm.state = 'listening'; smEmit(); }
      const sens = { low: 0.65, normal: 0.5, high: 0.4 }[settings().sensitivity || 'normal'];
      sm.frames.push({ scream: f.scream >= sens ? Math.max(0.5, f.scream) : f.scream * 0.8, speaker: f.speaker, t: Date.now() });
      if (sm.frames.length > 30) sm.frames.shift();
      if (f.scream >= sens) {
        const lastE = sm.events.at(-1);
        if (!lastE || Date.now() - lastE.t > 1500) sm.events.push({ t: Date.now(), loudness: f.loudness });
        sm.events = sm.events.filter((e) => Date.now() - e.t < 5 * 60_000);
        const recent = sm.frames.slice(-3).filter((x) => x.scream >= 0.5).length;
        if (recent >= 2) smConsider('scream');
      } else if (f.gunshot >= 0.8) {
        smConsider('gunshot', { frames: [{ scream: 0.6 }, { scream: 0.6 }, { scream: 0.6 }] });
      }
      smEmit();
    },
  });
  if (!sm.mic) return;
}
function smStop() { sm.mic?.stop(); sm.mic = null; sm.state = 'off'; sm.frames = []; smEmit(); }

export const safeMode = {
  render(el, { route }) {
    const draw = () => {
      const s = settings();
      const L2 = sm.last;
      const logs = store.list('threatLog').slice(0, 8);
      const on1 = sm.state !== 'off';
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-hero">
          <section class="card grad ${on1 ? 'g-ember' : 'g-dusk'} roomy sm-hero" style="display:grid;gap:18px">
            <div class="row between wrap">
              <div><div class="hero-title">${on1 ? (sm.state === 'calibrating' ? 'Learning the room…' : 'Listening') : 'Safe Mode is off'}</div>
              <div class="hero-sub">${on1 ? 'Audio is analysed on this phone — nothing is uploaded' : 'Detects screams and danger sounds while the app is open'}</div></div>
              ${seg('sens', [['low', 'Low'], ['normal', 'Normal'], ['high', 'High']], s.sensitivity || 'normal', { label: 'Sensitivity' })}
            </div>
            <div class="meter" data-meter aria-hidden="true">${Array.from({ length: 48 }, () => html`<i></i>`)}</div>
            <div class="row wrap">
              <button class="btn btn-white btn-lg" data-toggle>${icon(on1 ? 'square' : 'play')} ${on1 ? 'Stop Safe Mode' : 'Start Safe Mode'}</button>
              ${on1 ? html`<button class="btn btn-glass" data-recal>${icon('rotate-ccw')} Recalibrate</button>` : ''}
            </div>
            <p class="small" style="opacity:.7">${icon('info')} Web: works while this page is open. Background and screen-off listening need the Android app.</p>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('shield-check')} False-alarm filter</h2><span class="tag tag-ok">2 of 3</span></div>
            <p class="small ink2">An automatic SOS needs two independent signals, then a 10-second cancel window.</p>
            <div class="signal-grid mt-3">
              <div class="signal ${L2?.sound && !L2?.speakerPenalty && !L2?.repeated ? 'on' : L2?.speakerPenalty || L2?.repeated ? 'pen' : ''}"><span class="tile">${icon('audio-lines')}</span><span class="sv">Sound</span><span class="xs muted">${L2?.speakerPenalty ? 'Speaker audio' : L2?.repeated ? 'Movie pattern' : 'Scream / distress'}</span></div>
              <div class="signal ${L2?.motion ? 'on' : ''}"><span class="tile">${icon('vibrate')}</span><span class="sv">Motion</span><span class="xs muted">Fall, snatch, run</span></div>
              <div class="signal ${L2?.context ? 'on' : ''}"><span class="tile">${icon('moon')}</span><span class="sv">Context</span><span class="xs muted">Night, red zone</span></div>
            </div>
            ${L2 ? html`<div class="mt-3 small"><b>${L2.decision === 'countdown' ? 'Countdown started' : 'No SOS'}</b> · ${L2.reasons.join(' · ') || 'No signals'}</div>` : html`<p class="small muted mt-3">No sound events yet.</p>`}
          </section>
        </div>
        <div class="grid g-2">
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('wand-sparkles')} Try the filter</h2>${isDemo() ? html`<span class="tag tag-demo">${t('demoTag')}</span>` : ''}</div>
            <div class="list">
              <button class="lrow" data-sim="tv"><span class="tile warn">${icon('volume-2')}</span><span class="grow"><b>TV scream, phone still at home</b><span>Expected: ignored as speaker audio</span></span>${icon('play')}</button>
              <button class="lrow" data-sim="movie"><span class="tile warn">${icon('repeat')}</span><span class="grow"><b>Five screams at the same loudness</b><span>Expected: ignored as a movie pattern</span></span>${icon('play')}</button>
              <button class="lrow" data-sim="real"><span class="tile accent">${icon('siren')}</span><span class="grow"><b>Scream + phone shaken, at night</b><span>Expected: 10-second countdown</span></span>${icon('play')}</button>
              <button class="lrow" data-sim="festival"><span class="tile">${icon('flame')}</span><span class="grow"><b>Firecracker bang in festival mode</b><span>Expected: not counted as a gunshot</span></span>${icon('play')}</button>
            </div>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('settings')} Options</h2></div>
            <div class="list">
              <label class="lrow"><span class="tile">${icon('flame')}</span><span class="grow"><b>Festival mode</b><span>Diwali / Sankranti: bangs alone never count</span></span><span class="switch"><input type="checkbox" data-opt="festivalMode" ${s.festivalMode ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span></label>
              <label class="lrow"><span class="tile">${icon('moon')}</span><span class="grow"><b>Pretend it is night</b><span>For demos during the day</span></span><span class="switch"><input type="checkbox" data-night ${sm.nightSim ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span></label>
            </div>
            <h3 class="caps mt-4" style="margin-bottom:8px">Threat log</h3>
            ${logs.length ? html`<div class="list">${logs.map((l) => html`<div class="lrow plain"><span class="tile ${l.decision === 'countdown' ? 'accent' : ''}">${icon(l.decision === 'countdown' ? 'siren' : 'audio-lines')}</span><span class="grow"><b>${l.kind}${l.sim ? ' (simulated)' : ''} → ${l.decision || 'logged'}</b><span>${(l.reasons || []).join(' · ') || '—'} · ${ago(l.createdAt)}</span></span></div>`)}</div>` : html`<p class="small muted">Empty.</p>`}
          </section>
        </div>
        <section class="card soft"><div class="row-top"><span class="tile info">${icon('info')}</span><p class="small ink2">Today the detector uses frequency-band analysis with a room calibration (kept from the prototype). The planned upgrade runs the YAMNet sound model on the phone in a Web Worker for classes like “Screaming”, “Crying” and “Glass”.</p></div></section>
      </div>`);
    };

    let meterRaf = 0;
    const meter = () => {
      meterRaf = requestAnimationFrame(meter);
      const bars = el.querySelectorAll('[data-meter] i');
      if (!bars.length) return;
      const d = sm.level;
      if (!d?.length || sm.state === 'off') { bars.forEach((b) => { b.style.height = '6%'; }); return; }
      const step = Math.floor(d.length / 2 / bars.length) || 1;
      bars.forEach((b, i) => { b.style.height = `${Math.max(6, (d[i * step] / 255) * 100)}%`; });
    };
    draw();
    meter();
    let lastSig = '';
    const sub = () => { const sig = `${sm.state}|${sm.last?.t}`; if (sig !== lastSig) { lastSig = sig; draw(); } };
    sm.subs.add(sub);

    const offs = [
      on(el, 'click', '[data-toggle]', () => (sm.mic || sm.state !== 'off' ? smStop() : smStart())),
      on(el, 'click', '[data-recal]', () => { sm.mic?.recalibrate(); toast('Recalibrating — stay quiet for 3 seconds', 'info'); }),
      on(el, 'change', '[data-opt]', (e, i) => setSetting(i.dataset.opt, i.checked)),
      on(el, 'change', '[data-night]', (e, i) => { sm.nightSim = i.checked; }),
      on(el, 'click', '[data-sim]', (e, b) => {
        const k = b.dataset.sim;
        const loud = [{ scream: 0.8, speaker: 0.1 }, { scream: 0.75, speaker: 0.1 }, { scream: 0.85, speaker: 0.1 }];
        if (k === 'tv') smConsider('scream', { force: true, sim: true, frames: loud.map((f) => ({ ...f, speaker: 0.75 })), events: [], motion: { peakG: 1 }, night: false });
        if (k === 'movie') smConsider('scream', { force: true, sim: true, frames: loud, events: Array.from({ length: 5 }, (_, i) => ({ t: Date.now() - i * 40_000, loudness: 3 })), motion: { peakG: 1 }, night: sm.nightSim || isNight() });
        if (k === 'real') { simulateMotion('shake'); smConsider('scream', { force: true, sim: true, frames: loud, events: [{ t: Date.now(), loudness: 4 }], motion: { peakG: 3.1 }, night: true }); }
        if (k === 'festival') { const was = settings().festivalMode; setSetting('festivalMode', true); smConsider('gunshot', { force: true, sim: true, frames: loud, events: [], motion: { peakG: 1 }, night: true }); if (!was) setSetting('festivalMode', false); toast('Festival mode: the bang alone did not count as a gunshot', 'ok'); }
      }),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name === 'sens') setSetting('sensitivity', e.detail.value); });
    return () => { cancelAnimationFrame(meterRaf); sm.subs.delete(sub); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ Walk With Me ═════════════════════════ */
const LINES = {
  en: ["I'm right here with you. How is the road looking?", "You're doing great. Are you still on the main road?", 'Tell me what you can see around you.', 'Almost there. Keep to the lit side of the street.', "I'm still with you. Say anything so I know you're okay."],
  te: ['నేను మీతోనే ఉన్నాను. దారి ఎలా ఉంది?', 'బాగా వెళ్తున్నారు. ఇంకా మెయిన్ రోడ్‌లోనే ఉన్నారా?', 'మీ చుట్టూ ఏం కనిపిస్తోందో చెప్పండి.', 'దాదాపు చేరుకున్నారు. వెలుతురు ఉన్న వైపే నడవండి.', 'నేను ఇంకా మీతోనే ఉన్నాను. మీరు బాగున్నారని ఏదైనా చెప్పండి.'],
  hi: ['मैं आपके साथ हूँ। रास्ता कैसा है?', 'आप अच्छा कर रही हैं। क्या आप अभी भी मेन रोड पर हैं?', 'मुझे बताइए आसपास क्या दिख रहा है।', 'बस पहुँचने वाली हैं। रोशनी वाली तरफ़ चलिए।', 'मैं अभी भी आपके साथ हूँ। कुछ भी बोलिए ताकि पता चले आप ठीक हैं।'],
};
const wk = { active: false, startedAt: 0, dest: null, eta: 0, lang: 'te', msgs: [], missed: 0, phase: 'idle', timer: null, listener: null, subs: new Set() };
const wkEmit = () => wk.subs.forEach((fn) => fn());
const fast = () => isDemo() && settings().fastDemo;

function wkSay(text, who = 'bot') {
  wk.msgs.push({ who, text, t: Date.now() });
  if (wk.msgs.length > 40) wk.msgs.shift();
  wkEmit();
  if (who === 'bot') return speak(text, speechLang(wk.lang));
  return Promise.resolve();
}

async function nextLine() {
  if (n8nEnabled()) {
    const r = await post('walk_line', { language: wk.lang, minutesIn: Math.round((Date.now() - wk.startedAt) / 60000), destination: wk.dest?.name }, { timeout: 4000 });
    const tx = extractReply(r);
    if (tx && tx.length < 200) return tx;
  }
  const arr = LINES[wk.lang] || LINES.en;
  return arr[Math.floor(Math.random() * arr.length)];
}

function waitReply(ms) {
  return new Promise((resolve) => {
    wk.phase = 'listening';
    wkEmit();
    let done = false;
    const finish = (v) => { if (done) return; done = true; clearTimeout(to); wk.listener?.stop(); wk.listener = null; wk.replyCb = null; resolve(v); };
    wk.replyCb = finish;
    const to = setTimeout(() => finish(null), ms);
    if (canListen) {
      wk.listener = listen({
        lang: speechLang(wk.lang), continuous: false,
        onResult: ({ text, final }) => {
          if (settings().codeWord && tokenMatch(text, settings().codeWord) >= 0.8) { alerts.trigger({ source: 'codeword', silent: true }); }
          if (final && text.trim()) finish(text.trim());
        },
      });
    }
  });
}

async function wkCycle() {
  if (!wk.active) return;
  wk.phase = 'speaking';
  await wkSay(await nextLine());
  if (!wk.active) return;
  const win = fast() ? 9000 : 15000;
  let reply = await waitReply(win);
  if (!reply && wk.active) { await wkSay(`${settings().name}?`); reply = await waitReply(win); }
  if (!reply && wk.active) { await wkSay(`${t('areYouOk')} ${t('sayImFine')}`); reply = await waitReply(win); }
  if (!wk.active) return;
  if (reply) { wk.missed = 0; wkSay(reply, 'me'); }
  else {
    wk.missed++;
    wk.msgs.push({ who: 'sys', text: `No reply (${wk.missed}/2)`, t: Date.now() });
    if (wk.missed >= 2) {
      wk.msgs.push({ who: 'sys', text: 'Two missed check-ins — alerting your trusted contacts', t: Date.now() });
      wkEmit();
      startCountdown({ reasons: ['Two missed check-ins on your walk'], source: 'checkin-missed' });
      wk.missed = 0;
    }
  }
  wk.phase = 'waiting';
  wkEmit();
  scheduleNext();
}
function scheduleNext() {
  clearTimeout(wk.timer);
  if (!wk.active) return;
  const [a, b] = fast() ? [12, 20] : [45, 90];
  wk.nextAt = Date.now() + (a + Math.random() * (b - a)) * 1000;
  wk.timer = setTimeout(wkCycle, wk.nextAt - Date.now());
  wkEmit();
}
function wkStart(dest, lng) {
  const here = loc.current();
  const dist = loc.haversine(here, dest);
  Object.assign(wk, { active: true, startedAt: Date.now(), dest, lang: lng, msgs: [], missed: 0, eta: Math.max(4, Math.round(dist / 80)) * 60_000 });
  wk.msgs.push({ who: 'sys', text: `Walk started to ${dest.name} · about ${Math.round(wk.eta / 60000)} min`, t: Date.now() });
  wkSay({ en: `Okay ${settings().name}, I'm with you all the way to ${dest.name}.`, te: `సరే ${settings().name}, ${dest.name} వరకు నేను మీతోనే ఉంటాను.`, hi: `ठीक है ${settings().name}, ${dest.name} तक मैं आपके साथ हूँ।` }[lng] || '');
  store.add('walks', { dest: dest.name, startedAt: wk.startedAt });
  scheduleNext();
}
function wkStop(reached = false) {
  wk.active = false;
  clearTimeout(wk.timer);
  wk.listener?.stop();
  wk.replyCb?.(null);
  stopSpeaking();
  wk.phase = 'idle';
  if (reached) toast(isDemo() ? '“Reached safely” sent to your contacts (demo)' : '“Reached safely” sent to your contacts', 'ok', { iconName: 'shield-check' });
  wkEmit();
}

export const walk = {
  render(el, { route }) {
    let destId = 'home';
    let lng = settings().voiceLang || lang();
    const draw = () => {
      const elapsed = wk.active ? (Date.now() - wk.startedAt) / 1000 : 0;
      const prog = wk.active ? Math.min(1, (Date.now() - wk.startedAt) / wk.eta) : 0;
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-hero">
          <section class="card grad ${wk.active ? 'g-ember' : 'g-sky'} roomy walk-hero" style="display:grid;gap:16px">
            <div class="row between"><div><div class="hero-title">${wk.active ? `To ${wk.dest.name}` : 'Start a walk'}</div><div class="hero-sub">${wk.active ? (wk.phase === 'listening' ? 'Listening for your reply…' : wk.phase === 'speaking' ? 'Talking to you…' : `Next check in ${clock(Math.max(0, (wk.nextAt - Date.now()) / 1000))}`) : 'Earbuds recommended'}</div></div>${wk.active ? html`<span class="badge light">${icon('footprints')} Live</span>` : ''}</div>
            <div class="dial" data-dial>${raw(dialSvg({ progress: prog, color: '#111', track: 'rgba(255,255,255,.22)', numbers: true }))}
              <div class="dial-center" data-focus="arrival"><div class="dial-time" data-elapsed>${clock(elapsed)}</div><div class="dial-label">${wk.active ? `ETA ~${Math.round(wk.eta / 60000)} min` : 'Ready'}</div></div></div>
            ${wk.active
              ? html`<div class="grid g-2"><button class="btn btn-white btn-lg btn-block" data-fine>${icon('shield-check')} ${t('imFine')}</button><button class="btn btn-glass btn-lg btn-block" data-arrived>${icon('house')} ${t('reachedSafely')}</button></div>
                 <button class="btn btn-glass btn-block" data-help>${icon('siren')} I need help now</button>`
              : html`<div class="form-row">
                  <label class="field"><span style="color:rgba(255,255,255,.75)">Where to?</span><select class="select" data-dest>${PLACES.map((p) => html`<option value="${p.id}" ${p.id === destId ? 'selected' : ''}>${p.name}</option>`)}</select></label>
                  <label class="field"><span style="color:rgba(255,255,255,.75)">Language</span><select class="select" data-lng>${LANGS.map((l) => html`<option value="${l.code}" ${l.code === lng ? 'selected' : ''}>${l.name}</option>`)}</select></label>
                </div>
                <button class="btn btn-white btn-lg btn-block" data-start>${icon('play')} ${t('start')} Walk With Me</button>`}
          </section>
          <section class="card" style="display:flex;flex-direction:column;min-height:420px">
            <div class="card-head"><h2 class="card-title">${icon('messages-square')} Conversation</h2>${wk.missed ? html`<span class="badge">${wk.missed} missed</span>` : ''}</div>
            <div class="chat grow" data-chat style="overflow:auto;max-height:480px">
              ${wk.msgs.length ? wk.msgs.map((m) => (m.who === 'sys' ? html`<p class="xs muted center">${m.text}</p>` : html`<div class="bubble ${m.who === 'me' ? 'me' : 'bot'}">${m.text}</div>`)) : empty('footprints', 'Your AI escort', 'Every 45–90 seconds it says a short line and listens for your reply. No reply twice → your contacts are alerted.')}
            </div>
            ${wk.active && !canListen ? html`<p class="hint mt-2">Voice replies are not supported here — tap “I'm fine” instead.</p>` : ''}
          </section>
        </div>
        <section class="card soft"><div class="row-top"><span class="tile">${icon('key-round')}</span><p class="small ink2">Your code word works during the walk too — saying it sends a silent SOS. Lines come from the server (Claude, short and calm) when it is configured, with a built-in list in Telugu, Hindi and English as fallback.${fast() ? ' Demo mode uses shorter intervals so a full walk can be shown in a minute.' : ''}</p></div></section>
      </div>`);
      const chat = el.querySelector('[data-chat]');
      if (chat) chat.scrollTop = chat.scrollHeight;
    };
    draw();
    const sub = () => draw();
    wk.subs.add(sub);
    const tick = setInterval(() => {
      if (!wk.active) return;
      const e = el.querySelector('[data-elapsed]');
      if (e) e.textContent = clock((Date.now() - wk.startedAt) / 1000);
      setDial(el.querySelector('[data-dial]'), Math.min(1, (Date.now() - wk.startedAt) / wk.eta));
    }, 1000);
    const offs = [
      on(el, 'change', '[data-dest]', (e, s) => { destId = s.value; }),
      on(el, 'change', '[data-lng]', (e, s) => { lng = s.value; }),
      on(el, 'click', '[data-start]', () => { const d = PLACES.find((p) => p.id === destId) || PLACES[0]; wkStart(d, lng); }),
      on(el, 'click', '[data-fine]', () => { if (wk.replyCb) wk.replyCb(t('imFine')); else { wk.missed = 0; wkSay(t('imFine'), 'me'); } }),
      on(el, 'click', '[data-arrived]', () => wkStop(true)),
      on(el, 'click', '[data-help]', () => { alerts.trigger({ source: 'button' }); }),
    ];
    return () => { wk.subs.delete(sub); clearInterval(tick); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ Fake call ═════════════════════════ */
const SCRIPTS = {
  amma: { name: 'Amma', en: ['Hello, where are you?', 'Come home quickly, Nanna is waiting for you.', "Tell me where you are. I'm sending Anna to pick you up."], te: ['హలో, ఎక్కడున్నావు?', 'త్వరగా ఇంటికి రా, నాన్న నీ కోసం ఎదురుచూస్తున్నారు.', 'ఎక్కడున్నావో చెప్పు, అన్నయ్యను పంపిస్తాను.'], hi: ['हैलो, कहाँ हो?', 'जल्दी घर आओ, पापा इंतज़ार कर रहे हैं।', 'बताओ कहाँ हो, मैं भैया को भेज रही हूँ।'] },
  anna: { name: 'Anna', en: ["Where are you? I'm on my bike, coming to you.", "I'll be there in five minutes.", "Don't hang up, stay on the line."], te: ['ఎక్కడున్నావు? నేను బైక్ మీద నీ దగ్గరికే వస్తున్నా.', 'ఐదు నిమిషాల్లో ఉంటాను.', 'ఫోన్ పెట్టకు, లైన్‌లోనే ఉండు.'], hi: ['कहाँ हो? मैं बाइक से तुम्हारे पास आ रहा हूँ।', 'पाँच मिनट में पहुँचता हूँ।', 'फ़ोन मत रखना, लाइन पर रहो।'] },
  office: { name: 'Office', en: ["Ma'am, there's an urgent meeting.", 'Can you come right away?', "I'm sending a cab to your location now."], te: ['మేడం, అర్జెంట్ మీటింగ్ ఉంది.', 'వెంటనే రాగలరా?', 'మీ లొకేషన్‌కి క్యాబ్ పంపిస్తున్నాను.'], hi: ['मैडम, अर्जेंट मीटिंग है।', 'क्या आप तुरंत आ सकती हैं?', 'मैं आपकी लोकेशन पर कैब भेज रहा हूँ।'] },
};
const fc = { timer: null, at: 0, caller: 'amma', name: 'Amma', lang: 'te', subs: new Set() };

let ringCtx = null;
function ringtone() {
  try {
    ringCtx = new (window.AudioContext || window.webkitAudioContext)();
    const g = ringCtx.createGain();
    g.gain.value = 0;
    g.connect(ringCtx.destination);
    [400, 450].forEach((f) => { const o = ringCtx.createOscillator(); o.frequency.value = f; o.connect(g); o.start(); });
    const t0 = ringCtx.currentTime;
    for (let i = 0; i < 20; i++) {
      const s = t0 + i * 3;
      g.gain.setValueAtTime(0.12, s); g.gain.setValueAtTime(0, s + 0.4);
      g.gain.setValueAtTime(0.12, s + 0.6); g.gain.setValueAtTime(0, s + 1.0);
    }
  } catch { /* audio blocked */ }
  const v = setInterval(() => haptic([400, 200, 400]), 3000);
  haptic([400, 200, 400]);
  return () => { clearInterval(v); try { ringCtx?.close(); } catch { /* */ } ringCtx = null; navigator.vibrate?.(0); };
}

async function incomingCall() {
  fc.timer = null; fc.at = 0;
  fc.subs.forEach((f) => f());
  const stopRing = ringtone();
  const script = SCRIPTS[fc.caller] || SCRIPTS.amma;
  const tk = openTakeover({
    className: 'call-screen', label: 'Incoming call',
    content: html`<div class="who">${avatar(fc.name, { size: 'xl' })}<h2>${fc.name}</h2><p style="opacity:.7" data-status>${t('incomingCall')} · mobile</p></div>
      <div class="actions" data-actions>
        <button class="call-btn decline" data-decline><span>${icon('phone-off')}</span>${t('decline')}</button>
        <button class="call-btn accept" data-accept autofocus><span>${icon('phone')}</span>${t('accept')}</button>
      </div>`,
  });
  let talkTimer = null;
  let stopped = false;
  const end = () => { stopped = true; stopRing(); clearInterval(talkTimer); stopSpeaking(); tk.close(); };
  tk.el.querySelector('[data-decline]').onclick = end;
  tk.el.querySelector('[data-accept]').onclick = async () => {
    stopRing();
    const t0 = Date.now();
    tk.el.querySelector('[data-actions]').innerHTML = String(html`<button class="call-btn decline" data-end><span>${icon('phone-off')}</span>End</button>`);
    tk.el.querySelector('[data-end]').onclick = end;
    const st = tk.el.querySelector('[data-status]');
    talkTimer = setInterval(() => { st.textContent = clock((Date.now() - t0) / 1000); }, 500);
    const custom = settings().fakeVoice && (await store.getBlob('fakeVoice'));
    if (custom) { const a = new Audio(URL.createObjectURL(custom)); a.play().catch(() => {}); return; }
    for (const line of script[fc.lang] || script.en) {
      if (stopped) break;
      await speak(line, speechLang(fc.lang), { rate: 0.95 });
      await new Promise((r) => setTimeout(r, 1800));
    }
  };
}

export const fakeCall = {
  render(el, { route }) {
    let delay = '10';
    let recording = null;
    const draw = () => {
      const left = fc.at ? Math.max(0, (fc.at - Date.now()) / 1000) : 0;
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-hero">
          <section class="card grad g-peach roomy" style="display:grid;gap:18px">
            <div class="row between"><div><div class="hero-title">${fc.at ? 'Call scheduled' : 'Who should call?'}</div><div class="hero-sub">${fc.at ? `${fc.name} will call in` : 'Looks and sounds like a real incoming call'}</div></div>${fc.at ? html`<span class="badge light">${icon('clock')} ${clock(left)}</span>` : ''}</div>
            ${fc.at ? html`<div class="big" data-left>${clock(left)}</div><button class="btn btn-white btn-lg" data-cancel>${icon('x')} ${t('cancel')}</button>` : html`
              <div class="pills wrap">${Object.entries(SCRIPTS).map(([k, v]) => html`<button class="pill ${fc.caller === k ? 'on' : ''}" data-caller="${k}">${avatar(v.name, { size: 'xs' })} ${v.name}</button>`)}</div>
              <div class="form-row">
                <label class="field"><span style="color:rgba(255,255,255,.8)">Name on screen</span><input class="input" data-name value="${fc.name}" maxlength="24"></label>
                <label class="field"><span style="color:rgba(255,255,255,.8)">Voice language</span><select class="select" data-lang>${LANGS.map((l) => html`<option value="${l.code}" ${l.code === fc.lang ? 'selected' : ''}>${l.name}</option>`)}</select></label>
              </div>
              ${seg('delay', [['0', 'Now'], ['10', '10 s'], ['30', '30 s'], ['60', '1 min']], delay, { label: 'Delay' })}
              <button class="btn btn-white btn-lg btn-block" data-schedule>${icon('phone-incoming')} Schedule fake call</button>`}
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('mic')} Your own voice clip</h2>${settings().fakeVoice ? html`<span class="tag tag-ok">Saved</span>` : ''}</div>
            <p class="small ink2">Record a family member saying a few lines (for example Amma asking where you are). It plays when you accept the call instead of the phone's voice.</p>
            <div class="row wrap mt-3">
              <button class="btn ${recording ? 'btn-accent' : ''}" data-rec>${icon(recording ? 'square' : 'mic')} ${recording ? 'Stop recording' : 'Record 15 s'}</button>
              ${settings().fakeVoice ? html`<button class="btn btn-ghost" data-playv>${icon('play')} Play</button><button class="btn btn-ghost" data-delv>${icon('trash-2')}</button>` : ''}
            </div>
            <p class="hint mt-3">${canSpeak ? 'Without a clip, the phone speaks a short script in the chosen language.' : 'This browser has no speech voice — record a clip for a realistic call.'}</p>
          </section>
        </div>
      </div>`);
    };
    draw();
    const sub = () => draw();
    fc.subs.add(sub);
    const tick = setInterval(() => { if (fc.at) { const e = el.querySelector('[data-left]'); if (e) e.textContent = clock((fc.at - Date.now()) / 1000); } }, 500);
    const offs = [
      on(el, 'click', '[data-caller]', (e, b) => { fc.caller = b.dataset.caller; fc.name = SCRIPTS[fc.caller].name; draw(); }),
      on(el, 'input', '[data-name]', (e, i) => { fc.name = i.value || 'Amma'; }),
      on(el, 'change', '[data-lang]', (e, s) => { fc.lang = s.value; }),
      on(el, 'click', '[data-schedule]', () => {
        const d = Number(delay) * 1000;
        if (!d) { incomingCall(); return; }
        fc.at = Date.now() + d;
        fc.timer = setTimeout(incomingCall, d);
        toast(`${fc.name} will call in ${delay} s — you can leave this page`, 'ok', { iconName: 'phone-incoming' });
        draw();
      }),
      on(el, 'click', '[data-cancel]', () => { clearTimeout(fc.timer); fc.timer = null; fc.at = 0; draw(); }),
      on(el, 'click', '[data-rec]', async () => {
        if (recording) { recording.stop(); return; }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const rec = new MediaRecorder(stream);
          const parts = [];
          rec.ondataavailable = (e) => parts.push(e.data);
          rec.onstop = async () => { stream.getTracks().forEach((x) => x.stop()); recording = null; await store.putBlob('fakeVoice', new Blob(parts, { type: rec.mimeType })); setSetting('fakeVoice', true); toast('Voice clip saved', 'ok'); draw(); };
          rec.start();
          recording = rec;
          setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, 15000);
          draw();
        } catch { toast('Microphone not available', 'bad'); }
      }),
      on(el, 'click', '[data-playv]', async () => { const b = await store.getBlob('fakeVoice'); if (b) new Audio(URL.createObjectURL(b)).play(); }),
      on(el, 'click', '[data-delv]', async () => { await store.delBlob('fakeVoice'); setSetting('fakeVoice', false); draw(); }),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name === 'delay') delay = e.detail.value; });
    return () => { fc.subs.delete(sub); clearInterval(tick); offs.forEach((f) => f()); };
  },
};

export { askCheckin, esc };
