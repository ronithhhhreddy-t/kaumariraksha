// Mother: overview, MatruKavach danger signs, MCP card & vaccines, Manasu check-in, Poshan Thali, ASHA link,
// Kids' safety mode.
import { html, icon, raw, mount, on, toast, haptic, openSheet, ago, seg, fmtDist, fmtDate, confirmSheet, shareOrCopy, ymd } from '../core/ui.js';
import { t, L, lang, speechLang } from '../core/i18n.js';
import * as store from '../core/store.js';
import { settings, setSetting, isDemo, waHref, smsHref } from '../core/settings.js';
import * as alerts from '../core/alerts.js';
import { pageHead, groupTiles, ticks, ringCal, sparkline, avatar, empty } from '../components/widgets.js';
import { DANGER_SIGNS, VACCINE_VISITS, vaccineStatus, visitDue, MANASU_QUESTIONS, MANASU_OPTIONS, MEALS, STORIES } from '../data/health.js';
import { HELP_POINTS } from '../data/help-points.js';
import * as loc from '../core/location.js';
import { listen, speak, canListen, canSpeak, matchKeyword } from '../core/voice.js';
import { sha256 } from '../core/crypto.js';
import { dial } from './shield-b.js';

const ageText = (dob) => {
  const days = Math.floor((Date.now() - new Date(dob + 'T00:00:00')) / 86400000);
  if (days < 0) return 'not born yet';
  if (days < 7 * 15) return `${Math.floor(days / 7)} weeks`;
  if (days < 365 * 2) return `${Math.floor(days / 30.4)} months`;
  return `${Math.floor(days / 365.25)} years`;
};
const given = () => store.get('vaccineGiven') || {};
const children = () => store.list('children');
function nextDose(child) { return vaccineStatus(child, given()).find((v) => !v.done); }

function childForm(c = {}) {
  return new Promise((resolve) => {
    const s = openSheet({
      title: c.id ? `Edit ${c.name}` : 'Add a child',
      content: html`<form class="stack" data-f>
        <label class="field"><span>Name</span><input class="input" name="name" required maxlength="40" value="${c.name || ''}" autofocus></label>
        <label class="field"><span>Date of birth</span><input class="input" type="date" name="dob" required value="${c.dob || ''}" max="${ymd()}"></label>
        <div class="field"><span class="label">Gender</span>${seg('g', [['girl', 'Girl'], ['boy', 'Boy'], ['other', 'Other']], c.gender || 'girl')}</div>
        <div class="form-row"><label class="field"><span>Height (cm, optional)</span><input class="input" name="height" inputmode="numeric" value="${c.height || ''}" maxlength="3"></label><label class="field"><span>Identifying marks (optional)</span><input class="input" name="marks" value="${c.marks || ''}" maxlength="80"></label></div>
        <button class="btn btn-lg btn-block">${icon('check')} ${t('save')}</button>
      </form>`,
      onClose: () => resolve(null),
    });
    let g = c.gender || 'girl';
    s.body.addEventListener('segchange', (e) => { g = e.detail.value; });
    s.body.querySelector('[data-f]').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      resolve({ name: f.name.value.trim(), dob: f.dob.value, gender: g, height: f.height.value.replace(/\D/g, ''), marks: f.marks.value.trim() });
      s.close('saved');
    });
  });
}

/* ═════════════════════════ Overview ═════════════════════════ */
export const overview = {
  render(el, { route }) {
    const draw = () => {
      const kids = children();
      const s = settings();
      const preg = s.pregnancy || {};
      const k = kids[0];
      const nd = k?.dob ? nextDose(k) : null;
      const mood = store.list('moods')[0];
      const today = todaysPlate();
      mount(el, html`<div class="page">
        ${pageHead(route, { actions: html`<button class="btn" data-addkid>${icon('plus')} Add child</button>` })}
        <div class="grid g-hero">
          <section class="card grad g-peach roomy" data-focus="children" style="display:grid;gap:22px;align-content:space-between;min-height:300px">
            ${k ? html`<div class="row between"><div class="row" style="gap:14px">${avatar(k.name, { size: 'lg' })}<div><div class="hero-title">${k.name}</div><div class="hero-sub" style="color:rgba(255,255,255,.75)">${ageText(k.dob)} · ${k.gender}${k.demo ? ' · demo profile' : ''}</div></div></div><button class="ib glass-ib" data-editkid="${k.id}" aria-label="Edit child">${icon('pencil')}</button></div>
              ${nd ? html`<div><div class="caps" style="color:rgba(255,255,255,.7)">Next vaccines · ${L(nd.visit.label)}</div><div class="big mt-2">${nd.days < 0 ? html`${-nd.days}<span class="dim"> days late</span>` : nd.days === 0 ? html`Today` : html`${nd.days}<span class="dim"> days</span>`}</div>
                <div class="pills wrap mt-3">${nd.visit.doses.map((d) => html`<span class="pill sm">${d}</span>`)}</div></div>` : html`<div class="h2">All vaccines done 🎉</div>`}
              <a class="btn btn-white" href="#/mother/vaccines" style="justify-self:start">${icon('syringe')} Vaccination timeline</a>`
            : html`<div class="hero-title">Add your child</div><p style="opacity:.8">Vaccination reminders, danger-sign checks and the lost-child QR all use the child profile.</p><button class="btn btn-white" data-addkid style="justify-self:start">${icon('plus')} Add child</button>`}
          </section>
          <div class="stack">
            <section class="card">
              <div class="card-head"><h2 class="card-title" data-focus="pregnancy">${icon('baby')} Pregnancy</h2><span class="switch"><input type="checkbox" data-preg ${preg.on ? 'checked' : ''} aria-label="I am pregnant"><span class="track"></span><span class="knob"></span></span></div>
              ${preg.on ? html`<label class="field"><span>Due date</span><input class="input" type="date" data-due value="${preg.due || ''}"></label>${preg.due ? html`<p class="small ink2 mt-2">${Math.max(0, Math.round((new Date(preg.due) - Date.now()) / 86400000))} days to go · week ${Math.max(1, 40 - Math.round((new Date(preg.due) - Date.now()) / (7 * 86400000)))}</p>` : ''}` : html`<p class="small muted">Turn on to get pregnancy danger signs first and PMSMA check-up reminders on the 9th.</p>`}
            </section>
            <a class="card" href="#/mother/manasu"><div class="card-head"><h2 class="card-title">${icon('smile')} Manasu</h2>${icon('chevron-right', 'class="chev"')}</div>${mood ? html`<p class="small ink2">Last check-in ${ago(mood.createdAt)} · ${mood.band}</p>` : html`<p class="small muted">No check-in yet this week.</p>`}</a>
            <a class="card" href="#/mother/nutrition"><div class="card-head"><h2 class="card-title">${icon('salad')} Today's thali</h2><span class="chip">₹${today.cost}</span></div><p class="small ink2">${today.items.map((m) => L(m.name)).join(' · ')}</p></a>
          </div>
        </div>
        ${kids.length > 1 ? html`<div class="pills">${kids.map((c) => html`<button class="pill" data-editkid="${c.id}">${avatar(c.name, { size: 'xs' })} ${c.name} · ${ageText(c.dob)}</button>`)}</div>` : ''}
        <div class="grid g-tiles">${groupTiles('mother', { tones: { '/mother/danger-signs': 'accent', '/mother/vaccines': 'warn', '/mother/manasu': 'sky', '/mother/nutrition': 'ok', '/mother/kids': 'info' } })}</div>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-addkid]', async () => { const v = await childForm(); if (v?.name && v.dob) { store.add('children', v, { append: true }); toast(`${v.name} added`, 'ok'); draw(); } }),
      on(el, 'click', '[data-editkid]', async (e, b) => { const c = store.find('children', b.dataset.editkid); const v = await childForm(c); if (v?.name) { store.patch('children', c.id, { ...v, demo: false }); draw(); } }),
      on(el, 'change', '[data-preg]', (e, i) => { setSetting('pregnancy', { ...(settings().pregnancy || {}), on: i.checked }); draw(); }),
      on(el, 'change', '[data-due]', (e, i) => { setSetting('pregnancy', { ...(settings().pregnancy || {}), due: i.value }); draw(); }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ MatruKavach danger signs ═════════════════════════ */
export const dangerSigns = {
  render(el, { route }) {
    let group = settings().pregnancy?.on ? 'pregnancy' : 'newborn';
    const picked = new Set();
    let rec = null;
    let heard = '';
    const draw = () => {
      const signs = DANGER_SIGNS.filter((d) => d.group === group);
      const any = [...picked].some((id) => DANGER_SIGNS.find((d) => d.id === id));
      const here = loc.current();
      const phc = HELP_POINTS.filter((p) => p.type === 'phc' && p.staffed24x7).map((p) => ({ p, d: loc.haversine(here, p) })).sort((a, b) => a.d - b.d)[0];
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="row wrap rise">${seg('grp', [['pregnancy', L({ en: 'Pregnancy', te: 'గర్భం', hi: 'गर्भावस्था' })], ['newborn', L({ en: 'Newborn', te: 'నవజాత శిశువు', hi: 'नवजात' })]], group)}
          ${canListen ? html`<button class="btn ${rec ? 'btn-accent' : 'btn-ghost'}" data-voice>${icon(rec ? 'mic-off' : 'mic')} ${rec ? 'Listening… tap to stop' : 'Say the symptoms'}</button>` : ''}</div>
        ${heard ? html`<p class="small muted rise">Heard: “${heard}”</p>` : ''}
        <div class="grid g-main">
          <section class="card">
            <div class="stack-sm">${signs.map((d) => html`<label class="check danger"><input type="checkbox" data-sign="${d.id}" ${picked.has(d.id) ? 'checked' : ''}><span class="box">${icon('check')}</span><span class="tile ${picked.has(d.id) ? 'accent' : ''}" style="width:36px;height:36px">${icon(d.icon)}</span><span class="grow"><b style="font-weight:650">${L(d.text)}</b></span></label>`)}</div>
          </section>
          <div class="stack" data-result>
            ${any ? html`<section class="card grad g-rose roomy stack">
                <span class="badge light">${icon('triangle-alert')} ${picked.size} sign${picked.size > 1 ? 's' : ''}</span>
                <div class="h2" style="color:#fff">${t('dangerSign')}</div>
                <p style="opacity:.85">${[...picked].map((id) => L(DANGER_SIGNS.find((d) => d.id === id)?.text)).join(' · ')}</p>
                <button class="btn btn-white btn-lg btn-block" data-108>${icon('ambulance')} ${t('call108')}</button>
                ${phc ? html`<div class="glass" style="padding:14px"><div class="caps">Nearest 24×7 hospital</div><b>${L(phc.p.name)}</b><div class="small" style="opacity:.75">${fmtDist(phc.d)} · pin not yet verified</div></div>` : ''}
                <a class="btn btn-glass" href="#/mother/asha">${icon('hand-heart')} Tell my ASHA worker</a>
              </section>`
              : html`<section class="card soft"><div class="row-top"><span class="tile ok">${icon('shield-check')}</span><div><b>No danger signs selected</b><p class="small muted mt-1">Tap any sign you notice. Even one sign means going to a doctor now.</p></div></div></section>`}
            <section class="card soft"><div class="row-top"><span class="tile">${icon('info')}</span><p class="small ink2">${t('notDiagnosis')} The list follows the MCP card and must be reviewed by a health professional before launch.</p></div></section>
          </div>
        </div>
      </div>`);
    };
    draw();
    const log = () => { if (picked.size) store.add('dangerChecks', { signs: [...picked], group }); };
    const offs = [
      on(el, 'change', '[data-sign]', (e, i) => { i.checked ? picked.add(i.dataset.sign) : picked.delete(i.dataset.sign); if (i.checked) haptic([30, 30, 30]); draw(); }),
      on(el, 'click', '[data-108]', () => { log(); dial('108', '108 ambulance'); }),
      on(el, 'click', '[data-voice]', () => {
        if (rec) { rec.stop(); rec = null; draw(); return; }
        rec = listen({
          lang: speechLang(), continuous: true,
          onResult: ({ text, final }) => {
            if (!final) return;
            heard = text;
            DANGER_SIGNS.forEach((d) => { if (matchKeyword(text, d.kw)) { picked.add(d.id); group = d.group; } });
            draw();
          },
          onError: () => { rec = null; toast('Microphone not available — tap the signs instead', 'warn'); draw(); },
        });
        draw();
      }),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name === 'grp') { group = e.detail.value; draw(); } });
    return () => { log(); rec?.stop(); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ MCP card & vaccines ═════════════════════════ */
export const vaccines = {
  render(el, { route }) {
    let kidId = children()[0]?.id;
    const now = new Date();
    let ym = { y: now.getFullYear(), m: now.getMonth() };
    const draw = () => {
      const kids = children();
      const k = kids.find((c) => c.id === kidId) || kids[0];
      if (!k) { mount(el, html`<div class="page">${pageHead(route)}<section class="card">${empty('baby', 'No child profile', 'Add a child in the Mother tab to build the timeline.', html`<a class="btn mt-2" href="#/mother">Open Mother</a>`)}</section></div>`); return; }
      const st = vaccineStatus(k, given());
      const nd = st.find((v) => !v.done);
      const marks = {};
      for (const v of st) marks[ymd(v.due)] = v.done ? 'done' : v.status === 'overdue' ? 'over' : 'due';
      const done = st.filter((v) => v.done).length;
      const monthName = new Date(ym.y, ym.m, 1).toLocaleDateString(lang() === 'en' ? 'en-IN' : `${lang()}-IN`, { month: 'long', year: 'numeric' });
      mount(el, html`<div class="page">
        ${pageHead(route)}
        ${kids.length > 1 ? html`<div class="pills rise">${kids.map((c) => html`<button class="pill ${c.id === k.id ? 'on' : ''}" data-kid="${c.id}">${avatar(c.name, { size: 'xs' })} ${c.name}</button>`)}</div>` : ''}
        <div class="grid g-hero">
          <section class="card grad g-ember roomy" style="display:grid;gap:18px">
            <div class="row between"><div><div class="hero-title">${k.name}</div><div class="hero-sub" style="color:rgba(255,255,255,.75)">Born ${fmtDate(k.dob + 'T00:00:00', lang())} · ${ageText(k.dob)}</div></div><span class="badge light">${done}/${st.length} visits</span></div>
            <div class="row between"><button class="ib glass-ib sm" data-mo="-1" aria-label="Previous month">${icon('chevron-left')}</button><b>${monthName}</b><button class="ib glass-ib sm" data-mo="1" aria-label="Next month">${icon('chevron-right')}</button></div>
            ${ringCal({ year: ym.y, month: ym.m, marks, clickable: true })}
            <div class="row wrap small" style="gap:14px;opacity:.8"><span>◯ due</span><span style="color:#b9ffd9">◯ given</span><span>● today</span></div>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('bell-ring')} Next</h2>${nd ? html`<span class="tag ${nd.status === 'overdue' ? 'tag-danger' : nd.status === 'due' ? 'tag-demo' : 'tag-plan'}">${nd.status}</span>` : ''}</div>
            ${nd ? html`<div class="mid-num">${L(nd.visit.label)}</div><p class="small muted mt-1">${fmtDate(nd.due, lang())} · ${nd.days < 0 ? `${-nd.days} days late` : nd.days === 0 ? 'today' : `in ${nd.days} days`}</p>
              <div class="pills wrap mt-3">${nd.visit.doses.map((d) => html`<span class="chip">${icon('syringe')} ${d}</span>`)}</div>
              <button class="btn btn-ok btn-block mt-4" data-given="${nd.visit.id}">${icon('check')} Mark as given today</button>` : html`<p>All scheduled visits are done.</p>`}
            <div class="row wrap mt-4"><button class="btn btn-ghost btn-sm" data-notif>${icon('bell')} Reminders</button><button class="btn btn-ghost btn-sm" data-voice>${icon('volume-2')} Voice reminder</button>
              <label class="btn btn-ghost btn-sm" style="cursor:pointer">${icon('camera')} Scan MCP card<input type="file" accept="image/*" capture="environment" data-scan hidden></label></div>
            <p class="hint mt-2">Reminders 2 days before and on the day. Reading dates from the MCP card photo (OCR) is planned — the photo is kept safely in your Vault.</p>
          </section>
        </div>
        <section class="card">
          <div class="card-head"><h2 class="card-title">${icon('list-checks')} National Immunization Schedule</h2><span class="tag tag-plan">Verify with MoHFW</span></div>
          <div class="timeline">${st.map((v) => html`<div class="tl-item ${v.done ? 'done' : v.status === 'overdue' ? 'bad' : v === nd ? 'now' : 'planned'}">
            <span class="tl-dot">${v.done ? icon('check') : v.status === 'overdue' ? icon('triangle-alert') : ''}</span>
            <div class="tl-body"><div class="row between wrap"><b>${L(v.visit.label)} · ${fmtDate(v.due, lang())}</b>${v.done ? html`<span class="small ok">Given ${v.givenOn}</span>` : html`<button class="btn btn-sm btn-ghost" data-given="${v.visit.id}">Mark given</button>`}</div>
            <span>${v.visit.doses.join(' · ')}</span>
            ${!v.done ? html`<div class="hatch mt-2" style="height:8px;border-radius:6px;width:${Math.max(8, Math.min(100, 100 - v.days))}%"></div>` : ''}</div></div>`)}</div>
        </section>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-kid]', (e, b) => { kidId = b.dataset.kid; draw(); }),
      on(el, 'click', '[data-mo]', (e, b) => { ym.m += Number(b.dataset.mo); if (ym.m < 0) { ym.m = 11; ym.y--; } if (ym.m > 11) { ym.m = 0; ym.y++; } draw(); }),
      on(el, 'click', '[data-given]', (e, b) => {
        const k = children().find((c) => c.id === kidId) || children()[0];
        store.update('vaccineGiven', (g) => ({ ...g, [`${k.id}:${b.dataset.given}`]: ymd() }), {});
        haptic([20, 40, 20]); toast('Marked as given', 'ok', { iconName: 'syringe' }); draw();
      }),
      on(el, 'click', '.cal .day[data-date]', (e, b) => {
        const k = children().find((c) => c.id === kidId) || children()[0];
        const v = vaccineStatus(k, given()).find((x) => ymd(x.due) === b.dataset.date);
        if (v) toast(`${L(v.visit.label)}: ${v.visit.doses.join(', ')}`, v.done ? 'ok' : 'info', { iconName: 'syringe', ms: 4000 });
      }),
      on(el, 'click', '[data-notif]', async () => {
        if (!('Notification' in window)) { toast('Notifications are not supported here — in-app reminders still work', 'warn'); return; }
        const p = await Notification.requestPermission();
        setSetting('vaccineNotify', p === 'granted');
        toast(p === 'granted' ? 'Reminders on' : 'Notifications blocked — you will see reminders inside the app', p === 'granted' ? 'ok' : 'warn');
      }),
      on(el, 'click', '[data-voice]', () => {
        const k = children().find((c) => c.id === kidId) || children()[0];
        const nd = nextDose(k);
        if (!nd) return;
        const msg = { en: `${k.name} has vaccines due ${nd.days <= 0 ? 'now' : `in ${nd.days} days`}: ${nd.visit.doses.slice(0, 3).join(', ')}.`, te: `${k.name}కి ${nd.days <= 0 ? 'ఇప్పుడు' : `${nd.days} రోజుల్లో`} టీకాలు వేయించాలి.`, hi: `${k.name} को ${nd.days <= 0 ? 'अभी' : `${nd.days} दिन में`} टीके लगवाने हैं।` }[lang()];
        if (!canSpeak) { toast(msg, 'info'); return; }
        speak(msg, speechLang());
      }),
      on(el, 'change', '[data-scan]', async (e, i) => {
        const f = i.files?.[0];
        if (!f) return;
        const id = `scan_${Date.now()}`;
        await store.putBlob(id, f);
        store.add('scans', { blobId: id, kind: 'MCP card', type: f.type, size: f.size, hash: await sha256(f) });
        toast('MCP card photo saved to your Vault', 'ok', { iconName: 'folder-lock' });
      }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Manasu ═════════════════════════ */
export const manasu = {
  render(el, { route }) {
    let i = -1;
    const ans = {};
    let back = false;
    const result = () => {
      let score = 0;
      for (const q of MANASU_QUESTIONS) { const v = ans[q.id] ?? 0; score += q.reverse ? 3 - v : v; }
      const crisis = (ans.q7 ?? 0) > 0;
      const band = crisis || score >= 13 ? 'high' : score >= 7 ? 'medium' : 'low';
      return { score, crisis, band };
    };
    const draw = () => {
      const hist = store.list('moods').slice(0, 10).reverse();
      if (i < 0) {
        mount(el, html`<div class="page">
          ${pageHead(route)}
          <div class="grid g-hero">
            <section class="card grad g-sky roomy" style="display:grid;gap:16px;align-content:space-between;min-height:280px">
              <div class="hero-title">How have you been feeling?</div>
              <p class="sentence" style="font-size:1.4rem">Seven gentle questions about the past week. Your answers stay on this phone.</p>
              <button class="btn btn-white btn-lg" data-start style="justify-self:start">${icon('play')} ${t('start')}</button>
            </section>
            <section class="card"><div class="card-head"><h2 class="card-title">${icon('activity')} Your check-ins</h2></div>
              ${hist.length > 1 ? html`${sparkline(hist.map((h) => h.score), { color: 'var(--sky)', min: 0, max: 21 })}<p class="small muted mt-2">Lower is better · last ${ago(hist.at(-1).createdAt)}</p>` : hist.length ? html`<p class="small ink2">One check-in ${ago(hist[0].createdAt)} (${hist[0].band}).</p>` : html`<p class="small muted">No check-ins yet.</p>`}
              <a class="btn btn-ghost btn-block mt-3" href="#/shield/helplines">${icon('phone-call')} Tele-MANAS 14416 · free, 24×7</a></section>
          </div>
        </div>`);
        return;
      }
      if (i >= MANASU_QUESTIONS.length) {
        const r = result();
        mount(el, html`<div class="page">${pageHead(route)}
          <section class="card grad ${r.band === 'high' ? 'g-rose' : r.band === 'medium' ? 'g-peach' : 'g-mint'} roomy stack" style="max-width:760px">
            <span class="badge light">${r.band === 'high' ? 'Please talk to someone today' : r.band === 'medium' ? 'Some signs of stress' : 'You are doing okay'}</span>
            <div class="h2" style="color:#fff">${r.crisis ? 'You do not have to carry this alone.' : r.band === 'high' ? 'It sounds like a very hard week.' : r.band === 'medium' ? 'It has been a heavy week.' : 'Thank you for checking in.'}</div>
            <p style="opacity:.85">${r.band === 'low' ? 'Keep resting when the baby rests, eat well and talk to someone you trust. Check in again next week.' : 'Many new mothers feel this way, and it gets better with support. A trained counsellor at Tele-MANAS can help — the call is free and private.'}</p>
            ${r.band !== 'low' ? html`<div class="grid g-2"><button class="btn btn-white btn-lg btn-block" data-call="14416">${icon('phone-call')} Call Tele-MANAS 14416</button>${alerts.contactsInOrder()[0] ? html`<button class="btn btn-glass btn-lg btn-block" data-callc>${icon('heart-handshake')} Call ${alerts.contactsInOrder()[0].name}</button>` : ''}</div>` : ''}
            <p class="xs" style="opacity:.7">A screening aid written for this app, not a diagnosis.</p>
            <button class="btn btn-glass" data-again style="justify-self:start">${icon('rotate-ccw')} Done</button>
          </section></div>`);
        return;
      }
      const q = MANASU_QUESTIONS[i];
      mount(el, html`<div class="page">${pageHead(route)}
        <section class="card grad g-violet roomy qcard ${back ? 'q-enter q-back' : 'q-enter'}" style="max-width:760px">
          <div class="row between"><span class="caps">${i + 1} / ${MANASU_QUESTIONS.length}</span><button class="ib glass-ib sm" data-prev aria-label="${t('back')}" ${i === 0 ? 'disabled style="opacity:.3"' : ''}>${icon('arrow-left')}</button></div>
          <div class="progress"><i style="--p:${((i + 1) / MANASU_QUESTIONS.length) * 100}"></i></div>
          <h2>${L(q.text)}</h2>
          <div class="opts">${MANASU_OPTIONS.map((o) => html`<button class="qopt" data-v="${o.v}" aria-pressed="${ans[q.id] === o.v}">${L(o.label)} ${icon('chevron-right')}</button>`)}</div>
        </section></div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-start]', () => { i = 0; back = false; draw(); }),
      on(el, 'click', '[data-prev]', () => { if (i > 0) { i--; back = true; draw(); } }),
      on(el, 'click', '.qopt[data-v]', (e, b) => {
        const q = MANASU_QUESTIONS[i];
        ans[q.id] = Number(b.dataset.v);
        haptic(8);
        if (q.crisis && ans[q.id] > 0) { i = MANASU_QUESTIONS.length; }
        else i++;
        back = false;
        if (i >= MANASU_QUESTIONS.length) { const r = result(); store.add('moods', { score: r.score, band: r.band, crisis: r.crisis }); }
        draw();
      }),
      on(el, 'click', '[data-call]', (e, b) => dial(b.dataset.call, 'Tele-MANAS 14416')),
      on(el, 'click', '[data-callc]', () => { const c = alerts.contactsInOrder()[0]; dial(c.phone, c.name); }),
      on(el, 'click', '[data-again]', () => { i = -1; draw(); }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Poshan Thali ═════════════════════════ */
const SLOTS = ['breakfast', 'lunch', 'snack', 'dinner'];
function planFor(stage, dayIndex) {
  return SLOTS.map((slot, k) => {
    const opts = MEALS.filter((m) => m.slot === slot && (m.stage === 'both' || m.stage === stage));
    return opts[(dayIndex * 3 + k) % opts.length];
  });
}
function todaysPlate() {
  const stage = settings().pregnancy?.on ? 'pregnancy' : 'feeding';
  const d = new Date();
  const items = planFor(stage, d.getDay());
  return { items, cost: items.reduce((s, m) => s + m.cost, 0) };
}
export const nutrition = {
  render(el, { route }) {
    let stage = settings().pregnancy?.on ? 'pregnancy' : 'feeding';
    let day = new Date().getDay();
    const draw = () => {
      const items = planFor(stage, day);
      const date = new Date(); date.setDate(date.getDate() + (day - date.getDay()));
      const key = ymd(date);
      const eaten = store.get('mealsEaten') || {};
      const done = SLOTS.filter((s) => eaten[`${key}:${s}`]).length;
      const nutrients = [...new Set(items.flatMap((m) => m.nutrients))];
      const days = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="row wrap rise">${seg('stage', [['pregnancy', L({ en: 'Pregnancy', te: 'గర్భం', hi: 'गर्भावस्था' })], ['feeding', L({ en: 'Breastfeeding', te: 'పాలిచ్చే సమయం', hi: 'स्तनपान' })]], stage)}</div>
        <div class="grid g-hero">
          <section class="card grad g-mint roomy stack">
            <div class="row between"><div class="hero-title">${date.toLocaleDateString('en-IN', { weekday: 'long' })}'s thali</div><span class="badge light">₹${items.reduce((s, m) => s + m.cost, 0)} / day</span></div>
            <div class="row" style="gap:6px">${days.map((d, i) => html`<button class="ib glass-ib sm" data-day="${i}" style="${i === day ? 'background:#fff;color:#111' : ''}" aria-label="Day ${i + 1}">${d}</button>`)}</div>
            <div class="list">${items.map((m, k) => html`<label class="lrow" style="cursor:pointer"><span class="tile">${icon(['sun', 'soup', 'apple', 'moon'][k] || 'soup')}</span><span class="grow"><b>${L(m.name)}</b><span>${SLOTS[k]} · ₹${m.cost} · ${m.nutrients.join(', ')}</span></span><span class="switch ok"><input type="checkbox" data-eat="${key}:${SLOTS[k]}" ${eaten[`${key}:${SLOTS[k]}`] ? 'checked' : ''} aria-label="Eaten"><span class="track"></span><span class="knob"></span></span></label>`)}</div>
            <div>${ticks((done / 4) * 100, { count: 32, cls: 'sm' })}<p class="small mt-2" style="opacity:.75">${done} of 4 meals eaten</p></div>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('sprout')} What this plate gives you</h2></div>
            <div class="pills wrap">${nutrients.map((n) => html`<span class="chip">${n}</span>`)}</div>
            <ul class="stack-sm small ink2 mt-4" style="list-style:disc;padding-left:18px">
              <li>Take the iron-folic acid and calcium tablets from your ANM / ASHA as advised.</li>
              <li>Add a lemon or amla with iron-rich meals; avoid tea right after meals.</li>
              <li>Drink plenty of clean water${stage === 'feeding' ? ' — more while breastfeeding' : ''}.</li>
              <li>Take-home ration from the Anganwadi can cover some of these meals.</li>
            </ul>
            <p class="hint mt-3">Local Andhra / Telangana dishes with approximate costs. Nutritionist review pending — follow your doctor's advice for diabetes, anaemia or other conditions.</p>
          </section>
        </div>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-day]', (e, b) => { day = Number(b.dataset.day); draw(); }),
      on(el, 'change', '[data-eat]', (e, i) => { store.update('mealsEaten', (m) => ({ ...m, [i.dataset.eat]: i.checked }), {}); haptic(8); draw(); }),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name === 'stage') { stage = e.detail.value; draw(); } });
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ ASHA link ═════════════════════════ */
export const asha = {
  render(el, { route }) {
    const status = () => {
      const s = settings();
      const k = children()[0];
      const nd = k?.dob ? nextDose(k) : null;
      const dc = store.list('dangerChecks')[0];
      const lines = [`MOTHER:001 status for ${s.name}`];
      if (s.pregnancy?.on && s.pregnancy.due) lines.push(`Pregnant · due ${s.pregnancy.due}`);
      if (k) lines.push(`${k.name}, ${ageText(k.dob)}${nd ? ` · next vaccines ${L(nd.visit.label)} on ${ymd(nd.due)}${nd.status === 'overdue' ? ' (overdue)' : ''}` : ' · vaccines up to date'}`);
      lines.push(dc ? `Last danger-sign check ${ymd(dc.createdAt)}: ${dc.signs.map((id) => DANGER_SIGNS.find((d) => d.id === id)?.text.en).join(', ')}` : 'No danger signs reported');
      return lines.join('\n');
    };
    const draw = () => {
      const a = settings().asha;
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-hero">
          <section class="card roomy stack">
            <div class="card-title">${icon('hand-heart')} Your ASHA worker</div>
            <form class="form-row" data-f><label class="field"><span>Name</span><input class="input" name="name" value="${a.name}" maxlength="40" placeholder="ASHA didi's name"></label><label class="field"><span>Phone</span><input class="input" name="phone" value="${a.phone}" inputmode="tel" maxlength="16"></label><button class="btn" style="align-self:end">${icon('check')} ${t('save')}</button></form>
            <h3 class="caps mt-3">What will be shared</h3>
            <pre class="small" style="white-space:pre-wrap;background:var(--surface-2);padding:14px;border-radius:16px;font-family:var(--font-mono)">${status()}</pre>
            <div class="row wrap"><button class="btn btn-ok" data-wa ${a.phone ? '' : 'disabled'}>${icon('message-circle')} WhatsApp</button><button class="btn btn-ghost" data-sms ${a.phone ? '' : 'disabled'}>${icon('message-square-text')} SMS</button><button class="btn btn-ghost" data-copy>${icon('copy')} Copy</button></div>
          </section>
          <section class="card grad g-violet roomy" style="display:grid;gap:12px;align-content:start">
            <span class="tag tag-plan" style="justify-self:start">${t('planned')}</span>
            <div class="hero-title">ASHA dashboard</div>
            <p style="opacity:.8">Health workers will see high-risk mothers in their area who need a visit — only with each mother's consent.</p>
          </section>
        </div>
      </div>`);
    };
    draw();
    const send = (kind) => {
      const a = settings().asha;
      const href = kind === 'wa' ? waHref(a.phone, status()) : smsHref(a.phone, status());
      if (!href) { toast(`Demo: status shared with ${a.name || 'ASHA'} (simulated)`, 'ok'); return; }
      window.open(href, '_blank', 'noopener');
    };
    const offs = [
      on(el, 'submit', '[data-f]', (e, f) => { e.preventDefault(); setSetting('asha', { name: f.name.value.trim(), phone: f.phone.value.trim() }); toast('Saved', 'ok'); draw(); }),
      on(el, 'click', '[data-wa]', () => send('wa')),
      on(el, 'click', '[data-sms]', () => send('sms')),
      on(el, 'click', '[data-copy]', () => shareOrCopy({ title: 'Status for ASHA', text: status() })),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Kids' safety mode ═════════════════════════ */
export const kids = {
  render(el, { route }) {
    const draw = () => {
      const adults = store.list('safeAdults');
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-hero">
          <section class="card grad g-peach roomy" style="display:grid;gap:18px;text-align:center">
            <div class="hero-title">Need help? Press here</div>
            <button class="kids-sos" data-kidsos>${L({ en: 'HELP', te: 'సహాయం', hi: 'मदद' })}</button>
            <p style="opacity:.85">This tells Amma or Nanna right away where you are.</p>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('users')} My safe adults</h2><span class="chip">${adults.length}/5</span></div>
            <div class="grid g-3" style="gap:14px">${adults.map((a) => html`<div class="bloom">${avatar(a.name, { size: 'lg', flower: true })}<b>${a.name}</b><small>${a.relation}</small><button class="btn btn-sm btn-ghost" data-deladult="${a.id}" aria-label="Remove ${a.name}">${icon('x')}</button></div>`)}</div>
            ${adults.length < 5 ? html`<form class="form-row mt-3" data-adult><input class="input" name="name" placeholder="Name" required maxlength="30"><input class="input" name="relation" placeholder="Teacher, aunt…" maxlength="30"><button class="btn">${icon('plus')} ${t('add')}</button></form>` : ''}
          </section>
        </div>
        <h2 class="h3 rise">${L({ en: 'Stories', te: 'కథలు', hi: 'कहानियाँ' })}</h2>
        <div class="grid g-tiles">${STORIES.map((s, i) => html`<button class="card grad ${['g-sky', 'g-mint', 'g-violet', 'g-peach', 'g-rose'][i]} ftile" data-story="${s.id}" style="min-height:170px"><div class="top"><span class="tile lg">${icon(s.icon)}</span><span class="ib glass-ib sm">${icon('play')}</span></div><div><h3>${L(s.title)}</h3><p style="color:rgba(255,255,255,.75)">${L(s.text).slice(0, 60)}…</p></div></button>`)}</div>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-kidsos]', () => { haptic([100, 50, 100]); alerts.trigger({ source: 'child-sos' }); }),
      on(el, 'submit', '[data-adult]', (e, f) => { e.preventDefault(); store.add('safeAdults', { name: f.name.value.trim(), relation: f.relation.value.trim() }, { append: true }); draw(); }),
      on(el, 'click', '[data-deladult]', (e, b) => { store.remove('safeAdults', b.dataset.deladult); draw(); }),
      on(el, 'click', '[data-story]', (e, b) => {
        const s = STORIES.find((x) => x.id === b.dataset.story);
        const sh = openSheet({ title: L(s.title), content: html`<div class="story"><span class="tile lg info">${icon(s.icon)}</span><p>${L(s.text)}</p><div class="row wrap"><button class="btn" data-read>${icon('volume-2')} Read aloud</button></div>${lang() !== 'en' ? html`<p class="small muted">${s.text.en}</p>` : ''}</div>`, onClose: () => speechSynthesis?.cancel?.() });
        on(sh.body, 'click', '[data-read]', () => speak(L(s.text), speechLang(), { rate: 0.9 }));
        if (canSpeak) speak(L(s.text), speechLang(), { rate: 0.9 });
      }),
    ];
    return () => offs.forEach((f) => f());
  },
};
