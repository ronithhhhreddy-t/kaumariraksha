// Shield (2/2): trusted contacts + escalation ladder, helplines, zero-signal mode, night drop & shelter,
// triggers, accessibility SOS.
import QRCode from 'qrcode';
import { html, icon, raw, mount, on, toast, haptic, openSheet, openTakeover, clock, ago, seg, fmtDist, confirmSheet, downloadBlob, dataUrlToBlob } from '../core/ui.js';
import { t, L, speechLang } from '../core/i18n.js';
import * as store from '../core/store.js';
import { settings, setSetting, patchSettings, isDemo, telHref, smsHref, waHref } from '../core/settings.js';
import * as alerts from '../core/alerts.js';
import { tapReplies } from '../core/emergency-ui.js';
import { pageHead, bloom, avatar, empty, dialSvg, setDial } from '../components/widgets.js';
import { HELPLINES } from '../data/helplines.js';
import { HELP_POINTS, HP_TYPES, PLACES } from '../data/help-points.js';
import * as loc from '../core/location.js';
import * as arrival from '../core/arrival.js';
import { enableMotion, simulateMotion, lastGasp, batteryLevel } from '../core/triggers.js';
import { startCountdown } from '../core/emergency-ui.js';
import { speak } from '../core/voice.js';
import { post, n8nEnabled } from '../core/n8n.js';

/** Open a phone action, respecting demo mode. */
export function dial(number, label = number) {
  const href = telHref(number);
  if (!href) { toast(`Demo mode: would call ${label}. Set a test number in Settings → Demo mode.`, 'warn', { iconName: 'phone-call', ms: 4200 }); return; }
  location.href = href;
}

/* ═════════════════════════ Trusted contacts ═════════════════════════ */
const validPhone = (p) => /^\+?\d{8,15}$/.test(String(p).replace(/[\s-]/g, ''));

function contactForm(c = {}) {
  return new Promise((resolve) => {
    const s = openSheet({
      title: c.id ? `Edit ${c.name}` : 'Add trusted contact',
      content: html`<form class="stack" data-f novalidate>
        <label class="field"><span>Name</span><input class="input" name="name" required maxlength="40" value="${c.name || ''}" autofocus></label>
        <label class="field"><span>Relation</span><input class="input" name="relation" maxlength="30" value="${c.relation || ''}" placeholder="Amma, brother, friend…"></label>
        <label class="field"><span>Phone</span><input class="input" name="phone" inputmode="tel" required value="${c.phone || ''}" placeholder="+91 98765 43210"></label>
        <label class="lrow"><span class="tile ok">${icon('message-circle')}</span><span class="grow"><b>Has WhatsApp</b><span>Alerts go by WhatsApp and SMS</span></span><span class="switch ok"><input type="checkbox" name="whatsapp" ${c.whatsapp !== false ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span></label>
        <p class="hint" data-err></p>
        <button class="btn btn-lg btn-block">${icon('check')} ${t('save')}</button>
      </form>`,
      onClose: () => resolve(null),
    });
    s.body.querySelector('[data-f]').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const v = { name: f.name.value.trim(), relation: f.relation.value.trim(), phone: f.phone.value.trim(), whatsapp: f.whatsapp.checked };
      if (!v.name) { s.body.querySelector('[data-err]').textContent = 'Please enter a name.'; return; }
      if (!validPhone(v.phone)) { s.body.querySelector('[data-err]').textContent = 'Enter a phone number with 8–15 digits (you can start with +91).'; return; }
      resolve(v);
      s.close('saved');
    });
  });
}

export const contacts = {
  render(el, { route }) {
    const draw = () => {
      const cs = alerts.contactsInOrder();
      const step = isDemo() && settings().fastDemo ? '20 s (fast demo)' : '2 min';
      mount(el, html`<div class="page">
        ${pageHead(route, { actions: html`<button class="btn" data-add>${icon('user-plus')} ${t('add')}</button>` })}
        <section class="card roomy" style="background:linear-gradient(180deg,#fbf4ef,#fff)">
          <div class="card-head"><h2 class="card-title">${icon('users')} ${t('trustedCircle')}</h2><span class="chip">${cs.length} people</span></div>
          ${cs.length ? html`<div class="grid g-4" style="gap:28px 12px;padding-top:12px">${cs.map((c, i) => html`<button data-edit="${c.id}" style="color:inherit">${bloom(c.name, { dist: `#${i + 1}`, state: c.whatsapp ? 'WhatsApp' : 'SMS', sub: c.relation })}</button>`)}</div>`
            : empty('users', 'No trusted contacts yet', 'Add at least two people who can help.', html`<button class="btn mt-2" data-add>${icon('user-plus')} Add contact</button>`)}
        </section>
        <div class="grid g-2">
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('list-checks')} Escalation ladder</h2><span class="tag tag-info">every ${step}</span></div>
            <div class="timeline">
              ${cs.map((c, i) => html`<div class="tl-item ${i === 0 ? 'now' : ''}"><span class="tl-dot">${i === 0 ? icon('bell-ring') : ''}</span><div class="tl-body"><b>${c.name} <span class="muted small">· ${c.relation}</span></b><span>${i === 0 ? 'Alerted first, with an “I’m on it” link' : `If nobody answers, after ${step}`}</span></div></div>`)}
              <div class="tl-item bad"><span class="tl-dot">${icon('siren')}</span><div class="tl-body"><b>112</b><span>${isDemo() ? 'Last step — simulated in demo mode' : 'Last step — through an approved service'}</span></div></div>
            </div>
            <p class="hint mt-3">The ladder stops as soon as anyone taps “I’m on it”. In production it runs on the server (n8n), so it continues even if your phone is switched off.</p>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('arrow-up-right')} Order & test</h2></div>
            <div class="list">
              ${cs.map((c, i) => html`<div class="lrow">${avatar(c.name, { size: 'sm' })}<span class="grow"><b>${c.name}${c.demo ? html` <span class="tag tag-demo">demo</span>` : ''}</b><span>${c.phone}</span></span>
                <button class="ib sm" data-up="${c.id}" aria-label="Move ${c.name} up" ${i === 0 ? 'disabled style="opacity:.3"' : ''}>${icon('chevron-down', 'style="transform:rotate(180deg)"')}</button>
                <button class="ib sm" data-down="${c.id}" aria-label="Move ${c.name} down" ${i === cs.length - 1 ? 'disabled style="opacity:.3"' : ''}>${icon('chevron-down')}</button>
                <button class="ib sm" data-test="${c.id}" aria-label="Send test alert to ${c.name}">${icon('send')}</button>
                <button class="ib sm" data-del="${c.id}" aria-label="Remove ${c.name}">${icon('trash-2')}</button></div>`)}
            </div>
          </section>
        </div>
      </div>`);
    };
    draw();
    const reorder = (id, dir) => {
      const cs = alerts.contactsInOrder();
      const i = cs.findIndex((c) => c.id === id);
      const j = i + dir;
      if (j < 0 || j >= cs.length) return;
      [cs[i], cs[j]] = [cs[j], cs[i]];
      store.set('contacts', cs.map((c, k) => ({ ...c, order: k + 1 })));
      haptic(10);
      draw();
    };
    const offs = [
      on(el, 'click', '[data-add]', async () => { const v = await contactForm(); if (v) { store.add('contacts', { ...v, order: store.list('contacts').length + 1 }, { append: true }); toast(`${v.name} added`, 'ok'); draw(); } }),
      on(el, 'click', '[data-edit]', async (e, b) => { const c = store.find('contacts', b.dataset.edit); const v = await contactForm(c); if (v) { store.patch('contacts', c.id, { ...v, demo: false }); draw(); } }),
      on(el, 'click', '[data-up]', (e, b) => reorder(b.dataset.up, -1)),
      on(el, 'click', '[data-down]', (e, b) => reorder(b.dataset.down, 1)),
      on(el, 'click', '[data-del]', async (e, b) => { const c = store.find('contacts', b.dataset.del); if (await confirmSheet({ title: `Remove ${c.name}?`, message: 'They will no longer be alerted when you send an SOS.', okLabel: 'Remove', danger: true })) { store.remove('contacts', c.id); draw(); } }),
      on(el, 'click', '[data-test]', (e, b) => {
        const c = store.find('contacts', b.dataset.test);
        const msg = `This is a TEST from MOTHER:001 — ${settings().name} added you as a trusted contact. No action needed.`;
        const href = c.whatsapp ? waHref(c.phone, msg) : smsHref(c.phone, msg);
        if (!href) { toast(`Demo: test alert to ${c.name} simulated`, 'ok', { iconName: 'send' }); return; }
        window.open(href, '_blank', 'noopener');
      }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Helplines ═════════════════════════ */
export const helplines = {
  render(el, { route }) {
    mount(el, html`<div class="page">
      ${pageHead(route)}
      ${isDemo() ? html`<div class="card soft"><div class="row-top"><span class="tile warn">${icon('wand-sparkles')}</span><p class="small ink2"><b>Demo mode is on.</b> Buttons ${settings().demoPhone ? html`call your test number <b>${settings().demoPhone}</b>` : 'are simulated'} instead of the real helpline. Turn demo mode off in Settings to call for real.</p></div></div>` : ''}
      <div class="grid g-2">
        ${HELPLINES.map((h) => html`<section class="card" style="display:grid;gap:14px">
          <div class="row between"><span class="tile lg ${h.tone}">${icon(h.icon)}</span><span class="chip">${icon('languages')} ${h.langs}</span></div>
          <div><div class="mid-num">${h.number}</div><h2 class="h3 mt-2">${L(h.name)}</h2><p class="small muted mt-1">${L(h.purpose)}</p></div>
          <div class="row"><button class="btn ${h.number === '112' ? 'btn-accent' : ''} grow" data-call="${h.number}" data-label="${L(h.name)}">${icon('phone-call')} ${t('call')} ${h.number}</button><button class="ib" data-copy="${h.number}" aria-label="Copy ${h.number}">${icon('copy')}</button></div>
        </section>`)}
      </div>
    </div>`);
    const offs = [
      on(el, 'click', '[data-call]', (e, b) => dial(b.dataset.call, `${b.dataset.call} (${b.dataset.label})`)),
      on(el, 'click', '[data-copy]', async (e, b) => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Number copied', 'ok'); } catch { toast(b.dataset.copy); } }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Zero-signal mode ═════════════════════════ */
function nearestStaffed(at) {
  let best = null; let d = Infinity;
  for (const p of HELP_POINTS) {
    if (!p.staffed24x7 || p.type === 'relief') continue;
    const x = loc.haversine(at, p);
    if (x < d) { d = x; best = p; }
  }
  return { point: best, dist: d };
}

export const offline = {
  render(el, { route }) {
    let minutes = 30;
    let heading = null;
    let simHeading = 0;
    let relayStep = -1;
    let qrUrl = null;
    const draw = () => {
      const st = arrival.state();
      const here = loc.current();
      const { point, dist } = nearestStaffed(here);
      const brg = point ? loc.bearing(here, point) : 0;
      const head = heading ?? simHeading;
      const q = store.list('smsQueue');
      const left = st?.status === 'running' ? (st.endsAt - Date.now()) / 1000 : 0;
      const s = settings();
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="row wrap rise">
          <span class="chip ${navigator.onLine && !s.offlineSim ? '' : 'dark'}">${icon(navigator.onLine && !s.offlineSim ? 'wifi' : 'wifi-off')} ${navigator.onLine && !s.offlineSim ? 'Signal available' : 'No signal'}</span>
          <label class="row small" style="gap:10px"><span class="switch"><input type="checkbox" data-sim ${s.offlineSim ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span> Simulate no signal</label>
        </div>
        <div class="grid g-hero">
          <section class="card grad g-dusk roomy" style="display:grid;gap:16px">
            <div class="row between"><div><div class="caps">Layer 1</div><div class="hero-title">Arrival timer</div><div class="hero-sub">${st?.status === 'running' ? `Check in before the timer ends${st.server ? ' · also running on the server' : ''}` : 'If you don’t check in, your contacts are alerted'}</div></div>${st?.status === 'alerted' ? html`<span class="badge">Alerted</span>` : st?.status === 'arrived' ? html`<span class="badge ok">Arrived</span>` : ''}</div>
            ${st?.status === 'running' ? html`
              <div class="dial" data-dial>${raw(dialSvg({ progress: Math.max(0, left / (st.endsAt - st.startedAt) * 1000), color: '#fff', track: 'rgba(255,255,255,.18)' }))}<div class="dial-center"><div class="dial-time" data-left>${clock(Math.max(0, left))}</div><div class="dial-label">${left > 0 ? 'until arrival' : `grace ${clock(Math.max(0, (st.endsAt + arrival.graceMs() - Date.now()) / 1000))}`}</div></div></div>
              <div class="grid g-2"><button class="btn btn-white btn-lg btn-block" data-arrived>${icon('shield-check')} I've arrived</button><button class="btn btn-glass btn-block" data-cancelt>${t('cancel')}</button></div>`
            : html`
              <div class="stepper"><button class="ib" data-min="-5" aria-label="Less time">${icon('minus')}</button><div class="val"><div class="caps">Expected travel time</div><div class="big" style="font-size:3.4rem">${minutes}<span class="dim"> min</span></div></div><button class="ib" data-min="5" aria-label="More time">${icon('plus')}</button></div>
              <button class="btn btn-white btn-lg btn-block" data-startt>${icon('timer')} Start arrival timer</button>
              ${isDemo() && s.fastDemo ? html`<p class="small" style="opacity:.65">Fast demo: 1 minute runs as 6 seconds.</p>` : ''}`}
          </section>
          <section class="card grad g-mint roomy" style="display:grid;gap:14px;justify-items:center;text-align:center">
            <div style="justify-self:stretch;text-align:left"><div class="caps">Layer 2</div><div class="hero-title">Offline compass</div><div class="hero-sub">GPS works without internet</div></div>
            <div class="compass"><span class="n">N</span><div class="needle" data-needle style="transform:rotate(${brg - head}deg)"><svg viewBox="0 0 24 24"><path d="M12 2 19 21 12 17 5 21Z" fill="#fff"/></svg></div></div>
            <div><div class="mid-num">${fmtDist(dist)}</div><div class="small" style="opacity:.75">${point ? L(point.name) : '—'} · ${loc.compassWord(brg)}</div></div>
            ${heading == null ? html`<label class="field" style="width:100%;text-align:left"><span style="color:rgba(255,255,255,.75)">No compass sensor here — simulate your heading (${Math.round(simHeading)}°)</span><input type="range" class="range" min="0" max="359" value="${simHeading}" data-heading></label>` : html`<p class="xs" style="opacity:.7">Compass active · point the arrow straight ahead and walk</p>`}
          </section>
        </div>
        <div class="grid g-hero-3">
          <section class="card">
            <div class="card-head"><h2 class="card-title"><span class="caps">Layer 3</span> SMS retries</h2><span class="badge ${q.some((m) => m.status !== 'sent') ? '' : 'ok'}">${q.filter((m) => m.status !== 'sent').length} waiting</span></div>
            <p class="small ink2">A 140-character SOS waits here and retries every 30 s and as soon as signal returns.</p>
            <div class="list mt-3">${q.slice(0, 5).map((m) => html`<div class="lrow"><span class="tile ${m.status === 'sent' ? 'ok' : 'warn'}">${icon(m.status === 'sent' ? 'check' : 'clock')}</span><span class="grow"><b>${m.status === 'sent' ? `Sent${m.via === 'demo' ? ' (demo)' : ''}` : m.status === 'ready' ? 'Signal back — tap to send' : 'Queued'}</b><span>${m.body.slice(0, 60)}… · tries ${m.tries || 0}</span></span>${m.status === 'ready' ? html`<a class="btn btn-sm" href="sms:?body=${encodeURIComponent(m.body)}">Send</a>` : ''}</div>`)}
              ${!q.length ? html`<p class="small muted">Queue is empty.</p>` : ''}</div>
            <div class="row wrap mt-3"><button class="btn btn-ghost btn-sm" data-queue>${icon('plus')} Queue a test SOS</button>${q.length ? html`<button class="btn btn-ghost btn-sm" data-clearq>${icon('trash-2')} Clear</button>` : ''}</div>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title"><span class="caps">Layer 4</span> Bluetooth relay</h2><span class="tag tag-info">${t('androidOnly')}</span></div>
            <p class="small ink2">With no signal at all, the Android app passes your SOS phone-to-phone over Bluetooth until one phone has signal.</p>
            <div class="row mt-4" style="justify-content:space-between" aria-hidden="true">
              ${['You', 'Phone A', 'Phone B', 'Tower'].map((n, i) => html`<div style="display:grid;justify-items:center;gap:6px"><span class="tile ${relayStep >= i ? 'ok' : ''}" style="transition:all .4s var(--ease-out);transform:scale(${relayStep === i ? 1.15 : 1})">${icon(i === 3 ? 'radio-tower' : 'smartphone')}</span><span class="xs muted">${n}</span></div>${i < 3 ? html`<span style="flex:1;height:2px;margin:0 6px 18px;background:${relayStep > i ? 'var(--success)' : 'var(--line-2)'};transition:background .4s"></span>` : ''}`)}
            </div>
            <button class="btn btn-ghost btn-block mt-3" data-relay ${relayStep >= 0 && relayStep < 3 ? 'disabled' : ''}>${icon('bluetooth')} ${relayStep === 3 ? 'Delivered · run again' : 'Simulate relay (demo)'}</button>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title"><span class="caps">Layer 5</span> Check-post QR pass</h2></div>
            ${qrUrl ? html`<div class="center"><div class="qr"><img src="${qrUrl}" alt="Check-post QR pass"></div><div class="row mt-3" style="justify-content:center"><button class="btn btn-sm" data-dlqr>${icon('download')} Save</button><button class="btn btn-ghost btn-sm" data-newqr>New pass</button></div></div>` : html`
              <form class="stack-sm" data-qr>
                <input class="input" name="vehicle" placeholder="Vehicle number (AP 31 AB 1234)" maxlength="16">
                <div class="form-row"><select class="select" name="from">${PLACES.map((p) => html`<option>${p.name}</option>`)}</select><select class="select" name="to">${PLACES.map((p, i) => html`<option ${i === PLACES.length - 1 ? 'selected' : ''}>${p.name}</option>`)}</select></div>
                <input class="input" name="eta" type="time" value="18:30" aria-label="Expected arrival">
                <button class="btn btn-block">${icon('qr-code')} Make pass</button>
              </form>`}
          </section>
        </div>
        <section class="card soft"><div class="row-top"><span class="tile">${icon('mountain')}</span><p class="small ink2">On the Araku / Ananthagiri ghat road the Android app switches to zero-signal mode automatically before signal is lost. Check-post staff scan the pass to log your trip — it contains only what you type above.</p></div></section>
      </div>`);
    };
    draw();
    arrival.ensureTicking();
    const offA = arrival.onArrival(() => {
      const l = el.querySelector('[data-left]');
      const st = arrival.state();
      if (l && st?.status === 'running') { const left = (st.endsAt - Date.now()) / 1000; l.textContent = clock(Math.max(0, left)); setDial(el.querySelector('[data-dial]'), Math.max(0, left / ((st.endsAt - st.startedAt) / 1000))); }
      else if (st?.status !== 'running' && el.querySelector('[data-left]')) draw();
    });
    const onOrient = (e) => {
      const h = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null);
      if (h == null) return;
      const first = heading == null;
      heading = h;
      if (first) { draw(); return; }
      const n = el.querySelector('[data-needle]');
      const here = loc.current();
      const { point } = nearestStaffed(here);
      if (n && point) n.style.transform = `rotate(${loc.bearing(here, point) - h}deg)`;
    };
    window.addEventListener('deviceorientationabsolute', onOrient);
    window.addEventListener('deviceorientation', onOrient);
    const offQ = store.subscribe('smsQueue', () => draw());
    const offs = [
      on(el, 'change', '[data-sim]', (e, i) => { setSetting('offlineSim', i.checked); toast(i.checked ? 'Simulating no signal — SOS SMS will queue' : 'Signal back — queued SMS will retry', i.checked ? 'warn' : 'ok'); if (!i.checked) window.dispatchEvent(new Event('online')); draw(); }),
      on(el, 'click', '[data-min]', (e, b) => { minutes = Math.max(5, Math.min(240, minutes + Number(b.dataset.min))); haptic(6); draw(); }),
      on(el, 'click', '[data-startt]', () => { arrival.startTimer({ minutes }); draw(); }),
      on(el, 'click', '[data-arrived]', () => { arrival.checkIn(); draw(); }),
      on(el, 'click', '[data-cancelt]', () => { arrival.cancelTimer(); draw(); }),
      on(el, 'input', '[data-heading]', (e, r) => { simHeading = Number(r.value); const here = loc.current(); const { point } = nearestStaffed(here); const n = el.querySelector('[data-needle]'); if (n && point) n.style.transform = `rotate(${loc.bearing(here, point) - simHeading}deg)`; r.previousElementSibling.textContent = `No compass sensor here — simulate your heading (${simHeading}°)`; }),
      on(el, 'click', '[data-queue]', () => { store.add('smsQueue', { body: alerts.buildMessage(), to: alerts.contactsInOrder().map((c) => c.phone), tries: 0, status: 'queued', test: true }); }),
      on(el, 'click', '[data-clearq]', () => store.set('smsQueue', [])),
      on(el, 'click', '[data-relay]', () => { relayStep = 0; draw(); const iv = setInterval(() => { relayStep++; haptic(15); draw(); if (relayStep >= 3) { clearInterval(iv); toast('Simulated: SOS reached the network via 2 phones', 'ok', { iconName: 'bluetooth' }); } }, 900); }),
      on(el, 'submit', '[data-qr]', async (e, f) => {
        e.preventDefault();
        const payload = `MOTHER001-PASS|${settings().name}|${f.vehicle.value.trim().toUpperCase() || '-'}|${f.from.value}→${f.to.value}|ETA ${f.eta.value}|${alerts.contactsInOrder()[0]?.phone || '-'}`;
        qrUrl = await QRCode.toDataURL(payload, { margin: 1, width: 440, color: { dark: '#111114', light: '#ffffff' } });
        store.add('passes', { payload });
        draw();
      }),
      on(el, 'click', '[data-dlqr]', () => downloadBlob(dataUrlToBlob(qrUrl), 'checkpost-pass.png')),
      on(el, 'click', '[data-newqr]', () => { qrUrl = null; draw(); }),
    ];
    return () => { offA(); offQ(); offs.forEach((f) => f()); window.removeEventListener('deviceorientationabsolute', onOrient); window.removeEventListener('deviceorientation', onOrient); };
  },
};

/* ═════════════════════════ Night drop & shelter ═════════════════════════ */
export const nightDrop = {
  render(el, { route }) {
    let people = 1;
    let bed = false;
    let from = 'here';
    let to = 'home';
    const draw = () => {
      const here = loc.current();
      const shelters = HELP_POINTS.filter((p) => p.type === 'shelter' || p.type === 'osc').map((p) => ({ p, d: loc.haversine(here, p) })).sort((a, b) => a.d - b.d);
      const reqs = store.list('nightRequests');
      const time = new Date(Date.now() + 15 * 60000);
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-main">
          <section class="card roomy stack">
            <div class="card-title">${icon('moon')} Request</div>
            <div class="form-row">
              <label class="field"><span>Where are you?</span><select class="select" data-from><option value="here">My current location</option>${PLACES.map((p) => html`<option value="${p.id}" ${from === p.id ? 'selected' : ''}>${p.name}</option>`)}</select></label>
              <label class="field"><span>Where to?</span><select class="select" data-to>${PLACES.map((p) => html`<option value="${p.id}" ${to === p.id ? 'selected' : ''}>${p.name}</option>`)}<option value="shelter" ${to === 'shelter' ? 'selected' : ''}>Nearest shelter</option></select></label>
            </div>
            <div class="stepper card soft tight"><button class="ib" data-p="-1" aria-label="Fewer people">${icon('minus')}</button><div class="val"><div class="caps">People</div><div class="mid-num">${people}</div></div><button class="ib" data-p="1" aria-label="More people">${icon('plus')}</button></div>
            <label class="lrow"><span class="tile info">${icon('tent')}</span><span class="grow"><b>I need a bed tonight</b><span>We will look for an open shelter</span></span><span class="switch"><input type="checkbox" data-bed ${bed ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span></label>
            <label class="field"><span>Anything we should know? (optional)</span><textarea class="textarea" data-note rows="3" maxlength="300" placeholder="With a baby, need wheelchair access…"></textarea></label>
            <div class="actionbar"><div class="meta"><b>${time.toLocaleDateString('en-IN', { weekday: 'short' })}, ${time.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</b><span>${people} ${people > 1 ? 'people' : 'person'}${bed ? ' · bed needed' : ''}</span></div><button class="btn btn-white" data-send>${icon('send')} Request now</button></div>
          </section>
          <div class="stack">
            <section class="card">
              <div class="card-head"><h2 class="card-title">${icon('tent')} Nearest shelters</h2><span class="tag tag-demo">Unverified pins</span></div>
              <div class="list">${shelters.slice(0, 4).map(({ p, d }) => html`<div class="lrow"><span class="tile">${icon(HP_TYPES[p.type].icon)}</span><span class="grow"><b>${L(p.name)}</b><span>${p.hours} · ${fmtDist(d)}</span></span></div>`)}</div>
            </section>
            <section class="card">
              <div class="card-head"><h2 class="card-title">${icon('scroll-text')} Your requests</h2></div>
              ${reqs.length ? html`<div class="timeline">${reqs.slice(0, 1).map((r) => r.steps.map((s) => html`<div class="tl-item ${s.done ? 'done' : ''}"><span class="tl-dot">${s.done ? icon('check') : ''}</span><div class="tl-body"><b>${s.label}</b><span>${s.done ? new Date(s.done).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Waiting'}</span></div></div>`))}</div>` : html`<p class="small muted">No requests yet. In production requests go to a partner service (police night drop / shelter desk) through n8n.</p>`}
            </section>
          </div>
        </div>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-p]', (e, b) => { people = Math.max(1, Math.min(8, people + Number(b.dataset.p))); draw(); }),
      on(el, 'change', '[data-bed]', (e, i) => { bed = i.checked; draw(); }),
      on(el, 'change', '[data-from]', (e, s) => { from = s.value; }),
      on(el, 'change', '[data-to]', (e, s) => { to = s.value; }),
      on(el, 'click', '[data-send]', async () => {
        const steps = [{ label: 'Request sent', done: Date.now() }, { label: 'Trip logged with your contacts', done: 0 }, { label: isDemo() ? 'Partner notified (demo)' : 'Partner notified', done: 0 }, { label: bed ? 'Shelter bed confirmed' : 'Driver assigned', done: 0 }];
        const fromP = from === 'here' ? { name: 'Current location', ...loc.current() } : PLACES.find((p) => p.id === from);
        const toP = to === 'shelter' ? { name: 'Nearest shelter' } : PLACES.find((p) => p.id === to);
        const r = store.add('nightRequests', { people, bed, from: fromP.name, to: toP.name, note: el.querySelector('[data-note]').value.slice(0, 300), steps });
        store.add('trips', { status: 'planned', from: fromP, to: toP, kind: 'night-drop' });
        if (n8nEnabled()) post('night_drop', { people, bed, from: fromP, to: toP.name, note: r.note });
        toast('Night drop requested', 'ok', { iconName: 'moon' });
        draw();
        [1, 2, 3].forEach((i) => setTimeout(() => {
          store.patch('nightRequests', r.id, (x) => ({ steps: x.steps.map((s, k) => (k === i ? { ...s, done: Date.now() } : s)) }));
          if (location.hash.includes('night-drop')) draw();
        }, i * 1600));
      }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Triggers ═════════════════════════ */
export const triggers = {
  render(el, { route }) {
    const draw = () => {
      const s = settings();
      const lvl = batteryLevel();
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-2">
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('vibrate')} Shake SOS</h2><span class="tag tag-ok">${t('worksToday')}</span></div>
            <p class="small ink2">Shake the phone hard three times within 1.5 seconds → 10-second countdown → SOS. Works without unlocking the app screen while it is open.</p>
            <label class="lrow mt-3"><span class="grow"><b>Shake to start SOS countdown</b></span><span class="switch accent"><input type="checkbox" data-shake ${s.shakeSOS ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span></label>
            <button class="btn btn-ghost btn-block mt-3" data-testshake>${icon('play')} Test: simulate 3 shakes</button>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('power')} Power button ×5</h2><span class="tag tag-info">${t('androidOnly')}</span></div>
            <p class="small ink2">Press the power button five times within 3 seconds — no need to look at the screen. A web page cannot read the power button, so this works in the Android app (foreground service).</p>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('battery-warning')} Battery last-gasp</h2><span class="tag tag-ok">${t('worksToday')}</span></div>
            <p class="small ink2">At 5 % battery the app sends your last location and route to your contacts — once per charge.</p>
            <div class="row between mt-3"><div><div class="mid-num">${lvl != null ? Math.round(lvl * 100) : '—'}<span class="dim">%</span></div><div class="xs muted">${lvl != null ? 'Current battery' : 'Battery level not available in this browser'}</div></div>
            <span class="switch"><input type="checkbox" data-gasp ${s.batteryGasp ? 'checked' : ''} aria-label="Battery last-gasp"><span class="track"></span><span class="knob"></span></span></div>
            <button class="btn btn-ghost btn-block mt-3" data-testgasp>${icon('battery-low')} Simulate 5 % battery</button>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('hand')} Silent tap replies</h2><span class="tag tag-ok">${t('worksToday')}</span></div>
            <p class="small ink2">During an SOS, responders can ask yes/no questions. 1 tap = yes, 2 taps = no. The phone vibrates once or twice to confirm. Nobody nearby hears anything.</p>
            <button class="btn btn-ghost btn-block mt-3" data-tap>${icon('hand')} Practise</button>
          </section>
        </div>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'change', '[data-shake]', async (e, i) => { if (i.checked && !(await enableMotion())) { i.checked = false; toast('Motion sensor permission was not given', 'warn'); return; } setSetting('shakeSOS', i.checked); }),
      on(el, 'click', '[data-testshake]', () => { simulateMotion('shake'); startCountdown({ reasons: ['Shake ×3 (test)'], source: 'shake' }); }),
      on(el, 'change', '[data-gasp]', (e, i) => setSetting('batteryGasp', i.checked)),
      on(el, 'click', '[data-testgasp]', () => lastGasp('simulated')),
      on(el, 'click', '[data-tap]', () => { if (!alerts.isActive()) toast('Practice — answers are not sent anywhere', 'info'); tapReplies(); }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Accessibility SOS ═════════════════════════ */
function flashAlert(times = 6) {
  const tk = openTakeover({ style: 'background:#fff;transition:background 120ms', label: 'Flash alert', content: html`<div style="flex:1;display:grid;place-items:center"><span style="font-size:clamp(3rem,14vw,6rem);font-weight:800;color:#111">SOS</span></div>` });
  let n = 0;
  const iv = setInterval(() => { tk.el.style.background = n % 2 ? '#fff' : '#e5254f'; haptic(200); if (++n >= times * 2) { clearInterval(iv); tk.close(); } }, 260);
}

export const accessibility = {
  render(el, { route }) {
    const draw = () => {
      const s = settings();
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-2">
          <section class="card grad g-violet roomy stack">
            <div class="row between"><div><div class="hero-title">Deaf-friendly</div><div class="hero-sub">Flashing screen and vibration instead of sound</div></div><span class="switch"><input type="checkbox" data-deaf ${s.deafMode ? 'checked' : ''} aria-label="Deaf-friendly mode"><span class="track"></span><span class="knob"></span></span></div>
            <button class="btn btn-glass" data-flash>${icon('zap')} Test flash alert</button>
            <form class="stack-sm" data-text>
              <label class="field"><span style="color:rgba(255,255,255,.8)">Text SOS — type what is happening</span><textarea class="textarea" name="msg" rows="3" maxlength="300" placeholder="I am being followed near the bus stop…"></textarea></label>
              <button class="btn btn-white">${icon('send')} Send text SOS</button>
            </form>
          </section>
          <section class="card grad g-sky roomy stack">
            <div class="row between"><div><div class="hero-title">Blind-friendly</div><div class="hero-sub">Voice guidance and very large targets</div></div><span class="switch"><input type="checkbox" data-blind ${s.blindMode ? 'checked' : ''} aria-label="Blind-friendly mode"><span class="track"></span><span class="knob"></span></span></div>
            <p class="small" style="opacity:.8">Every button in the app has a spoken label for TalkBack / VoiceOver. Voice-guided SOS turns the whole screen into one big button.</p>
            <button class="btn btn-white btn-lg" data-vsos>${icon('volume-2')} Voice-guided SOS</button>
            <div><div class="caps" style="margin-bottom:8px">Text size</div>${seg('scale', [['normal', 'Normal'], ['large', 'Large'], ['xl', 'Extra large']], s.scale || 'normal')}</div>
          </section>
        </div>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'change', '[data-deaf]', (e, i) => { setSetting('deafMode', i.checked); if (i.checked) flashAlert(2); }),
      on(el, 'change', '[data-blind]', (e, i) => { patchSettings({ blindMode: i.checked, scale: i.checked ? 'large' : settings().scale }); document.documentElement.dataset.scale = settings().scale; if (i.checked) speak('Blind-friendly mode on. Voice-guided SOS is available on this page.', speechLang()); draw(); }),
      on(el, 'click', '[data-flash]', () => flashAlert()),
      on(el, 'submit', '[data-text]', async (e, f) => {
        e.preventDefault();
        const msg = f.msg.value.trim();
        if (!msg) { toast('Type a short message first', 'warn'); return; }
        await alerts.trigger({ source: 'text-sos' });
        alerts.logEvent('text', { msg });
        if (settings().deafMode) flashAlert(2);
        f.reset();
      }),
      on(el, 'click', '[data-vsos]', () => {
        speak('Hold anywhere on the screen for three seconds to send S O S. Lift your finger to cancel.', speechLang());
        let timer = null;
        const tk = openTakeover({ style: 'background:var(--g-rose)', label: 'Voice-guided SOS. Hold anywhere for three seconds.', content: html`<button data-area style="flex:1;width:100%;color:#fff;display:grid;place-items:center;text-align:center;font-size:clamp(2rem,9vw,3.4rem);font-weight:800;line-height:1.2">Hold anywhere<br>for 3 seconds</button><button class="btn btn-glass btn-lg mt-3" data-x>${t('close')}</button>` });
        const area = tk.el.querySelector('[data-area]');
        area.addEventListener('pointerdown', () => { haptic(40); speak('Keep holding', speechLang()); timer = setTimeout(() => { tk.close(); speak('S O S sent. Help is on the way.', speechLang()); alerts.trigger({ source: 'voice-guided' }); }, 3000); });
        const cancel = () => { if (timer) { clearTimeout(timer); timer = null; speak('Cancelled', speechLang()); } };
        area.addEventListener('pointerup', cancel);
        area.addEventListener('pointerleave', cancel);
        tk.el.querySelector('[data-x]').onclick = () => tk.close();
      }),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name === 'scale') { setSetting('scale', e.detail.value); document.documentElement.dataset.scale = e.detail.value; } });
    return () => offs.forEach((f) => f());
  },
};
