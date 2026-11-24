// Reusable visual building blocks: page header, feature tiles, big numbers, tick bars, dials,
// ring calendar, sparkline, avatars (round + scalloped "bloom"), status tags.
import { html, raw, icon, esc, avatarBg, initials, ymd } from '../core/ui.js';
import { L, t, lang } from '../core/i18n.js';
import { groupById, routesInGroup } from '../routes.js';

/* ───────── Page header ───────── */
export function pageHead(route, { actions = '', title, desc, eyebrow } = {}) {
  const g = groupById(route.group);
  const showGroup = g && g.id !== 'home' && !route.overview;
  return html`<header class="page-head">
    <div class="eyebrow">
      ${eyebrow ?? (showGroup ? html`<a href="#${g.path}">${L(g.title)}</a><span class="sep">/</span><span>${L(route.title)}</span>` : html`<span>${g?.pillar ? L(g.pillar) : L(g?.title || {})}</span>`)}
    </div>
    <h1 tabindex="-1" data-page-title>${title ?? L(route.title)}</h1>
    ${(desc ?? L(route.desc)) ? html`<p class="lede">${desc ?? L(route.desc)}</p>` : ''}
    ${actions ? html`<div class="actions">${actions}</div>` : ''}
  </header>`;
}

/* ───────── Status tags ───────── */
export function statusTag(status) {
  if (status === 'demo') return html`<span class="tag tag-demo">${t('demoTag')}</span>`;
  if (status === 'android') return html`<span class="tag tag-info">${t('androidOnly')}</span>`;
  if (status === 'plan') return html`<span class="tag tag-plan">${t('planned')}</span>`;
  return html`<span class="tag tag-ok">${t('worksToday')}</span>`;
}

/* ───────── Feature tile (overview pages) ───────── */
export function ftile(route, { badge = '', tone = '' } = {}) {
  return html`<a class="card ftile" href="#${route.path}">
    <div class="top">
      <span class="tile lg ${tone}">${icon(route.icon)}</span>
      <span class="go">${icon('arrow-up-right')}</span>
    </div>
    <div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><h3>${L(route.title)}</h3>${badge}</div>
      <p>${L(route.desc)}</p>
    </div>
  </a>`;
}

export function groupTiles(groupId, { exclude = [], tones = {}, badges = {} } = {}) {
  return routesInGroup(groupId)
    .filter((r) => !r.overview && !exclude.includes(r.path))
    .map((r) => ftile(r, { tone: tones[r.path] || '', badge: badges[r.path] || (r.status !== 'ok' ? statusTag(r.status) : '') }));
}

/* ───────── Big number with dim part ───────── */
export function stat(value, dim = '', { id = '', decimals = 0 } = {}) {
  return html`<span class="big"><span data-count="${value}" data-dec="${decimals}" ${id ? raw(`id="${esc(id)}"`) : ''}>${Number(value).toFixed(decimals)}</span><span class="dim">${dim}</span></span>`;
}

/* ───────── Colour tick bar (the "time tracking" meter) ───────── */
export function tickColor(pos) {
  // 0 → red, .5 → amber, 1 → green
  const h = Math.round(4 + pos * 136);
  const l = pos > 0.4 && pos < 0.7 ? 56 : 58;
  return `hsl(${h} 88% ${l}%)`;
}
export function ticks(value, { count = 48, cls = '', invert = false } = {}) {
  const filled = Math.round((Math.max(0, Math.min(100, value)) / 100) * count);
  let out = '';
  for (let i = 0; i < count; i++) {
    const pos = i / (count - 1);
    const c = tickColor(invert ? 1 - pos : pos);
    out += i < filled ? `<i style="--i:${i};--tc:${c}"></i>` : `<i class="off" style="--i:${i}"></i>`;
  }
  return raw(`<div class="ticks ${esc(cls)}" role="img" aria-label="${Math.round(value)} out of 100">${out}</div>`);
}

/* ───────── Dial (clock face with progress arc) ───────── */
export function dialSvg({ progress = 0, ticks: n = 60, color = 'currentColor', track = 'var(--line-2)', numbers = false, handle = false } = {}) {
  const R = 120;
  const C = 150;
  const len = 2 * Math.PI * R;
  let tickMarks = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const major = i % 5 === 0;
    const r1 = 138;
    const r2 = major ? 128 : 133;
    tickMarks += `<line x1="${C + r1 * Math.cos(a)}" y1="${C + r1 * Math.sin(a)}" x2="${C + r2 * Math.cos(a)}" y2="${C + r2 * Math.sin(a)}" stroke="currentColor" stroke-opacity="${major ? 0.7 : 0.3}" stroke-width="${major ? 2.2 : 1.4}" stroke-linecap="round"/>`;
  }
  let nums = '';
  if (numbers) {
    for (let h = 1; h <= 12; h++) {
      const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
      nums += `<text x="${C + 150 * Math.cos(a)}" y="${C + 150 * Math.sin(a) + 4}" text-anchor="middle" font-size="12" font-weight="600" fill="currentColor" fill-opacity=".7" font-family="var(--font-num)">${h}</text>`;
    }
  }
  const end = Math.PI * 2 * progress - Math.PI / 2;
  const knob = handle ? `<circle cx="${C + R * Math.cos(end)}" cy="${C + R * Math.sin(end)}" r="9" fill="#fff" stroke="${color}" stroke-width="4"/>` : '';
  return `<svg viewBox="-12 -12 324 324" aria-hidden="true">
    ${tickMarks}${nums}
    <circle cx="${C}" cy="${C}" r="${R}" fill="none" stroke="${track}" stroke-width="14"/>
    <circle class="arc" cx="${C}" cy="${C}" r="${R}" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round"
      stroke-dasharray="${len}" stroke-dashoffset="${len * (1 - progress)}" transform="rotate(-90 ${C} ${C})"/>
    ${knob}
  </svg>`;
}
export function setDial(root, progress) {
  const arc = root?.querySelector('.arc');
  if (!arc) return;
  const len = 2 * Math.PI * 120;
  arc.style.strokeDashoffset = String(len * (1 - Math.max(0, Math.min(1, progress))));
}

/* ───────── Ring calendar ───────── */
export function ringCal({ year, month, marks = {}, progress = {}, todayStr = ymd(), clickable = false } = {}) {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const lead = first.getDay();
  const dows = { en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'], te: ['ఆ', 'సో', 'మం', 'బు', 'గు', 'శు', 'శ'], hi: ['र', 'सो', 'मं', 'बु', 'गु', 'शु', 'श'] }[lang()] || ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  let out = dows.map((d) => `<span class="dow">${d}</span>`).join('');
  for (let i = 0; i < lead; i++) out += '<span class="day empty"></span>';
  for (let d = 1; d <= days; d++) {
    const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const m = marks[ds];
    const p = progress[ds];
    const cls = ['day', ds === todayStr ? 'today' : '', m ? `mark-${m}` : '', ds > todayStr && !m ? 'faded' : ''].join(' ');
    const style = p != null ? ` style="--p:${Math.round(p)}"` : '';
    const tag = clickable ? 'button' : 'span';
    out += `<${tag} class="${cls}" data-date="${ds}"${style}${clickable ? ' type="button"' : ''} aria-label="${ds}${m ? ` · ${m}` : ''}">${d}</${tag}>`;
  }
  return raw(`<div class="cal">${out}</div>`);
}

/* ───────── Sparkline ───────── */
export function sparkline(values, { w = 300, h = 80, color = 'var(--accent)', fill = true, max, min } = {}) {
  if (!values.length) return raw('');
  const hi = max ?? Math.max(...values);
  const lo = min ?? Math.min(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * w, h - 6 - ((v - lo) / span) * (h - 12)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const id = 'sg' + Math.random().toString(36).slice(2, 8);
  return raw(`<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:${h}px" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${fill ? `<path d="${d} L${w},${h} L0,${h} Z" fill="url(#${id})"/>` : ''}
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="4" fill="${color}"/>
  </svg>`);
}

/* ───────── Avatars ───────── */
export function flowerPolygon(lobes = 8, depth = 0.11, steps = 96) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = 0.5 * (1 - depth + depth * Math.cos(lobes * a));
    pts.push(`${(50 + r * 100 * Math.cos(a)).toFixed(2)}% ${(50 + r * 100 * Math.sin(a)).toFixed(2)}%`);
  }
  return `polygon(${pts.join(',')})`;
}

export function avatar(name, { size = '', flower = false, online = false, label = '' } = {}) {
  return html`<span class="avatar ${size} ${flower ? 'flower' : ''}" style="--av:${raw(avatarBg(name))}" ${label ? raw(`aria-label="${esc(label)}"`) : raw('aria-hidden="true"')}>${initials(name)}${online && !flower ? html`<i class="on-dot"></i>` : ''}</span>`;
}

export function bloom(name, { dist = '', state = '', sub = '' } = {}) {
  return html`<div class="bloom">
    ${dist ? html`<span class="dist">${dist}</span>` : ''}
    ${avatar(name, { size: 'xl', flower: true })}
    ${state ? html`<span class="state">${state}</span>` : ''}
    <b>${name}</b>
    ${sub ? html`<small>${sub}</small>` : ''}
  </div>`;
}

/** Floating avatar cluster positions (percent left/top, size class). */
const CLUSTER = [[6, 34, 'lg'], [24, 8, 'sm'], [42, 40, 'xl'], [66, 4, 'lg'], [84, 46, 'sm'], [58, 58, 'sm']];
export function cluster(names) {
  return html`<div class="cluster" aria-hidden="true">${names.slice(0, 6).map((n, i) => {
    const [x, y, s] = CLUSTER[i];
    return html`<span class="avatar ${s}" style="left:${x}%;top:${y}%;--i:${i};--av:${raw(avatarBg(n))}">${initials(n)}</span>`;
  })}</div>`;
}

/* ───────── Empty state ───────── */
export function empty(iconName, title, sub = '', action = '') {
  return html`<div class="empty"><span class="tile lg">${icon(iconName)}</span><b>${title}</b>${sub ? html`<span class="small">${sub}</span>` : ''}${action}</div>`;
}

/* ───────── Count-up all [data-count] numbers in a root ───────── */
export async function animateNumbers(root) {
  const { countUp } = await import('../core/ui.js');
  root.querySelectorAll('[data-count]').forEach((el) => {
    const to = Number(el.dataset.count);
    if (!isFinite(to)) return;
    countUp(el, to, { decimals: Number(el.dataset.dec || 0) });
  });
}
