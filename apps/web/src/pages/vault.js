// Vault (PIN-locked evidence with SHA-256 hashes + tamper-evident dossier) and the calculator disguise.
import { html, icon, raw, mount, on, toast, haptic, openSheet, ago, seg, askPin, downloadBlob, fmtDist } from '../core/ui.js';
import { t, L } from '../core/i18n.js';
import * as store from '../core/store.js';
import { settings, isDemo } from '../core/settings.js';
import { pageHead, empty, ticks } from '../components/widgets.js';
import * as vk from '../core/vault-key.js';
import { deviceKey, decryptJSON, encryptJSON, sha256, decryptBytes } from '../core/crypto.js';
import { decryptJournal } from './sakhi.js';
import { printHtml } from '../core/print.js';
import { setUnlocked } from '../router.js';

const KIND_ICON = { journal: 'notebook-pen', recording: 'audio-lines', scan: 'image', form: 'file-text', note: 'lock' };

async function collect() {
  const items = [];
  for (const e of await decryptJournal()) {
    if (!e.body) continue;
    items.push({ id: `j_${e.id}`, kind: 'journal', title: e.body.text.slice(0, 80) || 'Journal entry', at: e.createdAt, hash: e.hash, loc: e.body.location, detail: e.body.text });
  }
  for (const inc of store.list('incidents')) {
    (inc.chunks || []).forEach((c, i) => items.push({ id: c.id, kind: 'recording', title: `SOS recording · chunk ${i + 1}${inc.demo ? ' (demo)' : ''}`, at: c.t, hash: c.hash, loc: inc.trail?.[0], blob: c, inc: inc.id }));
  }
  for (const s of store.list('scans')) items.push({ id: s.id, kind: 'scan', title: `${s.kind}${s.name ? ` · ${s.name}` : ''}`, at: s.createdAt, hash: s.hash, blobId: s.blobId, type: s.type });
  for (const f of store.list('forms')) items.push({ id: f.id, kind: 'form', title: f.kind || 'Form', at: f.createdAt, hash: f.hash || (await sha256(f.text || JSON.stringify(f))), detail: f.text });
  const key = vk.getKey();
  if (key) for (const n of store.list('vaultNotes')) {
    const body = await decryptJSON(key, n.enc).catch(() => null);
    if (body) items.push({ id: n.id, kind: 'note', title: body.title || 'Private note', at: n.createdAt, hash: n.hash, detail: body.text });
  }
  return items.sort((a, b) => b.at - a.at);
}

const DECOY = [
  { kind: 'note', title: 'Shopping list — rice, dal, oil, soap', at: Date.now() - 86400_000 },
  { kind: 'note', title: 'Recipe: tomato pappu', at: Date.now() - 4 * 86400_000 },
  { kind: 'scan', title: 'Electricity bill — October', at: Date.now() - 20 * 86400_000 },
];

function dossier(items) {
  const owner = settings().name;
  const from = new Date(Math.min(...items.map((i) => i.at)));
  const to = new Date(Math.max(...items.map((i) => i.at)));
  return sha256(items.map((i) => i.hash).join('\n')).then((bundle) => printHtml(html`<div class="dossier">
    <h1>Evidence dossier</h1>
    <p><b>Owner:</b> ${owner} &nbsp; <b>Items:</b> ${items.length} &nbsp; <b>Period:</b> ${from.toLocaleString('en-IN')} – ${to.toLocaleString('en-IN')}</p>
    <p><b>Generated:</b> ${new Date().toLocaleString('en-IN')} with MOTHER:001. Each item's SHA-256 hash was computed on the phone when the item was saved; any change to an item changes its hash.</p>
    <table><thead><tr><th>#</th><th>Date & time</th><th>Type</th><th>Description</th><th>Location</th><th>SHA-256</th></tr></thead>
      <tbody>${items.map((it, i) => html`<tr><td>${i + 1}</td><td>${new Date(it.at).toLocaleString('en-IN')}</td><td>${it.kind}</td><td>${it.title}</td><td>${it.loc ? `${it.loc.lat.toFixed(5)}, ${it.loc.lng.toFixed(5)}` : '—'}</td><td>${it.hash}</td></tr>`)}</tbody></table>
    <p style="margin-top:12px"><b>Bundle hash</b> (SHA-256 of the item hashes in this order): <span style="font-family:monospace;word-break:break-all">${bundle}</span></p>
    <div class="cert">
      <b>Certificate under section 63, Bharatiya Sakshya Adhiniyam, 2023 — template</b><br>
      <i>To be completed and signed by the person producing the electronic records. Check the prescribed form with your lawyer or the court; this template only collects the usual details.</i><br><br>
      I, ______________________, son / daughter / wife of ______________________, residing at ______________________, state that:<br>
      1. The electronic records listed above (items 1 to ${items.length}) were produced by the device ______________________ (make / model), which was in my lawful control during the period stated.<br>
      2. The device was working properly during this period, and the records were stored in the ordinary course of its use.<br>
      3. The SHA-256 hash values listed above identify each record; the bundle hash identifies this list.<br>
      4. The statements above are true to the best of my knowledge and belief.<br><br>
      Place: __________ &nbsp;&nbsp; Date: __________ &nbsp;&nbsp; Signature: ______________________<br><br>
      <i>Expert certificate (Part B), where required:</i> ______________________________________________
    </div>
  </div>`));
}

export const vault = {
  async render(el, { route }) {
    let tab = 'all';
    const sel = new Set();
    const draw = async () => {
      if (!vk.isUnlocked()) {
        mount(el, html`<div class="page">${pageHead(route)}
          <section class="card grad g-violet roomy" style="display:grid;gap:16px;justify-items:center;text-align:center;max-width:640px;margin:0 auto;width:100%">
            <span class="avatar xl" style="--av:rgba(255,255,255,.16)">${icon('lock')}</span>
            <div class="hero-title">Vault is locked</div>
            <p style="opacity:.8">Recordings, journal entries, scans and forms — each with a SHA-256 hash. Locks itself after 60 seconds in the background.</p>
            ${vk.hasPins() ? html`<button class="btn btn-white btn-lg" data-unlock autofocus>${icon('key-round')} Unlock with PIN</button>` : html`<a class="btn btn-white btn-lg" href="#/settings/security">${icon('key-round')} Set your PINs first</a>`}
            ${isDemo() && !vk.hasPins() ? html`<p class="xs" style="opacity:.7">Tip: Settings → Demo mode can set demo PINs 1234 (real) and 9999 (duress).</p>` : ''}
          </section></div>`);
        return;
      }
      if (vk.isDecoy()) {
        // Looks like a plain file locker: no app chrome, no menu, nothing that hints at MOTHER:001.
        mount(el, html`<div class="page" style="max-width:640px;margin:0 auto;padding:24px 16px">
          <header class="page-head"><h1 tabindex="-1" data-page-title>Files</h1></header>
          <section class="card"><div class="card-head"><h2 class="card-title">${icon('folder-lock')} Recent</h2><button class="btn btn-ghost btn-sm" data-lock>${icon('lock')} Lock</button></div>
          <div class="list">${DECOY.map((d) => html`<div class="lrow"><span class="tile">${icon(KIND_ICON[d.kind])}</span><span class="grow"><b>${d.title}</b><span>${ago(d.at)}</span></span></div>`)}</div></section></div>`);
        return;
      }
      const all = await collect();
      const items = tab === 'all' ? all : all.filter((i) => i.kind === tab);
      const counts = all.reduce((a, i) => { a[i.kind] = (a[i.kind] || 0) + 1; return a; }, {});
      mount(el, html`<div class="page">
        ${pageHead(route, { actions: html`<button class="btn" data-export ${all.length ? '' : 'disabled'}>${icon('printer')} Export dossier${sel.size ? ` (${sel.size})` : ''}</button><button class="btn btn-ghost" data-lock>${icon('lock')} Lock</button>` })}
        <div class="grid g-hero">
          <section class="card grad g-violet roomy score-card">
            <div><div class="hero-title">${all.length} items</div><div class="hero-sub">Tamper-evident · SHA-256 per item</div></div>
            <div class="row wrap" style="gap:22px">${Object.entries(KIND_ICON).map(([k, ic]) => html`<div><div class="mid-num">${counts[k] || 0}</div><div class="xs" style="opacity:.7">${icon(ic, 'style="width:12px;height:12px;display:inline"')} ${k}</div></div>`)}</div>
            ${ticks(Math.min(100, all.length * 4), { count: 40, cls: 'sm' })}
          </section>
          <section class="card stack">
            <div class="card-title">${icon('plus')} Add to the vault</div>
            <label class="btn btn-ghost" style="cursor:pointer;justify-content:flex-start">${icon('upload')} Upload a photo, screenshot or document<input type="file" multiple data-up hidden></label>
            <form class="stack-sm" data-note><input class="input" name="title" placeholder="Private note title" maxlength="80"><textarea class="textarea" name="text" rows="3" maxlength="4000" placeholder="Only you can read this (encrypted with your PIN)"></textarea><button class="btn btn-sm">${icon('lock')} Save note</button></form>
          </section>
        </div>
        <div class="row wrap rise">${seg('tab', [['all', 'All'], ['journal', 'Journal'], ['recording', 'Recordings'], ['scan', 'Scans'], ['form', 'Forms'], ['note', 'Notes']], tab)}<span class="grow"></span>${items.length ? html`<button class="btn btn-ghost btn-sm" data-selall>${sel.size ? 'Clear selection' : 'Select all'}</button>` : ''}</div>
        ${items.length ? html`<div class="list">${items.map((it) => html`<div class="lrow vault-item">
          <label class="check" style="background:none;padding:0;min-height:0"><input type="checkbox" data-sel="${it.id}" ${sel.has(it.id) ? 'checked' : ''}><span class="box">${icon('check')}</span></label>
          <span class="tile">${icon(KIND_ICON[it.kind])}</span>
          <span class="grow"><b>${it.title}</b><span>${new Date(it.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}${it.loc ? ` · ${it.loc.lat.toFixed(4)}, ${it.loc.lng.toFixed(4)}` : ''}</span><span class="hash">SHA-256 ${it.hash}</span></span>
          ${it.blob || it.blobId || it.detail ? html`<button class="ib sm" data-open="${it.id}" aria-label="Open">${icon(it.kind === 'recording' ? 'play' : 'eye')}</button>` : ''}
        </div>`)}</div>` : html`<section class="card">${empty('folder-lock', 'Nothing here yet', 'SOS recordings, journal entries and scans appear here automatically.')}</section>`}
      </div>`);
      el._items = all;
    };
    await draw();
    const offV = vk.onVault(() => draw());
    const offs = [
      on(el, 'click', '[data-unlock]', async () => {
        const pin = await askPin({ title: 'Unlock vault' });
        if (pin == null) return;
        const r = await vk.unlock(pin);
        if (r === 'wrong') { haptic([80, 50, 80]); toast('Wrong PIN', 'bad'); }
        if (r === 'locked') toast(vk.lockMessage(), 'bad');
      }),
      on(el, 'click', '[data-lock]', () => { const wasDecoy = vk.isDecoy(); vk.lock(); if (wasDecoy && settings().disguise) { setUnlocked(false); location.hash = '#/calc'; return; } toast('Vault locked', 'ok', { iconName: 'lock' }); }),
      on(el, 'change', '[data-sel]', (e, i) => { i.checked ? sel.add(i.dataset.sel) : sel.delete(i.dataset.sel); const b = el.querySelector('[data-export]'); if (b) b.innerHTML = String(html`${icon('printer')} Export dossier${sel.size ? ` (${sel.size})` : ''}`); }),
      on(el, 'click', '[data-selall]', () => { if (sel.size) sel.clear(); else (el._items || []).forEach((i) => sel.add(i.id)); draw(); }),
      on(el, 'click', '[data-export]', async () => { const all = el._items || []; const chosen = sel.size ? all.filter((i) => sel.has(i.id)) : all; if (chosen.length) dossier(chosen); }),
      on(el, 'change', '[data-up]', async (e, i) => {
        for (const f of i.files || []) {
          const id = `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          await store.putBlob(id, f);
          store.add('scans', { blobId: id, kind: 'Vault upload', name: f.name.slice(0, 80), type: f.type, size: f.size, hash: await sha256(f) });
        }
        toast('Added with SHA-256 hashes', 'ok');
        draw();
      }),
      on(el, 'submit', '[data-note]', async (e, f) => {
        e.preventDefault();
        const body = { title: f.title.value.trim().slice(0, 80), text: f.text.value.trim().slice(0, 4000) };
        if (!body.text) return;
        store.add('vaultNotes', { enc: await encryptJSON(vk.getKey(), body), hash: await sha256(JSON.stringify(body)) });
        draw();
      }),
      on(el, 'click', '[data-open]', async (e, b) => {
        const it = (el._items || []).find((x) => x.id === b.dataset.open);
        if (!it) return;
        if (it.kind === 'recording') {
          const enc = await store.getBlob(it.blob.id);
          const buf = await decryptBytes(await deviceKey(), it.blob.iv, enc);
          const url = URL.createObjectURL(new Blob([buf], { type: it.blob.type || 'audio/webm' }));
          const s = openSheet({ title: it.title, content: html`<audio controls autoplay src="${url}" style="width:100%"></audio><p class="hash mt-3">SHA-256 ${it.hash}</p>` });
          void s;
        } else if (it.blobId) {
          const blob = await store.getBlob(it.blobId);
          if (!blob) { toast('File not found on this device', 'warn'); return; }
          const url = URL.createObjectURL(blob);
          if ((it.type || blob.type || '').startsWith('image/')) openSheet({ title: it.title, content: html`<img src="${url}" alt="${it.title}" style="border-radius:16px;width:100%"><p class="hash mt-3">SHA-256 ${it.hash}</p><button class="btn btn-sm mt-3" data-dlf>${icon('download')} Download</button>` }).body.querySelector('[data-dlf]').onclick = () => downloadBlob(blob, it.title.replace(/[^\w.-]+/g, '_'));
          else downloadBlob(blob, it.title.replace(/[^\w.-]+/g, '_'));
        } else {
          openSheet({ title: it.title.slice(0, 60), content: html`<p style="white-space:pre-wrap">${it.detail}</p><p class="hash mt-3">SHA-256 ${it.hash}</p>` });
        }
      }),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name === 'tab') { tab = e.detail.value; draw(); } });
    return () => { offV(); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ Calculator disguise ═════════════════════════ */
function evaluate(expr) {
  const toks = expr.match(/(\d+\.?\d*|\.\d+|[+\-×÷])/g) || [];
  const out = [];
  const ops = [];
  const prec = { '+': 1, '-': 1, '×': 2, '÷': 2 };
  const apply = () => { const b = out.pop(); const a = out.pop(); const o = ops.pop(); out.push(o === '+' ? a + b : o === '-' ? a - b : o === '×' ? a * b : b === 0 ? NaN : a / b); };
  let expectNum = true;
  for (const tk of toks) {
    if (/[+\-×÷]/.test(tk)) {
      if (expectNum && tk === '-') { out.push(0); }
      while (ops.length && prec[ops.at(-1)] >= prec[tk]) apply();
      ops.push(tk); expectNum = true;
    } else { out.push(parseFloat(tk)); expectNum = false; }
  }
  while (ops.length && out.length >= 2) apply();
  const v = out.pop();
  if (v == null || !isFinite(v)) return 'Error';
  return String(Number(v.toPrecision(12)));
}

export const calc = {
  render(el) {
    let expr = '';
    let shown = '0';
    let lastExpr = '';
    const draw = () => {
      el.querySelector('[data-disp]').textContent = shown;
      el.querySelector('[data-expr]').textContent = lastExpr;
    };
    mount(el, html`<div class="calc" role="application" aria-label="Calculator">
      ${!settings().disguise ? html`<a href="#/settings/security" class="chip" style="position:fixed;top:max(14px,env(safe-area-inset-top));left:14px;background:#1c1c1e;color:#fff">${icon('arrow-left')} Back to app · preview</a>` : ''}
      <div class="calc-expr" data-expr></div>
      <div class="calc-display" data-disp aria-live="polite">0</div>
      <div class="calc-keys">
        ${[['AC', 'fn'], ['±', 'fn'], ['%', 'fn'], ['÷', 'op'], ['7'], ['8'], ['9'], ['×', 'op'], ['4'], ['5'], ['6'], ['-', 'op'], ['1'], ['2'], ['3'], ['+', 'op'], ['0', 'zero'], ['.'], ['=', 'op']].map(([k, c]) => html`<button type="button" class="${c || ''}" data-k="${k}" aria-label="${k}">${k === '-' ? '−' : k}</button>`)}
      </div>
    </div>`);
    const press = async (k) => {
      haptic(5);
      if (k === 'AC') { expr = ''; shown = '0'; lastExpr = ''; }
      else if (k === '±') { if (/^-?\d+\.?\d*$/.test(expr)) { expr = expr.startsWith('-') ? expr.slice(1) : '-' + expr; shown = expr; } }
      else if (k === '%') { const v = evaluate(expr || '0'); expr = v === 'Error' ? '' : String(Number(v) / 100); shown = expr || 'Error'; }
      else if (k === '=') {
        // Disguise: a 4-digit PIN followed by "=" opens the vault (real) or a decoy + silent SOS (duress)
        if (/^\d{4}$/.test(expr) && vk.hasPins()) {
          const r = await vk.unlock(expr);
          if (r === 'real' || r === 'duress') { setUnlocked(r === 'real'); expr = ''; shown = '0'; location.hash = '#/vault'; return; }
        }
        const v = evaluate(expr);
        lastExpr = expr.replace(/-/g, '−');
        expr = v === 'Error' ? '' : v;
        shown = v;
      } else {
        if (/[+\-×÷]/.test(k) && /[+\-×÷]$/.test(expr)) expr = expr.slice(0, -1);
        if (k === '.' && /\.\d*$/.test(expr.split(/[+\-×÷]/).pop())) return;
        expr = (expr === '0' ? '' : expr) + k;
        if (expr.length > 24) expr = expr.slice(0, 24);
        shown = expr.replace(/-/g, '−');
      }
      draw();
    };
    const off = on(el, 'click', '[data-k]', (e, b) => press(b.dataset.k));
    const kh = (e) => {
      const map = { '*': '×', '/': '÷', Enter: '=', Escape: 'AC', Backspace: 'BS' };
      const k = map[e.key] || e.key;
      if (k === 'BS') { expr = expr.slice(0, -1); shown = expr || '0'; draw(); return; }
      if (/^[0-9.+\-×÷=%]$/.test(k) || k === 'AC') { e.preventDefault(); press(k); }
    };
    document.addEventListener('keydown', kh);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#000000');
    return () => { off(); document.removeEventListener('keydown', kh); };
  },
};
