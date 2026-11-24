// UI toolkit: safe HTML templating, toasts, sheets (draggable, spring-driven), takeovers, PIN pad,
// segmented controls, count-up numbers, haptics and formatting helpers.
import { iconSvg } from './icons.js';
import { spring, project, rubberband, VelocityTracker } from './spring.js';

/* ───────── Safe templating ───────── */
export class Raw {
  constructor(s) { this.s = String(s); }
  toString() { return this.s; }
}
export const raw = (s) => new Raw(s);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
export const esc = (s) => String(s).replace(/[&<>"'`]/g, (c) => ESC[c]);
function val(v) {
  if (v == null || v === false) return '';
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(val).join('');
  return esc(v);
}
/** Tagged template: interpolations are escaped unless wrapped in raw() or produced by html``. */
export function html(strings, ...vals) {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += val(vals[i]) + strings[i + 1];
  return new Raw(out);
}
export const icon = (name, extra) => raw(iconSvg(name, extra));
/** Allow only http(s)/tel/sms/mailto and same-page hash links. */
export function safeUrl(u) {
  const s = String(u || '').trim();
  if (/^(https?:|tel:|sms:|mailto:|#\/)/i.test(s)) return s;
  return '#/';
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Delegated event listener. Returns an unbind function. */
export function on(root, type, selector, handler, opts) {
  const fn = (e) => {
    const t = e.target.closest?.(selector);
    if (t && root.contains(t)) handler(e, t);
  };
  root.addEventListener(type, fn, opts);
  return () => root.removeEventListener(type, fn, opts);
}

export function mount(el, content) {
  el.innerHTML = String(content);
  stagger(el);
  wireSegs(el);
  el.querySelectorAll('[data-count]').forEach((n) => {
    const to = Number(n.dataset.count);
    if (isFinite(to)) countUp(n, to, { decimals: Number(n.dataset.dec || 0) });
  });
  return el;
}

/** Staggered entrance for cards and marked elements. */
export function stagger(root) {
  const els = root.querySelectorAll(':scope .card, :scope .rise');
  let i = 0;
  els.forEach((el) => {
    if (el.closest('.no-rise') || el.parentElement?.closest('.card')) return;
    el.style.setProperty('--i', Math.min(i++, 14));
    el.classList.add('rise-in');
    el.addEventListener('animationend', () => el.classList.remove('rise-in'), { once: true });
  });
}

/* ───────── Haptics ───────── */
let hapticsOn = true;
export const setHaptics = (v) => { hapticsOn = v; };
export function haptic(pattern = 12) {
  if (!hapticsOn) return;
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

/* ───────── Toasts (Dynamic-Island style capsule) ───────── */
let toastHost;
export function toast(message, type = 'info', { ms = 3200, iconName } = {}) {
  if (!toastHost) {
    toastHost = document.createElement('div');
    toastHost.className = 'toast-host';
    toastHost.setAttribute('role', 'status');
    toastHost.setAttribute('aria-live', 'polite');
    document.body.append(toastHost);
  }
  const ic = iconName || { ok: 'check', warn: 'triangle-alert', bad: 'circle-alert', info: 'info' }[type] || 'info';
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = String(html`<span class="ti">${icon(ic)}</span><span>${message}</span>`);
  toastHost.prepend(el);
  while (toastHost.children.length > 3) toastHost.lastChild.remove();
  const kill = () => {
    el.classList.add('out');
    el.addEventListener('animationend', () => el.remove(), { once: true });
    setTimeout(() => el.remove(), 400);
  };
  const t = setTimeout(kill, ms);
  el.addEventListener('click', () => { clearTimeout(t); kill(); });
  return kill;
}

/* ───────── Focus trap ───────── */
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function trapFocus(container, e) {
  if (e.key !== 'Tab') return;
  const f = [...container.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
  if (!f.length) return;
  const first = f[0];
  const last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
  else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
}

/* ───────── Sheets ───────── */
const isDesktop = () => matchMedia('(min-width: 1024px)').matches;
let sheetSeq = 0;
const openSheets = [];

/**
 * Open a bottom sheet (phone) / centred panel (desktop). Drag the grabber or header to dismiss;
 * the release velocity is projected so a flick throws it closed, Apple-style.
 */
export function openSheet({ title = '', content = '', dark = false, dismissible = true, onClose, className = '', label } = {}) {
  const id = `sheet-${++sheetSeq}`;
  const prevFocus = document.activeElement;
  const layer = document.createElement('div');
  layer.className = 'layer';
  layer.innerHTML = String(html`
    <div class="scrim"></div>
    <section class="sheet ${dark ? 'dark' : ''} ${className}" role="dialog" aria-modal="true" aria-labelledby="${id}-t" ${label ? raw(`aria-label="${esc(label)}"`) : ''}>
      <div class="sheet-grab" aria-hidden="true"></div>
      <header class="sheet-head">
        <h2 id="${id}-t">${title}</h2>
        ${dismissible ? html`<button class="ib sm" data-close aria-label="Close">${icon('x')}</button>` : ''}
      </header>
      <div class="sheet-body"></div>
    </section>`);
  document.body.append(layer);
  const scrim = layer.querySelector('.scrim');
  const sheet = layer.querySelector('.sheet');
  const body = layer.querySelector('.sheet-body');
  if (content instanceof Node) body.append(content);
  else body.innerHTML = String(content);
  wireSegs(body);

  const desktop = isDesktop();
  let anim = null;
  let pos = 0; // 0 = open, 1 = closed (fraction of travel)
  const travel = () => (desktop ? 60 : sheet.offsetHeight + 40);
  const apply = (p) => {
    pos = p;
    const clamped = Math.max(0, p);
    if (desktop) {
      sheet.style.transform = `translateY(${clamped * travel()}px) scale(${1 - clamped * 0.06})`;
      sheet.style.opacity = String(1 - Math.min(1, clamped * 1.4));
    } else {
      const y = p < 0 ? -rubberband(-p * travel(), travel()) : p * travel();
      sheet.style.transform = `translate3d(0, ${y}px, 0)`;
    }
    scrim.style.opacity = String(1 - Math.min(1, clamped));
  };
  scrim.classList.add('show');
  apply(1);
  requestAnimationFrame(() => {
    anim = spring({ from: 1, to: 0, response: desktop ? 0.32 : 0.42, damping: 1, precision: 0.001, onUpdate: apply });
  });

  let closed = false;
  const close = (reason = 'close', velocity = 0) => {
    if (closed) return;
    closed = true;
    anim?.stop();
    const v = velocity / travel();
    anim = spring({
      from: pos, to: 1.02, velocity: v, response: 0.3, damping: 1, precision: 0.002, onUpdate: apply,
      onComplete: () => {
        layer.remove();
        const i = openSheets.indexOf(api);
        if (i >= 0) openSheets.splice(i, 1);
        document.removeEventListener('keydown', keyh);
        if (prevFocus && document.contains(prevFocus)) prevFocus.focus?.({ preventScroll: true });
        onClose?.(reason);
      },
    });
  };

  const keyh = (e) => {
    if (openSheets[openSheets.length - 1] !== api) return;
    if (e.key === 'Escape' && dismissible) { e.preventDefault(); close('escape'); }
    trapFocus(sheet, e);
  };
  document.addEventListener('keydown', keyh);
  if (dismissible) scrim.addEventListener('click', () => close('scrim'));
  layer.querySelector('[data-close]')?.addEventListener('click', () => close('button'));

  // drag to dismiss (phone + desktop)
  if (dismissible) {
    const tracker = new VelocityTracker();
    let startY = 0;
    let startPos = 0;
    let dragging = false;
    let pid = null;
    const down = (e) => {
      if (e.button > 0) return;
      const fromBody = e.currentTarget === body;
      if (fromBody && body.scrollTop > 0) return;
      if (e.target.closest('input,textarea,select,button,a,.no-drag,.leaflet-container')) return;
      pid = e.pointerId;
      startY = e.clientY;
      startPos = pos;
      dragging = false;
      tracker.reset();
      tracker.add(e.clientY);
      anim?.stop();
    };
    const move = (e) => {
      if (pid !== e.pointerId) return;
      const dy = e.clientY - startY;
      if (!dragging) {
        if (Math.abs(dy) < 8) return;
        if (dy < 0 && e.currentTarget === body) { pid = null; return; }
        dragging = true;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ }
      }
      tracker.add(e.clientY);
      apply(startPos + dy / travel());
      e.preventDefault();
    };
    const up = (e) => {
      if (pid !== e.pointerId) return;
      pid = null;
      if (!dragging) return;
      dragging = false;
      const v = tracker.velocity();
      const projected = pos + project(v, 0.994) / travel();
      if (projected > 0.45 || v > 900) close('drag', v);
      else anim = spring({ from: pos, to: 0, velocity: v / travel(), response: 0.36, damping: 1, precision: 0.001, onUpdate: apply });
    };
    for (const el of [layer.querySelector('.sheet-grab'), layer.querySelector('.sheet-head'), body]) {
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    }
  }

  requestAnimationFrame(() => {
    const f = body.querySelector('[autofocus]') || sheet.querySelector(FOCUSABLE);
    f?.focus({ preventScroll: true });
  });

  const api = {
    el: sheet,
    body,
    close,
    setTitle(t) { sheet.querySelector('h2').textContent = t; },
    setContent(c) { body.innerHTML = String(c); wireSegs(body); },
  };
  openSheets.push(api);
  return api;
}

export const closeAllSheets = () => [...openSheets].filter((s) => !s.persist).forEach((s) => s.close('route'));

/* ───────── Full-screen takeovers ───────── */
export function openTakeover({ className = '', style = '', content = '', label = '' } = {}) {
  const el = document.createElement('div');
  el.className = `takeover ${className}`;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  if (label) el.setAttribute('aria-label', label);
  if (style) el.setAttribute('style', style);
  el.innerHTML = String(content);
  document.body.append(el);
  const keyh = (e) => trapFocus(el, e);
  document.addEventListener('keydown', keyh);
  requestAnimationFrame(() => el.querySelector('[autofocus]')?.focus() || el.querySelector(FOCUSABLE)?.focus({ preventScroll: true }));
  return {
    el,
    close() {
      document.removeEventListener('keydown', keyh);
      el.classList.add('out');
      setTimeout(() => el.remove(), 280);
    },
  };
}

/* ───────── PIN pad ───────── */
export function askPin({ title = 'Enter PIN', sub = '', dark = false, length = 4 } = {}) {
  return new Promise((resolve) => {
    let pin = '';
    let settled = false;
    const content = html`
      <p class="center muted small">${sub}</p>
      <div class="pin-dots" aria-hidden="true">${Array.from({ length }, () => html`<i></i>`)}</div>
      <p class="sr-only" aria-live="polite" data-count>0 of ${length} digits</p>
      <div class="pinpad">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => html`<button type="button" data-d="${n}" aria-label="${n}">${n}</button>`)}
        <button type="button" class="fn" data-fn="clear">Clear</button>
        <button type="button" data-d="0" aria-label="0">0</button>
        <button type="button" class="fn" data-fn="del" aria-label="Delete">${icon('delete')}</button>
      </div>`;
    const s = openSheet({
      title, content, dark,
      onClose: () => { document.removeEventListener('keydown', kh); if (!settled) resolve(null); },
    });
    const dots = s.body.querySelectorAll('.pin-dots i');
    const render = () => {
      dots.forEach((d, i) => d.classList.toggle('on', i < pin.length));
      s.body.querySelector('[data-count]').textContent = `${pin.length} of ${length} digits`;
    };
    const press = (d) => {
      if (pin.length >= length) return;
      pin += d;
      haptic(8);
      render();
      if (pin.length === length) {
        settled = true;
        setTimeout(() => { s.close('done'); resolve(pin); }, 140);
      }
    };
    on(s.body, 'click', '[data-d]', (e, b) => press(b.dataset.d));
    on(s.body, 'click', '[data-fn]', (e, b) => {
      if (b.dataset.fn === 'del') pin = pin.slice(0, -1);
      else pin = '';
      render();
    });
    const kh = (e) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') { pin = pin.slice(0, -1); render(); }
    };
    document.addEventListener('keydown', kh);
  });
}

export function shakeDots(root) {
  const d = root?.querySelector('.pin-dots');
  if (!d) return;
  d.classList.remove('shake');
  void d.offsetWidth;
  d.classList.add('shake');
}

/* ───────── Confirm ───────── */
export function confirmSheet({ title, message, okLabel = 'Confirm', cancelLabel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const s = openSheet({
      title,
      content: html`<p class="ink2">${message}</p>
        <div class="row mt-4" style="justify-content:flex-end">
          <button class="btn btn-ghost" data-no>${cancelLabel}</button>
          <button class="btn ${danger ? 'btn-accent' : ''}" data-yes autofocus>${okLabel}</button>
        </div>`,
      onClose: () => { if (!done) resolve(false); },
    });
    s.body.querySelector('[data-yes]').onclick = () => { done = true; s.close(); resolve(true); };
    s.body.querySelector('[data-no]').onclick = () => { done = true; s.close(); resolve(false); };
  });
}

/* ───────── Segmented controls with a sliding thumb ───────── */
export function seg(name, options, value, { block = false, label = '' } = {}) {
  return html`<div class="seg ${block ? 'block' : ''}" role="group" data-seg="${name}" ${label ? raw(`aria-label="${esc(label)}"`) : ''}>
    <span class="seg-thumb" aria-hidden="true"></span>
    ${options.map((o) => {
      const [v, l] = Array.isArray(o) ? o : [o, o];
      return html`<button type="button" data-v="${v}" aria-pressed="${String(v) === String(value)}">${l}</button>`;
    })}
  </div>`;
}

function placeThumb(segEl, instant = false) {
  const thumb = segEl.querySelector('.seg-thumb');
  const act = segEl.querySelector('button[aria-pressed="true"]');
  if (!thumb) return;
  if (!act) { thumb.style.opacity = '0'; return; }
  if (instant) thumb.style.transition = 'none';
  thumb.style.opacity = '1';
  thumb.style.width = act.offsetWidth + 'px';
  thumb.style.transform = `translateX(${act.offsetLeft}px)`;
  if (instant) requestAnimationFrame(() => { thumb.style.transition = ''; });
}

const segObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((entries) => entries.forEach((e) => placeThumb(e.target, true))) : null;

export function wireSegs(root) {
  root.querySelectorAll('.seg').forEach((s) => {
    if (s.dataset.wired) return;
    s.dataset.wired = '1';
    requestAnimationFrame(() => placeThumb(s, true));
    segObserver?.observe(s);
    s.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-v]');
      if (!b) return;
      s.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      placeThumb(s);
      haptic(6);
      s.dispatchEvent(new CustomEvent('segchange', { bubbles: true, detail: { name: s.dataset.seg, value: b.dataset.v } }));
    });
  });
}
export const refreshSegs = (root) => root.querySelectorAll('.seg').forEach((s) => placeThumb(s, true));

/* ───────── Numbers ───────── */
export function countUp(el, to, { dur = 900, decimals = 0, from = 0, suffix = '' } = {}) {
  if (!el) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = to.toFixed(decimals) + suffix; return; }
  const t0 = performance.now();
  const ease = (x) => 1 - Math.pow(1 - x, 4);
  const tick = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    el.textContent = (from + (to - from) * ease(p)).toFixed(decimals) + suffix;
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ───────── Formatting ───────── */
export const pad2 = (n) => String(n).padStart(2, '0');
export function fmtTime(ts, lang = 'en') {
  return new Date(ts).toLocaleTimeString(lang === 'en' ? 'en-IN' : `${lang}-IN`, { hour: '2-digit', minute: '2-digit' });
}
export function fmtDate(ts, lang = 'en', opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Date(ts).toLocaleDateString(lang === 'en' ? 'en-IN' : `${lang}-IN`, opts);
}
export function ago(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} d ago`;
}
export function fmtDist(m) {
  if (m == null || !isFinite(m)) return '—';
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}
export const clock = (sec) => {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${pad2(h)}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
};

/** Deterministic avatar gradient from a name. */
export function avatarBg(name = '') {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)) % 360;
  const h2 = (h + 40) % 360;
  return `linear-gradient(140deg, hsl(${h} 85% 62%), hsl(${h2} 80% 45%))`;
}
export const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] || '').join('').toUpperCase() || '?';

/** Download a Blob as a file. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function shareOrCopy({ title, text, url }) {
  try {
    if (navigator.share) { await navigator.share({ title, text, url }); return 'shared'; }
  } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  try { await navigator.clipboard.writeText([text, url].filter(Boolean).join('\n')); toast('Copied to clipboard', 'ok'); return 'copied'; }
  catch { toast('Could not share on this device', 'warn'); return 'failed'; }
}

/** data: URL → Blob without fetch() (fetching data: URLs is blocked by the app's CSP). */
export function dataUrlToBlob(url) {
  const [head, data] = String(url).split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] || 'application/octet-stream';
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/** Local calendar date as YYYY-MM-DD (toISOString would give the UTC date, a day off in India after midnight). */
export function ymd(d = new Date()) {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
