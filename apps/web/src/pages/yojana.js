// Yojana: scheme finder (one question per card + rule engine), scheme detail with document checklist,
// my applications with a bilingual printable form.
import { html, icon, raw, mount, on, toast, haptic, openSheet, ago, seg, safeUrl, esc } from '../core/ui.js';
import { t, L, lang } from '../core/i18n.js';
import * as store from '../core/store.js';
import { settings } from '../core/settings.js';
import { pageHead, ticks, empty, statusTag } from '../components/widgets.js';
import { QUESTIONS, SCHEMES, schemeById, evaluate, LAST_REVIEWED } from '../data/schemes.js';
import { sha256 } from '../core/crypto.js';
import { printHtml } from '../core/print.js';

const STATUS = {
  eligible: { label: { en: 'Eligible', te: 'అర్హులు', hi: 'पात्र' }, cls: 'tag-ok' },
  maybe: { label: { en: 'Maybe', te: 'బహుశా', hi: 'शायद' }, cls: 'tag-demo' },
  no: { label: { en: 'Not eligible', te: 'అర్హత లేదు', hi: 'पात्र नहीं' }, cls: 'tag-plan' },
};
const answers = () => store.get('yojanaAnswers') || {};

/* ═════════════════════════ Finder ═════════════════════════ */
export const finder = {
  render(el, { route }) {
    let i = (answers()._done || 0) >= QUESTIONS.length ? QUESTIONS.length : -1;
    let back = false;
    const draw = () => {
      const a = answers();
      if (i < 0) {
        mount(el, html`<div class="page">
          ${pageHead(route, { actions: html`<a class="btn btn-ghost" href="#/yojana/applications">${icon('clipboard-check')} My applications</a>` })}
          <section class="card grad g-mint roomy" style="display:grid;gap:18px;max-width:860px">
            <div class="hero-title">${QUESTIONS.length} quick questions</div>
            <p class="sentence" style="font-size:1.5rem">We check ${SCHEMES.length} central schemes for women and children and tell you what you can claim, which documents you need and where to apply.</p>
            <button class="btn btn-white btn-lg" data-begin style="justify-self:start">${icon('play')} ${t('start')}</button>
            <p class="xs" style="opacity:.7">Answers stay on this phone. Data last reviewed: ${LAST_REVIEWED}.</p>
          </section>
          <div class="grid g-tiles">${SCHEMES.slice(0, 6).map((s) => html`<a class="card ftile" href="#/yojana/${s.id}"><div class="top"><span class="tile lg ${s.tone}">${icon(s.icon)}</span><span class="go">${icon('arrow-up-right')}</span></div><div><h3>${L(s.name)}</h3><p>${L(s.short)}</p></div></a>`)}</div>
        </div>`);
        return;
      }
      if (i >= QUESTIONS.length) {
        const res = evaluate(a);
        const n = (k) => res.filter((r) => r.status === k).length;
        mount(el, html`<div class="page">
          ${pageHead(route, { actions: html`<button class="btn btn-ghost" data-restart>${icon('rotate-ccw')} Change answers</button><a class="btn btn-ghost" href="#/yojana/applications">${icon('clipboard-check')} My applications</a>` })}
          <div class="grid g-hero">
            <section class="card grad g-mint roomy score-card">
              <div><div class="hero-title">Your schemes</div><div class="hero-sub">Based on your answers · confirm on the official page</div></div>
              <div class="score-row"><span class="big"><span data-count="${n('eligible')}">0</span><span class="dim">/${res.length}</span></span><span class="score-label">${L(STATUS.eligible.label)}</span></div>
              ${ticks((n('eligible') / res.length) * 100, { count: 36 })}
              <div class="score-foot"><span>${L(STATUS.maybe.label)}: <b>${n('maybe')}</b></span><span>${L(STATUS.no.label)}: <b>${n('no')}</b></span></div>
            </section>
            <section class="card"><div class="card-head"><h2 class="card-title">${icon('info')} How to read this</h2></div>
              <ul class="stack-sm small ink2" style="list-style:disc;padding-left:18px"><li><b>Eligible</b> — your answers match the main rules.</li><li><b>Maybe</b> — depends on details we did not ask, such as income certificates or official beneficiary lists.</li><li>Amounts and rules change — every scheme links to its official page.</li><li>Andhra Pradesh and Telangana schemes will be added only from official state pages.</li></ul></section>
          </div>
          <div class="list">${res.map((r) => html`<a class="lrow card" href="#/yojana/${r.scheme.id}" style="padding:14px 16px">
            <span class="tile lg ${r.scheme.tone}">${icon(r.scheme.icon)}</span>
            <span class="grow"><b>${L(r.scheme.name)}</b><span>${r.reasons.join(' · ')}</span></span>
            <span class="tag ${STATUS[r.status].cls}">${L(STATUS[r.status].label)}</span>${icon('chevron-right', 'class="chev"')}</a>`)}</div>
        </div>`);
        return;
      }
      const q = QUESTIONS[i];
      const opts = q.type === 'yn' ? [['yes', { en: 'Yes', te: 'అవును', hi: 'हाँ' }], ['no', { en: 'No', te: 'కాదు', hi: 'नहीं' }]] : q.options;
      mount(el, html`<div class="page">${pageHead(route)}
        <section class="card grad g-mint roomy qcard ${back ? 'q-enter q-back' : 'q-enter'}" style="max-width:760px">
          <div class="row between"><span class="caps">${i + 1} / ${QUESTIONS.length}</span><button class="ib glass-ib sm" data-prev aria-label="${t('back')}" ${i === 0 ? 'disabled style="opacity:.3"' : ''}>${icon('arrow-left')}</button></div>
          <div class="progress"><i style="--p:${((i + 1) / QUESTIONS.length) * 100}"></i></div>
          <div class="row" style="gap:14px"><span class="tile lg">${icon(q.icon)}</span><h2>${L(q.q)}</h2></div>
          <div class="opts">${opts.map(([v, l]) => html`<button class="qopt" data-v="${v}" aria-pressed="${a[q.id] === v}">${L(l)} ${icon('chevron-right')}</button>`)}
            <button class="qopt" data-v="" style="background:transparent;border-style:dashed">${L({ en: 'Not sure / skip', te: 'తెలియదు / దాటవేయి', hi: 'पता नहीं / छोड़ें' })}</button></div>
        </section></div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-begin]', () => { i = 0; back = false; draw(); }),
      on(el, 'click', '[data-restart]', () => { store.set('yojanaAnswers', {}); i = 0; back = false; draw(); }),
      on(el, 'click', '[data-prev]', () => { if (i > 0) { i--; back = true; draw(); } }),
      on(el, 'click', '.qopt[data-v]', (e, b) => {
        const q = QUESTIONS[i];
        store.update('yojanaAnswers', (x) => { const n = { ...x }; if (b.dataset.v) n[q.id] = b.dataset.v; else delete n[q.id]; n._done = i + 1; return n; }, {});
        haptic(8);
        i++; back = false;
        draw();
      }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Scheme detail ═════════════════════════ */
function ensureApp(s) {
  let a = store.list('applications').find((x) => x.schemeId === s.id);
  if (!a) a = store.add('applications', { schemeId: s.id, status: 'draft', docs: {}, form: {} });
  return a;
}

export const detail = {
  render(el, { params, route }) {
    const s = schemeById(params.id);
    if (!s) { mount(el, html`<div class="page">${pageHead(route)}<section class="card">${empty('file-text', 'Scheme not found', '', html`<a class="btn mt-2" href="#/yojana">Back to schemes</a>`)}</section></div>`); return; }
    const draw = () => {
      const r = s.rule(answers());
      const app = store.list('applications').find((x) => x.schemeId === s.id);
      const docs = app?.docs || {};
      const missing = s.documents.filter((d) => !docs[d]).length;
      mount(el, html`<div class="page">
        ${pageHead(route, { title: L(s.name), desc: L(s.short) })}
        <div class="grid g-hero">
          <section class="card grad g-mint roomy stack">
            <div class="row between"><span class="badge light">${s.level}</span><span class="tag ${STATUS[r.status].cls}">${L(STATUS[r.status].label)}</span></div>
            <ul class="stack-sm" style="list-style:none">${s.benefits.map((b) => html`<li class="row-top"><span class="tile" style="width:30px;height:30px">${icon('check')}</span><span style="padding-top:4px">${b}</span></li>`)}</ul>
            <p class="small" style="opacity:.75">${r.reasons.join(' · ')}</p>
            <div class="row wrap"><a class="btn btn-white" href="${safeUrl(s.link)}" target="_blank" rel="noopener noreferrer">${icon('external-link')} Official page</a>${app ? html`<a class="btn btn-glass" href="#/yojana/applications">${icon('clipboard-check')} My application</a>` : html`<button class="btn btn-glass" data-apply>${icon('file-pen')} Start application</button>`}</div>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('clipboard')} Documents</h2>${app ? html`<span class="badge ${missing ? '' : 'ok'}">${missing ? `${missing} missing` : 'All ready'}</span>` : ''}</div>
            <div class="stack-sm">${s.documents.map((d) => html`<label class="check"><input type="checkbox" data-doc="${d}" ${docs[d] ? 'checked' : ''}><span class="box">${icon('check')}</span><span class="grow small ${docs[d] ? '' : app ? 'bad' : ''}" style="font-weight:600">${d}</span></label>`)}</div>
            <label class="btn btn-ghost btn-sm mt-3" style="cursor:pointer">${icon('camera')} Scan a document to the Vault<input type="file" accept="image/*,application/pdf" capture="environment" data-scan hidden></label>
          </section>
        </div>
        <section class="card">
          <div class="card-head"><h2 class="card-title">${icon('list-checks')} How to apply</h2></div>
          <div class="timeline">${s.apply.map((step, k) => html`<div class="tl-item ${k === 0 ? 'now' : ''}"><span class="tl-dot">${k + 1}</span><div class="tl-body"><b>${step}</b></div></div>`)}</div>
          <p class="hint mt-3">Summary written from the official page. Last reviewed ${LAST_REVIEWED}. Always confirm amounts and rules at <a class="btn-link" href="${safeUrl(s.link)}" target="_blank" rel="noopener noreferrer">${s.link.replace(/^https?:\/\//, '')}</a>.</p>
        </section>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-apply]', () => { ensureApp(s); toast('Application started — tick your documents', 'ok'); draw(); }),
      on(el, 'change', '[data-doc]', (e, i) => { const app = ensureApp(s); store.patch('applications', app.id, (x) => ({ docs: { ...x.docs, [i.dataset.doc]: i.checked } })); haptic(6); draw(); }),
      on(el, 'change', '[data-scan]', async (e, i) => {
        const f = i.files?.[0];
        if (!f) return;
        const id = `scan_${Date.now()}`;
        await store.putBlob(id, f);
        store.add('scans', { blobId: id, kind: `${s.id} document`, type: f.type, size: f.size, hash: await sha256(f) });
        toast('Saved to your Vault with a SHA-256 hash', 'ok', { iconName: 'folder-lock' });
      }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ My applications ═════════════════════════ */
const TE = { name: 'దరఖాస్తుదారు పేరు', guardian: 'భర్త / తండ్రి పేరు', dob: 'పుట్టిన తేదీ', phone: 'ఫోన్ నంబర్', address: 'చిరునామా', aadhaar4: 'ఆధార్ చివరి 4 అంకెలు', bank4: 'బ్యాంకు ఖాతా చివరి 4 అంకెలు', child: 'బిడ్డ పేరు' };
const FIELDS = [['name', 'Applicant name'], ['guardian', 'Husband / father name'], ['dob', 'Date of birth'], ['phone', 'Phone'], ['address', 'Address'], ['aadhaar4', 'Aadhaar — last 4 digits only'], ['bank4', 'Bank account — last 4 digits only'], ['child', 'Child name (if any)']];

function formSheet(app, s) {
  return new Promise((resolve) => {
    const f0 = { name: settings().name, child: store.list('children')[0]?.name || '', ...app.form };
    const sh = openSheet({
      title: `Fill · ${L(s.name)}`,
      content: html`<form class="stack" data-f>
        ${FIELDS.map(([k, l]) => html`<label class="field"><span>${l} <span class="muted" lang="te">· ${TE[k]}</span></span><input class="input" name="${k}" value="${f0[k] || ''}" maxlength="${k.endsWith('4') ? 4 : 120}" ${k.endsWith('4') ? raw('inputmode="numeric" pattern="\\d{4}"') : ''}></label>`)}
        <p class="hint">For your safety only the last 4 digits of Aadhaar and bank numbers are kept. Write the full numbers by hand on the printed form.</p>
        <button class="btn btn-lg btn-block">${icon('check')} ${t('save')}</button>
      </form>`,
      onClose: () => resolve(null),
    });
    sh.body.querySelector('[data-f]').addEventListener('submit', (e) => {
      e.preventDefault();
      const out = {};
      for (const [k] of FIELDS) out[k] = e.target[k].value.trim().slice(0, 120);
      out.aadhaar4 = out.aadhaar4.replace(/\D/g, '').slice(0, 4);
      out.bank4 = out.bank4.replace(/\D/g, '').slice(0, 4);
      resolve(out);
      sh.close('saved');
    });
  });
}

function printForm(app, s) {
  const f = app.form || {};
  printHtml(html`<div class="dossier">
    <h1>${s.name.en}</h1><p>${s.name.te}</p>
    <p style="font-size:12px">Application helper sheet prepared with MOTHER:001 on ${new Date().toLocaleDateString('en-IN')}. Attach to the official form; this is not an official form.</p>
    <table><tbody>${FIELDS.map(([k, l]) => html`<tr><th style="width:40%">${l}<br><span lang="te">${TE[k]}</span></th><td>${k.endsWith('4') && f[k] ? `XXXX XXXX ${f[k]}` : f[k] || ''}</td></tr>`)}</tbody></table>
    <h2 style="font-size:15px;margin-top:18px">Documents / పత్రాలు</h2>
    <table><tbody>${s.documents.map((d) => html`<tr><td>${app.docs?.[d] ? '☑' : '☐'} ${d}</td></tr>`)}</tbody></table>
    <p style="font-size:11px;margin-top:16px">Official page: ${s.link}</p>
  </div>`);
}

export const applications = {
  render(el, { route }) {
    const draw = () => {
      const apps = store.list('applications');
      mount(el, html`<div class="page">
        ${pageHead(route, { actions: html`<a class="btn btn-ghost" href="#/yojana">${icon('search')} Find schemes</a>` })}
        ${apps.length ? html`<div class="grid g-2">${apps.map((a) => {
          const s = schemeById(a.schemeId);
          if (!s) return '';
          const have = s.documents.filter((d) => a.docs?.[d]).length;
          const pct = Math.round((have / s.documents.length) * 100);
          return html`<section class="card stack">
            <div class="row between"><span class="tile lg ${s.tone}">${icon(s.icon)}</span>${seg(`st-${a.id}`, [['draft', 'Draft'], ['submitted', 'Submitted'], ['approved', 'Approved']], a.status || 'draft')}</div>
            <div><a class="h3" href="#/yojana/${s.id}">${L(s.name)}</a><p class="small muted mt-1">Started ${ago(a.createdAt)}</p></div>
            <div><div class="row between small"><span>Documents</span><b class="${have < s.documents.length ? 'bad' : 'ok'}">${have}/${s.documents.length}</b></div><div class="progress ${pct === 100 ? 'ok' : 'accent'} mt-2"><i style="--p:${pct}"></i></div></div>
            <div class="row wrap"><button class="btn btn-sm" data-fill="${a.id}">${icon('file-pen')} ${a.form && Object.keys(a.form).length ? 'Edit form' : 'Fill form'}</button><button class="btn btn-sm btn-ghost" data-print="${a.id}">${icon('printer')} Print / PDF</button><button class="ib sm" data-del="${a.id}" aria-label="Delete application">${icon('trash-2')}</button></div>
          </section>`;
        })}</div>` : html`<section class="card">${empty('clipboard-check', 'No applications yet', 'Open a scheme and press “Start application”.', html`<a class="btn mt-2" href="#/yojana">Find schemes</a>`)}</section>`}
        <section class="card soft"><div class="row-top"><span class="tile">${icon('info')}</span><p class="small ink2">The helper sheet prints in English and Telugu using your phone's fonts — choose “Save as PDF” to keep a copy. Filling the official PDF forms automatically is planned once the official forms and field maps are collected.</p></div></section>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-fill]', async (e, b) => { const a = store.find('applications', b.dataset.fill); const v = await formSheet(a, schemeById(a.schemeId)); if (v) { store.patch('applications', a.id, { form: v }); store.add('forms', { schemeId: a.schemeId, savedAt: Date.now() }); toast('Form saved', 'ok'); draw(); } }),
      on(el, 'click', '[data-print]', (e, b) => { const a = store.find('applications', b.dataset.print); printForm(a, schemeById(a.schemeId)); }),
      on(el, 'click', '[data-del]', (e, b) => { store.remove('applications', b.dataset.del); draw(); }),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name.startsWith('st-')) { store.patch('applications', e.detail.name.slice(3), { status: e.detail.value }); toast(`Marked ${e.detail.value}`, 'ok'); } });
    return () => offs.forEach((f) => f());
  },
};

export { esc };
