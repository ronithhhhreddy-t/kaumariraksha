// Emergency UI: SOS status sheet, auto-SOS countdown (false-alarm cancel window), safety check-ins,
// silent tap replies and PIN-protected cancel. Subscribes to the SOS engine in alerts.js.
import * as alerts from './alerts.js';
import * as store from './store.js';
import { settings, isDemo } from './settings.js';
import { html, icon, openSheet, openTakeover, askPin, toast, haptic, clock, on, esc, raw } from './ui.js';
import { t, speechLang } from './i18n.js';
import { listen, speak, canListen, matchKeyword } from './voice.js';
import { dialSvg } from '../components/widgets.js';

/* ───────────────────────── SOS status sheet ───────────────────────── */
let statusSheet = null;
let tickTimer = null;

const stepIcon = (state) => ({ done: 'check', queued: 'clock', failed: 'x', manual: 'arrow-up-right', working: 'loader-circle' }[state] || 'loader-circle');

function stepsHtml(inc) {
  return alerts.STEPS.map((s) => {
    const st = inc.steps?.[s.key] || { state: 'working' };
    const label = s.key === 'call' && isDemo() ? 'Call 112 (demo-safe)' : s.label;
    const action = st.state === 'manual' && st.href
      ? html`<a class="btn btn-sm btn-white" href="${st.href}" target="${st.href.startsWith('http') ? '_blank' : '_self'}" rel="noopener">${s.key === 'call' ? 'Call' : 'Send'}</a>`
      : st.state === 'failed' && s.key === 'recording'
        ? html`<button class="btn btn-sm btn-glass" data-retry="recording">Retry</button>`
        : '';
    return html`<div class="step" data-state="${st.state}">
      <span class="st">${icon(stepIcon(st.state))}</span>
      <div class="grow"><b>${label}</b><span>${st.note || (st.state === 'working' ? 'Working…' : '')}</span></div>
      ${action}
    </div>`;
  });
}

function ladderHtml(inc) {
  const contacts = alerts.contactsInOrder();
  const idx = inc.ladder?.index || 0;
  const ack = inc.ladder?.ackBy;
  const eta = alerts.ladderEta();
  const rows = [...contacts.map((c) => ({ name: c.name, sub: c.relation })), { name: '112', sub: isDemo() ? 'Emergency (simulated in demo)' : 'Emergency services' }];
  return html`<div class="timeline">
    ${rows.map((r, i) => {
      const cls = ack && r.name === ack ? 'done' : i < idx ? 'warn' : i === idx ? 'now' : '';
      const note = ack && r.name === ack ? "Tapped “I'm on it”" : i < idx ? 'No answer' : i === idx ? (ack ? 'Alerted' : 'Alerted · waiting for “I’m on it”') : 'Next';
      return html`<div class="tl-item ${cls}"><span class="tl-dot">${cls === 'done' ? icon('check') : cls === 'now' ? icon('bell-ring') : ''}</span>
        <div class="tl-body"><b>${r.name}</b><span>${r.sub} · ${note}</span></div></div>`;
    })}
  </div>
  ${!ack && eta != null && idx < rows.length - 1 ? html`<p class="small muted mt-3">Moves to the next person in <b class="num" data-eta>${clock(eta / 1000)}</b> unless someone answers.</p>` : ''}
  ${!ack && isDemo() && contacts[idx] ? html`<button class="btn btn-sm btn-glass mt-3" data-ack="${contacts[idx].name}">${icon('hand')} Simulate: ${contacts[idx].name} taps “I'm on it”</button>` : ''}
  ${ack ? html`<p class="small mt-3 ok">${icon('circle-check')} ${ack} is on the way. Escalation paused.</p>` : ''}`;
}

function statusHtml(inc) {
  const elapsed = (Date.now() - inc.startedAt) / 1000;
  return html`
    <div class="card grad g-ember roomy no-rise" style="margin-bottom:14px">
      <div class="row between">
        <span class="badge light">${icon('siren')} ${t('sosActive')}${inc.silent ? ' · silent' : ''}</span>
        <span class="caps">${inc.source}</span>
      </div>
      <div class="big mt-3" data-elapsed>${clock(elapsed)}</div>
      <p class="hero-sub">${t('helpOnWay')}</p>
    </div>
    <div class="stack-sm" data-steps>${stepsHtml(inc)}</div>
    <h3 class="caps mt-5" style="margin-bottom:12px">Escalation ladder</h3>
    <div data-ladder>${ladderHtml(inc)}</div>
    <div class="grid g-2 mt-5">
      <button class="btn btn-glass btn-block" data-tap>${icon('hand')} Answer questions silently</button>
      <button class="btn btn-white btn-block" data-safe>${icon('shield-check')} I'm safe — ${t('cancelSos')}</button>
    </div>
    <details class="mt-4"><summary class="small muted" style="cursor:pointer">Incident summary for responders</summary>
      <pre class="small" style="white-space:pre-wrap;font-family:var(--font-mono);opacity:.8;margin-top:10px" data-summary>${alerts.localSummary(inc)}</pre>
    </details>`;
}

export function openStatus() {
  const inc = alerts.getActive();
  if (!inc) return;
  if (statusSheet) return;
  statusSheet = openSheet({
    title: t('sosActive'),
    content: statusHtml(inc),
    dark: true,
    onClose: () => { statusSheet = null; clearInterval(tickTimer); },
  });
  statusSheet.persist = true;
  const body = statusSheet.body;
  on(body, 'click', '[data-safe]', () => cancelFlow());
  on(body, 'click', '[data-tap]', () => tapReplies());
  on(body, 'click', '[data-ack]', (e, b) => { alerts.acknowledge(b.dataset.ack); haptic([20, 30, 20]); });
  on(body, 'click', '[data-retry]', () => alerts.runRecording());
  clearInterval(tickTimer);
  tickTimer = setInterval(() => {
    const cur = alerts.getActive();
    if (!cur || !statusSheet) return;
    const el = body.querySelector('[data-elapsed]');
    if (el) el.textContent = clock((Date.now() - cur.startedAt) / 1000);
    const eta = body.querySelector('[data-eta]');
    const e = alerts.ladderEta();
    if (eta && e != null) eta.textContent = clock(e / 1000);
  }, 1000);
}

function refreshStatus(inc) {
  if (!statusSheet) return;
  if (!inc) { statusSheet.close('ended'); return; }
  const b = statusSheet.body;
  const s = b.querySelector('[data-steps]');
  if (s) s.innerHTML = String(html`${stepsHtml(inc)}`);
  const l = b.querySelector('[data-ladder]');
  if (l) l.innerHTML = String(ladderHtml(inc));
  const sum = b.querySelector('[data-summary]');
  if (sum) sum.textContent = alerts.localSummary(inc);
}

/* ───────────────────────── Cancel with PIN (duress-aware) ───────────────────────── */
export async function cancelFlow() {
  const pins = settings().pins;
  let pin = '';
  if (pins?.real || pins?.duress) {
    pin = await askPin({ title: t('cancelSos'), sub: 'Enter your PIN to stop the SOS', dark: true });
    if (pin == null) return;
  }
  const r = await alerts.cancel(pin);
  if (!r.ok) { haptic([80, 60, 80]); toast(r.locked ? 'Too many wrong PINs — SOS stays active. Try again later.' : 'Wrong PIN — SOS is still active', 'bad'); return; }
  statusSheet?.close('cancel');
  toast(t('sosCancelled'), 'ok', { iconName: 'shield-check' });
}

/* ───────────────────────── Auto-SOS countdown (10-second cancel window) ───────────────────────── */
let countdownOpen = false;
export function startCountdown({ seconds = 10, reasons = [], source = 'auto' } = {}) {
  if (countdownOpen || alerts.isActive()) return;
  countdownOpen = true;
  let left = seconds;
  const R = 120;
  const tk = openTakeover({
    className: 'g-ember',
    style: 'background: var(--g-ember)',
    label: 'Automatic SOS countdown',
    content: html`
      <div class="row between"><span class="badge light">${icon('triangle-alert')} Possible danger detected</span></div>
      <div style="flex:1;display:grid;place-items:center;align-content:center;gap:18px;text-align:center">
        <div class="dial" style="width:min(300px,70vw)">${raw(dialSvg({ progress: 1, ticks: 60, color: '#111', track: 'rgba(255,255,255,.25)' }))}
          <div class="dial-center"><div class="dial-time" data-left style="font-size:clamp(4rem,18vw,6rem)">${left}</div><div class="dial-label">seconds to SOS</div></div>
        </div>
        <div class="pills wrap" style="justify-content:center">${reasons.map((r) => html`<span class="pill sm" style="background:rgba(255,255,255,.16);color:#fff;border-color:rgba(255,255,255,.2)">${r}</span>`)}</div>
        <p style="opacity:.8;max-width:34ch">SOS will be sent to your trusted contacts unless you cancel with your PIN.</p>
      </div>
      <div class="grid g-2" style="max-width:560px;width:100%;margin:0 auto">
        <button class="btn btn-lg btn-white btn-block" data-cancel autofocus>${icon('lock')} Cancel with PIN</button>
        <button class="btn btn-lg btn-glass btn-block" data-now>${icon('siren')} Send SOS now</button>
      </div>`,
  });
  const arc = tk.el.querySelector('.arc');
  const len = 2 * Math.PI * R;
  const setArc = () => { if (arc) arc.style.strokeDashoffset = String(len * (1 - left / seconds)); };
  const end = () => { clearInterval(iv); countdownOpen = false; tk.close(); };
  const fire = (silent = false) => { end(); alerts.trigger({ source, silent }); };
  haptic([200, 100, 200]);
  const iv = setInterval(() => {
    left--;
    const el = tk.el.querySelector('[data-left]');
    if (el) el.textContent = String(Math.max(0, left));
    setArc();
    haptic(left <= 3 ? [120] : [40]);
    if (left <= 0) fire();
  }, 1000);
  setArc();
  tk.el.querySelector('[data-now]').onclick = () => fire();
  tk.el.querySelector('[data-cancel]').onclick = async () => {
    const pins = settings().pins;
    if (!pins?.real) { end(); toast('Auto-SOS cancelled · set a PIN in Settings for protection', 'ok'); store.add('threatLog', { kind: 'cancelled', reasons }); return; }
    const pin = await askPin({ title: 'Cancel automatic SOS', sub: 'Real PIN cancels. The timer keeps running.', dark: true });
    if (pin == null || !countdownOpen) return;
    const { verifyPin, lockMessage } = await import('./vault-key.js');
    const r = await verifyPin(pin);
    if (r === 'real') { end(); toast('Cancelled — glad you are safe', 'ok'); store.add('threatLog', { kind: 'cancelled', reasons }); return; }
    if (r === 'duress') { end(); toast(t('sosCancelled'), 'ok'); alerts.trigger({ source: `${source}-duress`, silent: true }); return; }
    toast(r === 'locked' ? lockMessage() : 'Wrong PIN', 'bad');
  };
}

/* ───────────────────────── Safety check-ins (red zones, walks, trips) ───────────────────────── */
const ck = { timer: null, every: 0, missed: 0, reason: '', open: false, listeners: new Set() };
export const checkinState = () => ({ active: Boolean(ck.timer), every: ck.every, missed: ck.missed, reason: ck.reason });
export const onCheckin = (fn) => { ck.listeners.add(fn); return () => ck.listeners.delete(fn); };
const ckEmit = () => { store.set('checkinMissed', ck.missed); ck.listeners.forEach((fn) => fn(checkinState())); };

export function startCheckins({ every = 180_000, reason = 'Red zone' } = {}) {
  stopCheckins();
  ck.every = isDemo() && settings().fastDemo ? Math.min(every, 30_000) : every;
  ck.reason = reason;
  ck.missed = 0;
  ck.timer = setInterval(() => askCheckin(), ck.every);
  ckEmit();
}
export function stopCheckins() { clearInterval(ck.timer); ck.timer = null; ck.missed = 0; ckEmit(); }

export function askCheckin({ timeout } = {}) {
  if (ck.open) return Promise.resolve(null);
  ck.open = true;
  const secs = timeout || (isDemo() && settings().fastDemo ? 15 : 60);
  return new Promise((resolve) => {
    let left = secs;
    let stopListen = null;
    const tk = openTakeover({
      style: 'background: var(--g-dusk)',
      label: t('areYouOk'),
      content: html`
        <div class="row between"><span class="badge light">${icon('bell-ring')} Safety check-in</span><span class="caps">${ck.reason || ''}</span></div>
        <div style="flex:1;display:grid;place-items:center;align-content:center;gap:12px;text-align:center">
          <p class="caps">${settings().name}</p>
          <h2 style="font-size:clamp(2.4rem,9vw,4rem);font-weight:750;letter-spacing:-.04em;line-height:1.05">${t('areYouOk')}</h2>
          <p style="opacity:.75">${t('sayImFine')}</p>
          <div class="mid-num mt-3" data-left>${clock(left)}</div>
          ${canListen ? html`<p class="small" style="opacity:.6">${icon('mic')} Listening for “I'm fine”</p>` : ''}
        </div>
        <button class="btn btn-lg btn-white btn-block" style="--h:72px;font-size:20px;max-width:520px;margin:0 auto" data-fine autofocus>${icon('shield-check')} ${t('imFine')}</button>
        <button class="btn btn-glass btn-block mt-3" style="max-width:520px;margin:12px auto 0" data-help>${icon('siren')} I need help</button>`,
    });
    speak(t('areYouOk'), speechLang());
    const done = (answer) => {
      clearInterval(iv);
      stopListen?.stop();
      ck.open = false;
      tk.close();
      if (answer === 'ok') {
        ck.missed = 0;
        alerts.logEvent('checkin_ok');
        store.add('checkins', { answered: true, reason: ck.reason });
        toast('Thanks — check-in recorded', 'ok');
      } else if (answer === 'help') {
        alerts.trigger({ source: 'checkin' });
      } else {
        ck.missed++;
        store.add('checkins', { answered: false, reason: ck.reason });
        if (ck.missed >= 2) {
          toast('Two check-ins missed — alerting your circle', 'bad');
          alerts.trigger({ source: 'missed-checkins' });
          ck.missed = 0;
        } else toast('Check-in missed — we will ask again', 'warn');
      }
      ckEmit();
      resolve(answer);
    };
    tk.el.querySelector('[data-fine]').onclick = () => done('ok');
    tk.el.querySelector('[data-help]').onclick = () => done('help');
    const iv = setInterval(() => {
      left--;
      const el = tk.el.querySelector('[data-left]');
      if (el) el.textContent = clock(left);
      if (left <= 0) done('missed');
    }, 1000);
    if (canListen) {
      stopListen = listen({
        lang: speechLang(),
        onResult: ({ text, alts }) => {
          const hit = [text, ...alts].some((x) => matchKeyword(x, ["i'm fine", 'i am fine', 'im fine', 'fine', 'bagunnanu', 'బాగున్నాను', 'theek hoon', 'ठीक हूँ', 'ठीक हूं']));
          if (hit) done('ok');
        },
      });
    }
  });
}

/* ───────────────────────── Silent tap replies ───────────────────────── */
const QUESTIONS = ['Are you hurt?', 'Is the person still near you?', 'Can you speak safely?', 'Are you in a vehicle?', 'Are you indoors?'];
export function tapReplies() {
  let i = 0;
  let taps = 0;
  let timer = null;
  const tk = openTakeover({
    style: 'background:#000',
    label: 'Silent tap replies',
    content: html`
      <div class="row between"><span class="caps">Silent replies · 1 tap = yes · 2 taps = no</span><button class="ib glass-ib sm" data-x aria-label="Close">${icon('x')}</button></div>
      <button data-area style="flex:1;display:grid;place-items:center;text-align:center;color:#fff;width:100%;border-radius:32px;margin-top:16px;background:rgba(255,255,255,.04)">
        <span><span class="caps" data-n>1 / ${QUESTIONS.length}</span><br><span data-q style="font-size:clamp(1.8rem,7vw,3rem);font-weight:700;letter-spacing:-.03em;line-height:1.15">${QUESTIONS[0]}</span><br><span class="small" style="opacity:.55" data-last></span></span>
      </button>`,
  });
  const area = tk.el.querySelector('[data-area]');
  const commit = () => {
    const ans = taps === 1 ? 'yes' : 'no';
    taps = 0;
    alerts.addTapReply(QUESTIONS[i], ans);
    haptic(ans === 'yes' ? [80] : [60, 80, 60]);
    tk.el.querySelector('[data-last]').textContent = `Answered: ${ans}`;
    i++;
    if (i >= QUESTIONS.length) { setTimeout(() => tk.close(), 500); toast('Answers sent to responders', 'ok'); return; }
    tk.el.querySelector('[data-q]').textContent = QUESTIONS[i];
    tk.el.querySelector('[data-n]').textContent = `${i + 1} / ${QUESTIONS.length}`;
  };
  area.addEventListener('pointerdown', () => {
    taps++;
    clearTimeout(timer);
    if (taps >= 2) commit();
    else timer = setTimeout(commit, 600);
  });
  tk.el.querySelector('[data-x]').onclick = () => tk.close();
}

/* ───────────────────────── wire-up ───────────────────────── */
export function initEmergencyUi() {
  alerts.setUi({ openStatus, notify: (m, type) => toast(m, type) });
  alerts.onSos((inc) => {
    document.body.classList.toggle('sos-on', Boolean(inc && !inc.silent));
    refreshStatus(inc);
  });
  alerts.startSmsRetry();
  alerts.resumeIfActive();
}

export { esc };
