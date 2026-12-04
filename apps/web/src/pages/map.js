// Safe Map: heatmap + help points + "Am I safe here?", report an incident, trips & cab watch, safer route,
// 24×7 safe spaces, cyclone & flood mode, lost-child QR and the finder page.
import QRCode from 'qrcode';
import { html, icon, raw, mount, on, toast, haptic, openSheet, clock, ago, seg, fmtDist, fmtTime, downloadBlob, shareOrCopy, esc, dataUrlToBlob } from '../core/ui.js';
import { t, L, lang, speechLang } from '../core/i18n.js';
import * as store from '../core/store.js';
import { settings, setSetting, isDemo, waHref } from '../core/settings.js';
import * as alerts from '../core/alerts.js';
import { askCheckin, startCheckins, stopCheckins, checkinState, onCheckin } from '../core/emergency-ui.js';
import { pageHead, ticks, empty, avatar } from '../components/widgets.js';
import { HELP_POINTS, HP_TYPES, PLACES } from '../data/help-points.js';
import { CATEGORIES } from '../data/demo-reports.js';
import { reportWeight, nightFactor } from '../ai/safety-score.js';
import { allReports, helpPoints, scoreHere } from '../core/reports.js';
import { cleanPlate, isValidPlate } from '../ai/text.js';
import * as loc from '../core/location.js';
import { config } from '../config.js';
import { listen, canListen } from '../core/voice.js';
import { token as randToken } from '../core/crypto.js';
import { post, n8nEnabled } from '../core/n8n.js';
import { dial } from './shield-b.js';
import { assessRoute, formatDuration, trafficLabel, mapsFailureText } from '@mother/core';
import { createMap, webRoute, webSearch, webCaps, googleWebConfigured } from '../core/maps.js';

/* ───────── Leaflet helpers ───────── */
let Lf = null;
async function leaflet() {
  if (Lf) return Lf;
  const mod = await import('leaflet');
  Lf = mod.default || mod;
  window.L = Lf;
  await import('leaflet.heat');
  return Lf;
}
async function makeMap(node, { center = [config.city.lat, config.city.lng], zoom = config.city.zoom } = {}) {
  const L = await leaflet();
  const map = L.map(node, { zoomControl: true, attributionControl: true, preferCanvas: true, zoomSnap: 0.5 }).setView(center, zoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map);
  setTimeout(() => map.invalidateSize(), 120);
  return { L, map };
}
const pinIcon = (L, type) => {
  const tt = HP_TYPES[type] || HP_TYPES.safe;
  return L.divIcon({ className: '', html: `<div class="hp-pin" style="background:${tt.color}">${String(icon(tt.icon))}</div>`, iconSize: [34, 34], iconAnchor: [17, 17] });
};
const meIcon = (L) => L.divIcon({ className: '', html: '<div class="me-pin"></div>', iconSize: [22, 22], iconAnchor: [11, 11] });
const catColor = (r) => (r.category === 'safe' ? '#12a06a' : r.severity >= 4 ? '#e5254f' : '#e98a0c');

const lineLength = (pts) => pts.slice(1).reduce((s, p, i) => s + loc.haversine(pts[i], p), 0);
function pointAt(pts, frac) {
  const total = lineLength(pts);
  let goal = total * frac;
  for (let i = 1; i < pts.length; i++) {
    const seg = loc.haversine(pts[i - 1], pts[i]);
    if (goal <= seg) { const k = seg ? goal / seg : 0; return { lat: pts[i - 1].lat + (pts[i].lat - pts[i - 1].lat) * k, lng: pts[i - 1].lng + (pts[i].lng - pts[i - 1].lng) * k }; }
    goal -= seg;
  }
  return pts.at(-1);
}

/* ═════════════════════════ Map + score ═════════════════════════ */
export const map = {
  async render(el, { route }) {
    let filter = 'all';
    const layersOn = new Set(['osc', 'police', 'shelter', 'phc']);
    const s0 = settings();
    let timeSim = store.get('timeSim');

    const scoreHtml = () => {
      const sc = scoreHere();
      const band = sc.band === 'green' ? t('safe') : sc.band === 'amber' ? t('careful') : t('unsafe');
      const ck = checkinState();
      return html`
        <div class="row between"><div><div class="hero-title">${t('amISafe')}</div><div class="hero-sub">${loc.current().demo ? 'Simulated location · tap the map to move' : 'Your live location'}</div></div><span class="badge ${sc.band === 'green' ? 'ok' : sc.band === 'amber' ? 'warn' : ''}">${band}</span></div>
        <div class="score-row"><span class="big"><span>${sc.score}</span><span class="dim">/100</span></span></div>
        ${ticks(sc.score, { count: 44 })}
        <div class="list">${sc.reasons.slice(0, 4).map((r) => html`<div class="lrow"><span class="tile">${icon(r.icon)}</span><span class="grow"><b style="font-weight:600">${r.text}</b></span><span class="val">${r.delta ? r.delta : '✓'}</span></div>`)}</div>
        ${sc.nearest ? html`<a class="btn btn-white btn-block" href="#/shield/offline">${icon('navigation')} ${L(sc.nearest.name)} · ${fmtDist(sc.nearestDist)}</a>` : ''}
        ${sc.band === 'red' || ck.active ? html`<div class="glass" style="padding:14px"><b>${ck.active ? `Check-ins every ${Math.round(ck.every / 1000)} s` : 'Red zone'}</b><p class="small" style="opacity:.75">${ck.active ? 'Two missed check-ins alert your contacts.' : 'Start periodic “Are you okay?” check-ins?'}</p>
          <div class="row mt-2"><button class="btn btn-sm ${ck.active ? 'btn-glass' : 'btn-white'}" data-ck>${ck.active ? t('stop') : t('start')}</button><button class="btn btn-sm btn-glass" data-cknow>Ask me now</button></div></div>` : ''}`;
    };

    mount(el, html`<div class="page">
      ${pageHead(route, { actions: html`<a class="btn" href="#/map/report">${icon('flag')} Report</a><a class="btn btn-ghost" href="#/map/route">${icon('route')} Safer route</a>` })}
      <div class="pills rise" data-filters>${[['all', 'All'], ['safe', 'Safe'], ['unsafe', 'Unsafe'], ['danger', 'Danger'], ['24h', 'Last 24 h']].map(([k, l]) => html`<button class="pill ${k === filter ? 'on' : ''}" data-filter="${k}">${l}</button>`)}
        ${isDemo() ? html`<span class="tag tag-demo" style="align-self:center">Demo data</span>` : ''}</div>
      <div class="grid g-main">
        <div class="stack">
          <div class="card tight map-wrap" style="padding:8px"><div class="map-box" data-map role="application" aria-label="Safety map of Visakhapatnam"></div></div>
          <div class="pills wrap rise" data-layers data-focus="help">${Object.entries(HP_TYPES).map(([k, v]) => html`<button class="pill sm ${layersOn.has(k) ? 'on' : ''}" data-layer="${k}"><span style="width:10px;height:10px;border-radius:3px;background:${v.color};display:inline-block"></span>${L(v.label)}</button>`)}</div>
          <div class="legend rise"><span><i style="background:#12a06a"></i>Felt safe</span><span><i style="background:#e98a0c"></i>Unsafe</span><span><i style="background:#e5254f"></i>Danger (4–5)</span><span class="muted">Reports fade over 30 days · help-point pins are unverified demo data</span></div>
        </div>
        <div class="stack map-side">
          <section class="card grad g-dusk roomy stack" data-score>${scoreHtml()}</section>
          ${isDemo() ? html`<section class="card"><div class="card-head"><h2 class="card-title">${icon('clock')} Time of day</h2><span class="tag tag-demo">${t('demoTag')}</span></div>
            ${seg('time', [['now', 'Now'], ['14', '2 pm'], ['22', '10 pm'], ['1', '1 am']], timeSim == null ? 'now' : String(timeSim), { block: true })}
            <p class="hint mt-2">See how the score changes after dark at the same place.</p></section>` : ''}
        </div>
      </div>
    </div>`);

    const node = el.querySelector('[data-map]');
    const here = loc.current();
    const { L: Lx, map: m } = await makeMap(node, { center: [here.lat, here.lng], zoom: 13 });
    let heat = null; let dots = null; let hp = null; let me = null;

    const filtered = () => allReports().filter((r) => {
      if (filter === 'safe') return r.category === 'safe';
      if (filter === 'unsafe') return r.category !== 'safe' && r.severity < 4;
      if (filter === 'danger') return r.severity >= 4 && r.category !== 'safe';
      if (filter === '24h') return Date.now() - r.createdAt < 86400_000;
      return true;
    });
    const drawLayers = () => {
      heat?.remove(); dots?.remove(); hp?.remove();
      const rs = filtered();
      const pts = rs.filter((r) => r.category !== 'safe').map((r) => [r.lat, r.lng, Math.min(1, reportWeight(r) / 3 + 0.35)]);
      heat = Lx.heatLayer(pts, { radius: 34, blur: 26, maxZoom: 15, minOpacity: 0.3, max: 0.9, gradient: { 0.2: '#ffd36b', 0.5: '#ff8a3d', 0.8: '#e5254f', 1: '#9c0f33' } }).addTo(m);
      dots = Lx.layerGroup(rs.map((r) => Lx.circleMarker([r.lat, r.lng], { radius: 5, color: '#fff', weight: 1.5, fillColor: catColor(r), fillOpacity: 0.95 })
        .bindPopup(`<b>${esc(L(CATEGORIES[r.category] || { en: r.category }))}</b><br>Severity ${r.severity}/5 · ${esc(ago(r.createdAt))}${r.demo ? '<br><span style="color:#e98a0c">Demo data</span>' : ''}${r.trust === 'unverified' ? '<br><span style="color:#94949c">Not counted: reporter was not nearby</span>' : ''}`))).addTo(m);
      hp = Lx.layerGroup(helpPoints().filter((p) => layersOn.has(p.type)).map((p) => Lx.marker([p.lat, p.lng], { icon: pinIcon(Lx, p.type) })
        .bindPopup(`<b>${esc(L(p.name))}</b><br>${esc(L(HP_TYPES[p.type].label))} · ${esc(p.hours)}<br><span style="color:#94949c">${esc(p.source)}</span>`))).addTo(m);
    };
    const drawMe = () => { const f = loc.current(); me?.remove(); me = Lx.marker([f.lat, f.lng], { icon: meIcon(Lx), zIndexOffset: 1000 }).addTo(m).bindTooltip('You'); };
    drawLayers();
    drawMe();

    const refreshScore = () => { const box = el.querySelector('[data-score]'); if (box) box.innerHTML = String(scoreHtml()); };
    m.on('click', (e) => {
      if (!settings().useDemoLocation) return;
      loc.setSimulated({ lat: e.latlng.lat, lng: e.latlng.lng });
      drawMe();
      refreshScore();
      haptic(8);
    });
    const offW = loc.watch(() => { drawMe(); refreshScore(); });
    const offC = onCheckin(() => refreshScore());

    const offs = [
      on(el, 'click', '[data-filter]', (e, b) => { filter = b.dataset.filter; el.querySelectorAll('[data-filter]').forEach((x) => x.classList.toggle('on', x === b)); drawLayers(); }),
      on(el, 'click', '[data-layer]', (e, b) => { const k = b.dataset.layer; layersOn.has(k) ? layersOn.delete(k) : layersOn.add(k); b.classList.toggle('on'); drawLayers(); }),
      on(el, 'click', '[data-ck]', () => { checkinState().active ? stopCheckins() : startCheckins({ every: 180_000, reason: 'Red zone' }); refreshScore(); }),
      on(el, 'click', '[data-cknow]', () => askCheckin()),
    ];
    el.addEventListener('segchange', (e) => {
      if (e.detail.name !== 'time') return;
      timeSim = e.detail.value === 'now' ? null : Number(e.detail.value);
      store.set('timeSim', timeSim);
      refreshScore();
    });
    return () => { offW(); offC(); offs.forEach((f) => f()); m.remove(); };
  },
};

/* ═════════════════════════ Report an incident ═════════════════════════ */
export const report = {
  async render(el, { route }) {
    let cat = 'harassment';
    let sev = 3;
    let point = loc.current();
    let rec = null;
    const mine = () => store.list('reports');
    const draw = () => mount(el, html`<div class="page">
      ${pageHead(route)}
      <div class="grid g-main">
        <section class="card roomy stack">
          <div class="field"><span class="label">What happened?</span><div class="pills wrap">${Object.entries(CATEGORIES).map(([k, v]) => html`<button class="pill ${k === cat ? 'on' : ''}" data-cat="${k}">${L(v)}</button>`)}</div></div>
          <div class="field"><span class="label">How serious? (1 = mild, 5 = dangerous)</span>${seg('sev', [1, 2, 3, 4, 5].map((n) => [String(n), String(n)]), String(sev), { block: true })}</div>
          <div class="field"><span class="label">Where? Tap the map to move the pin</span><div class="map-box sm" data-map></div></div>
          <label class="field"><span>Describe it (optional)</span><textarea class="textarea" data-text rows="4" maxlength="500" placeholder="Poorly lit stretch near the bus stop, men passing comments…"></textarea></label>
          <div class="row wrap">${canListen ? html`<button class="btn btn-ghost" data-dictate>${icon(rec ? 'mic-off' : 'mic')} ${rec ? 'Stop' : 'Speak instead'}</button>` : ''}<span class="grow"></span><button class="btn btn-lg" data-submit>${icon('send')} Submit anonymously</button></div>
          <p class="hint">${icon('shield-check')} No name or phone is attached. A report only counts on the map if you were within 300 m of the spot in the last 30 minutes; an area turns red only with reports from 2 or more people; 5 reports per day.</p>
        </section>
        <section class="card">
          <div class="card-head"><h2 class="card-title">${icon('flag')} Your reports</h2><span class="badge ink">${mine().length}</span></div>
          ${mine().length ? html`<div class="list">${mine().slice(0, 10).map((r) => html`<div class="lrow"><span class="tile" style="color:${catColor(r)}">${icon('flag')}</span><span class="grow"><b>${L(CATEGORIES[r.category])} · ${r.severity}/5</b><span>${ago(r.createdAt)} · ${r.trust === 'verified' ? 'counted' : 'not counted (not nearby)'}</span></span><button class="ib sm" data-del="${r.id}" aria-label="Delete report">${icon('trash-2')}</button></div>`)}</div>` : empty('flag', 'No reports yet', 'Your reports help other women stay safe.')}
        </section>
      </div>
    </div>`);
    draw();
    let mapObj = null;
    const initMap = async () => {
      const node = el.querySelector('[data-map]');
      const { L: Lx, map: m } = await makeMap(node, { center: [point.lat, point.lng], zoom: 15 });
      const mk = Lx.marker([point.lat, point.lng], { draggable: true, icon: pinIcon(Lx, 'police') }).addTo(m);
      mk.setIcon(Lx.divIcon({ className: '', html: `<div class="hp-pin" style="background:#e5254f">${String(icon('flag'))}</div>`, iconSize: [34, 34], iconAnchor: [17, 17] }));
      m.on('click', (e) => { point = { lat: e.latlng.lat, lng: e.latlng.lng }; mk.setLatLng(e.latlng); });
      mk.on('dragend', () => { const p = mk.getLatLng(); point = { lat: p.lat, lng: p.lng }; });
      mapObj = m;
    };
    await initMap();
    const redraw = async () => { const text = el.querySelector('[data-text]')?.value || ''; mapObj?.remove(); draw(); el.querySelector('[data-text]').value = text; await initMap(); };
    const offs = [
      on(el, 'click', '[data-cat]', (e, b) => { cat = b.dataset.cat; el.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('on', x === b)); }),
      on(el, 'click', '[data-del]', (e, b) => { store.remove('reports', b.dataset.del); redraw(); }),
      on(el, 'click', '[data-dictate]', () => {
        if (rec) { rec.stop(); rec = null; redraw(); return; }
        const ta = el.querySelector('[data-text]');
        rec = listen({ lang: speechLang(), continuous: false, onResult: ({ text, final }) => { if (final) ta.value = (ta.value + ' ' + text).trim(); }, onEnd: () => { rec = null; }, onError: () => { rec = null; toast('Could not use the microphone', 'warn'); } });
        el.querySelector('[data-dictate]').innerHTML = String(html`${icon('mic-off')} Listening…`);
      }),
      on(el, 'click', '[data-submit]', async () => {
        const today = mine().filter((r) => Date.now() - r.createdAt < 86400_000).length;
        if (today >= 5) { toast('Daily limit reached (5 reports). Thank you for helping.', 'warn'); return; }
        const me = loc.current();
        const near = loc.haversine(me, point) <= 300 && Date.now() - (me.t || Date.now()) < 30 * 60_000;
        const r = store.add('reports', { lat: point.lat, lng: point.lng, category: cat, severity: cat === 'safe' ? 1 : sev, text: el.querySelector('[data-text]').value.trim().slice(0, 500), reporter: 'me', trust: near ? 'verified' : 'unverified' });
        if (n8nEnabled()) post('report', { lat: r.lat, lng: r.lng, category: r.category, severity: r.severity, trust: r.trust });
        toast(near ? 'Report added to the map — thank you' : 'Saved, but not counted: you were not near this spot', near ? 'ok' : 'warn');
        redraw();
      }),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name === 'sev') sev = Number(e.detail.value); });
    return () => { rec?.stop(); mapObj?.remove(); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ Trips & cab watch ═════════════════════════ */
const tripState = { sim: null, watchOff: null, offCount: 0, stoppedSince: 0, lastFix: null };

function activeTrip() { return store.list('trips').find((x) => x.status === 'active'); }

function endTrip(status = 'arrived') {
  const tr = activeTrip();
  if (!tr) return;
  clearInterval(tripState.sim);
  tripState.sim = null;
  tripState.watchOff?.();
  tripState.watchOff = null;
  store.patch('trips', tr.id, { status, endedAt: Date.now() });
  loc.setSimulated(null);
  if (status === 'arrived') toast(isDemo() ? '“Reached safely” sent to your contacts (demo)' : '“Reached safely” sent to your contacts', 'ok', { iconName: 'shield-check' });
}

function onFix(fix) {
  const tr = activeTrip();
  if (!tr) return;
  const off = loc.distanceToPolyline(fix, tr.route);
  tripState.offCount = off > 300 ? tripState.offCount + 1 : 0;
  const moved = tripState.lastFix ? loc.haversine(tripState.lastFix, fix) : 999;
  tripState.lastFix = fix;
  if (moved < 15) { tripState.stoppedSince ||= Date.now(); } else tripState.stoppedSince = 0;
  const stopLimit = isDemo() && settings().fastDemo ? 10_000 : 120_000;
  store.patch('trips', tr.id, (x) => ({ last: fix, offRoute: tripState.offCount >= 2, trail: [...(x.trail || []), fix].slice(-300) }));
  if (tripState.offCount === 2) { toast('Vehicle left the planned route', 'bad', { iconName: 'route' }); alerts.logEvent('off_route', { off }); askCheckin(); }
  if (tripState.stoppedSince && Date.now() - tripState.stoppedSince > stopLimit) { tripState.stoppedSince = Date.now() + 9e9; toast('Unexpected stop', 'warn', { iconName: 'clock' }); askCheckin(); }
  if (loc.haversine(fix, tr.to) < 150) endTrip('arrived');
}

function startWatching(tr, { simulate }) {
  tripState.offCount = 0; tripState.stoppedSince = 0; tripState.lastFix = null;
  if (simulate) {
    let f = 0;
    const steps = isDemo() && settings().fastDemo ? 70 : 300;
    tripState.mode = 'route';
    tripState.sim = setInterval(() => {
      const cur = activeTrip();
      if (!cur) { clearInterval(tripState.sim); return; }
      if (tripState.mode === 'route') f = Math.min(1, f + 1 / steps);
      let p = pointAt(cur.route, f);
      if (tripState.mode === 'deviate') { tripState.dev = (tripState.dev || 0) + 0.0012; p = { lat: p.lat + tripState.dev, lng: p.lng - tripState.dev }; }
      if (tripState.mode === 'stop') p = cur.last || p;
      loc.setSimulated(p);
      onFix({ ...p, t: Date.now() });
    }, 1000);
  } else {
    tripState.watchOff = loc.watch((fix) => onFix(fix));
  }
}


export const trip = {
  async render(el, { route }) {
    let plate = '';
    let fromId = 'rly';
    let toId = 'home';
    let vtype = 'Auto';
    let photo = null;
    let mapObj = null;
    let layers = null;
    const draw = async () => {
      mapObj?.remove(); mapObj = null;
      const tr = activeTrip();
      const hist = store.list('trips').filter((x) => x.status !== 'active').slice(0, 5);
      const valid = isValidPlate(plate);
      mount(el, html`<div class="page">
        ${pageHead(route)}
        ${tr ? html`
          <div class="grid g-main">
            <div class="card tight" style="padding:8px"><div class="map-box" data-map></div></div>
            <section class="card grad ${tr.offRoute ? 'g-ember' : 'g-sky'} roomy stack">
              <div class="row between"><div><div class="hero-title">${tr.plate || 'Trip'} · ${tr.vtype || ''}</div><div class="hero-sub">${tr.from.name} → ${tr.to.name}</div></div><span class="badge ${tr.offRoute ? '' : 'light'}">${tr.offRoute ? 'Off route' : 'Watching'}</span></div>
              <div class="row" style="gap:28px"><div><div class="caps">ETA</div><div class="mid-num">${fmtTime(tr.eta)}</div></div><div><div class="caps">Started</div><div class="mid-num">${fmtTime(tr.startedAt)}</div></div></div>
              ${loc.isSuspicious() ? html`<span class="chip">${icon('triangle-alert')} Location looks unreliable (possible fake GPS)</span>` : ''}
              <div class="grid g-2"><button class="btn btn-white btn-block" data-arrive>${icon('house')} ${t('reachedSafely')}</button><button class="btn btn-glass btn-block" data-sharetrip>${icon('share-2')} Share trip</button></div>
              ${tripState.sim ? html`<div class="glass" style="padding:14px"><div class="caps" style="margin-bottom:8px">Simulate (demo)</div><div class="row wrap"><button class="btn btn-sm btn-glass" data-dev>${icon('route')} Route deviation</button><button class="btn btn-sm btn-glass" data-stop>${icon('clock')} Long stop</button><button class="btn btn-sm btn-glass" data-resume>${icon('play')} Back on route</button></div></div>` : ''}
              <button class="btn btn-glass btn-sm" data-endtrip>${icon('x')} End trip without alert</button>
            </section>
          </div>` : html`
          <div class="grid g-main">
            <section class="card roomy stack">
              <div class="card-title">${icon('car')} Before you get in</div>
              <div class="row wrap">
                <label class="btn btn-ghost" style="cursor:pointer">${icon('camera')} Photo of number plate<input type="file" accept="image/*" capture="environment" data-photo hidden></label>
                ${photo ? html`<img src="${photo}" alt="Plate photo" style="height:56px;border-radius:12px">` : ''}
              </div>
              <label class="field" data-focus="cab"><span>Number plate</span><input class="input big-input" data-plate value="${plate}" placeholder="AP 31 AB 1234" maxlength="16" autocapitalize="characters" autocomplete="off"></label>
              <p class="hint" data-platehint>${plate ? (valid ? html`<span class="ok">${icon('circle-check')} Valid Indian plate format</span>` : html`<span class="bad">Check the format: AP 31 AB 1234 or 22 BH 1234 AA</span>`) : 'Reading plates from the photo (on-device OCR) is planned; type it for now — we check the format.'}</p>
              <div class="field"><span class="label">Vehicle</span>${seg('vtype', ['Auto', 'Cab', 'Bus', 'Bike taxi'], vtype)}</div>
              <div class="form-row">
                <label class="field"><span>From</span><select class="select" data-from>${PLACES.map((p) => html`<option value="${p.id}" ${p.id === fromId ? 'selected' : ''}>${p.name}</option>`)}</select></label>
                <label class="field"><span>To</span><select class="select" data-to>${PLACES.map((p) => html`<option value="${p.id}" ${p.id === toId ? 'selected' : ''}>${p.name}</option>`)}</select></label>
              </div>
              <div class="actionbar"><div class="meta"><b>${PLACES.find((p) => p.id === fromId)?.name} → ${PLACES.find((p) => p.id === toId)?.name}</b><span>Route watch · deviation &gt; 300 m · stops &gt; 2 min</span></div><button class="btn btn-white" data-start>${icon('play')} Start trip</button></div>
            </section>
            <section class="card">
              <div class="card-head"><h2 class="card-title">${icon('scroll-text')} Recent trips</h2></div>
              ${hist.length ? html`<div class="list">${hist.map((x) => html`<div class="lrow"><span class="tile ${x.status === 'arrived' ? 'ok' : ''}">${icon(x.status === 'arrived' ? 'circle-check' : 'car')}</span><span class="grow"><b>${x.plate || x.kind || 'Trip'} · ${x.status}</b><span>${x.from?.name || ''} → ${x.to?.name || ''} · ${ago(x.createdAt)}</span></span></div>`)}</div>` : empty('car', 'No trips yet', 'Log a vehicle before you start.')}
            </section>
          </div>`}
      </div>`);
      if (tr) {
        const { L: Lx, map: m } = await makeMap(el.querySelector('[data-map]'), { center: [tr.from.lat, tr.from.lng], zoom: 13 });
        mapObj = m;
        Lx.polyline(tr.route.map((p) => [p.lat, p.lng]), { color: '#2f7bff', weight: 6, opacity: 0.85 }).addTo(m);
        Lx.marker([tr.to.lat, tr.to.lng], { icon: pinIcon(Lx, 'safe') }).addTo(m);
        layers = { L: Lx, car: Lx.marker([tr.from.lat, tr.from.lng], { icon: Lx.divIcon({ className: '', html: `<div class="hp-pin" style="background:#111114">${String(icon('car'))}</div>`, iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(m) };
        m.fitBounds(tr.route.map((p) => [p.lat, p.lng]), { padding: [30, 30] });
      }
    };
    await draw();
    const offT = store.subscribe('trips', () => {
      const tr = activeTrip();
      if (tr?.last && layers?.car) layers.car.setLatLng([tr.last.lat, tr.last.lng]);
      const badge = el.querySelector('.badge');
      if (tr && badge && (tr.offRoute ? 'Off route' : 'Watching') !== badge.textContent) draw();
      if (!tr && el.querySelector('[data-arrive]')) draw();
    });
    const offs = [
      on(el, 'input', '[data-plate]', (e, i) => {
        plate = cleanPlate(i.value);
        const h = el.querySelector('[data-platehint]');
        h.innerHTML = String(isValidPlate(plate) ? html`<span class="ok">${icon('circle-check')} ${plate} — valid format</span>` : html`<span class="bad">Check the format: AP 31 AB 1234 or 22 BH 1234 AA</span>`);
      }),
      on(el, 'change', '[data-photo]', (e, i) => { const f = i.files?.[0]; if (f) { photo = URL.createObjectURL(f); draw(); } }),
      on(el, 'change', '[data-from]', (e, s) => { fromId = s.value; }),
      on(el, 'change', '[data-to]', (e, s) => { toId = s.value; }),
      on(el, 'click', '[data-start]', async () => {
        const from = PLACES.find((p) => p.id === fromId); const to = PLACES.find((p) => p.id === toId);
        if (from.id === to.id) { toast('Pick a different destination', 'warn'); return; }
        if (plate && !isValidPlate(plate)) { toast('That plate format looks wrong — check it or leave it empty', 'warn'); return; }
        // the road route from the maps service; if none is available the trip is watched along a straight line, said so
        const real = await webRoute({ from: { lat: from.lat, lng: from.lng }, to: { lat: to.lat, lng: to.lng }, mode: 'drive', alternatives: false }, 'maplibre');
        const rt = real.ok ? real.routes[0].geometry : [{ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng }];
        if (!real.ok) toast('No road route right now — watching a straight line to the destination', 'warn');
        const dist = lineLength(rt);
        const tr = store.add('trips', { status: 'active', plate, vtype, from, to, route: rt, startedAt: Date.now(), eta: Date.now() + (dist / 1000 / 25) * 3600_000, trail: [] });
        if (n8nEnabled()) post('trip_start', { plate, from: from.name, to: to.name, eta: new Date(tr.eta).toISOString() });
        startWatching(tr, { simulate: settings().useDemoLocation });
        toast(`Trip started${plate ? ` · ${plate}` : ''} — your contacts can follow it`, 'ok', { iconName: 'car' });
        await draw();
      }),
      on(el, 'click', '[data-arrive]', () => { endTrip('arrived'); draw(); }),
      on(el, 'click', '[data-endtrip]', () => { endTrip('ended'); draw(); }),
      on(el, 'click', '[data-dev]', () => { tripState.mode = 'deviate'; tripState.dev = 0; toast('Simulating: vehicle turns off the route', 'info'); }),
      on(el, 'click', '[data-stop]', () => { tripState.mode = 'stop'; toast('Simulating: vehicle stopped', 'info'); }),
      on(el, 'click', '[data-resume]', () => { tripState.mode = 'route'; tripState.dev = 0; tripState.offCount = 0; store.patch('trips', activeTrip().id, { offRoute: false }); }),
      on(el, 'click', '[data-sharetrip]', () => {
        const tr = activeTrip();
        const text = `I'm in ${tr.vtype} ${tr.plate || ''} from ${tr.from.name} to ${tr.to.name}, ETA ${fmtTime(tr.eta)}. Live: ${loc.mapsLink(tr.last || tr.from)}`;
        const c = alerts.contactsInOrder()[0];
        const href = c && waHref(c.phone, text);
        if (href) window.open(href, '_blank', 'noopener'); else shareOrCopy({ title: 'My trip', text });
      }),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name === 'vtype') vtype = e.detail.value; });
    return () => { offT(); mapObj?.remove(); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ Safer route (real road routes) ═════════════════════════ */
// Routes come from the maps service (Google Routes on a Google map; TomTom / Mappls / OpenStreetMap otherwise).
// Alternatives are the provider's own; nothing is drawn that the provider did not return. Each route gets the shared
// safety check (assessRoute: lowest score on the way, 24×7 help near it, "limited data" when the app knows little).
const MODES = [['drive', 'car', 'Drive / cab'], ['walk', 'footprints', 'Walk'], ['cycle', 'person-standing', 'Cycle'], ['two_wheeler', 'car-taxi-front', 'Two-wheeler'], ['transit', 'bus', 'Transit']];
export const route = {
  async render(el, { route: rt }) {
    let fromId = 'me'; let toId = 'au'; let mode = 'drive'; let sel = 0; let traffic = false;
    let mapObj = null; let result = null; let busy = false; let searchHits = []; let custom = null; let surfaceModes = null;
    const Lx = await leaflet();
    const placeOf = (id) => (id === 'me' ? { ...loc.current(), name: 'My location' } : id === 'custom' ? custom : PLACES.find((p) => p.id === id));
    const surface = () => (mapObj?.kind === 'google' ? 'google' : 'maplibre');
    const caps = await webCaps();
    const modesHere = () => MODES.filter(([m]) => !caps.ok || caps.providers.some((p) => p.modes.includes(m) && (!p.surfaces || p.surfaces.includes(surface()))));
    const fetchRoutes = async () => {
      const a = placeOf(fromId); const b = placeOf(toId);
      if (!a || !b || loc.haversine(a, b) < 50) { result = { ok: false, reason: 'bad_request' }; return; }
      busy = true; draw();
      result = await webRoute({ from: { lat: a.lat, lng: a.lng }, to: { lat: b.lat, lng: b.lng }, mode, alternatives: true }, surface());
      busy = false; sel = 0;
    };
    const card = (r, i, c) => {
      const s = c.safety[i];
      return html`<button class="card ${i === sel ? 'grad g-dusk' : ''}" data-sel="${i}" style="text-align:left">
        <div class="row between"><b class="h3">${formatDuration(r.durationS)}</b><div class="row" style="gap:6px">${i === c.fastest ? html`<span class="badge ink">Fastest</span>` : ''}${c.mostHelp !== null && i === c.mostHelp ? html`<span class="badge ok">Most 24×7 help on the way</span>` : ''}</div></div>
        <p class="small ${i === sel ? '' : 'muted'} mt-2">${fmtTime(Date.now() + r.durationS * 1000)} ETA · ${(r.distanceM / 1000).toFixed(1)} km${r.trafficDelayS ? ` · +${formatDuration(r.trafficDelayS)} traffic` : ''}${r.tollText ? ` · ${r.tollText}` : ''}</p>
        <p class="small ${i === sel ? '' : 'muted'}">${r.summary ? `${r.summary} · ` : ''}${trafficLabel(result.provider, result.traffic, lang())}</p>
        ${s ? html`<div class="mt-3">${ticks(s.lowest, { count: 30, cls: 'sm' })}</div><p class="small ${i === sel ? '' : 'muted'} mt-2">Safety check ${s.lowest}/100 lowest on the way · ${s.helpNear} 24×7 help near${s.limitedData ? ' · limited data' : ''}</p>` : ''}
        ${(r.advisories || []).map((a) => html`<p class="hint">${a}</p>`)}
      </button>`;
    };
    const draw = () => {
      const a = placeOf(fromId); const b = placeOf(toId);
      const ok = result?.ok;
      const routes = ok ? result.routes : [];
      const safety = routes.map((r) => (r.geometry.length > 1 ? assessRoute(r.geometry, { reports: allReports(), helpPoints: helpPoints() }) : null));
      const fastest = routes.length ? routes.reduce((m, r, i) => (r.durationS < routes[m].durationS ? i : m), 0) : 0;
      const helps = safety.map((x) => x?.helpNear ?? 0);
      const mostHelp = routes.length > 1 && Math.max(...helps) > Math.min(...helps) ? helps.indexOf(Math.max(...helps)) : null;
      const box = el.querySelector('[data-panel]');
      if (!box) return;
      box.innerHTML = String(html`
        <div class="seg-row" style="display:flex;gap:6px;flex-wrap:wrap">${modesHere().map(([m, ic, label]) => html`<button class="chip ${m === mode ? 'on' : ''}" data-mode="${m}">${icon(ic)} ${label}</button>`)}</div>
        ${busy ? html`<p class="muted">Finding road routes…</p>` : ''}
        ${!busy && result && !ok ? html`<div class="card tight"><p>${mapsFailureText(result.reason, lang())}</p></div>` : ''}
        ${!busy && ok ? routes.map((r, i) => card(r, i, { safety, fastest, mostHelp })) : ''}
        ${!busy && ok ? html`<p class="hint">Routes: ${result.attribution || result.provider} · fetched ${fmtTime(result.fetchedAt)}. Safety checks come from time of day, moderated reports and nearby help; they are never a guarantee that a route is safe.</p>
          <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" data-share>${icon('share-2')} Share this trip</button>
          <a class="btn ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lng}&destination=${b.lat},${b.lng}&travelmode=${mode === 'drive' || mode === 'two_wheeler' ? 'driving' : mode === 'walk' ? 'walking' : mode === 'cycle' ? 'bicycling' : 'transit'}">${icon('navigation')} Spoken directions in Google Maps</a></div>` : ''}`);
      if (!mapObj) return;
      mapObj.clear();
      mapObj.traffic(traffic);
      helpPoints().filter((h) => h.staffed24x7 && h.type !== 'relief').forEach((h) => mapObj.marker(h, { title: L(h.name), color: HP_TYPES[h.type]?.color || '#6e56cf' }));
      allReports().slice(0, 60).forEach((r) => mapObj.circle(r, 120 + (r.severity || 1) * 30, { color: catColor(r) }));
      routes.map((r, i) => ({ r, i })).sort((x, y) => (x.i === sel) - (y.i === sel)).forEach(({ r, i }) => mapObj.line(r.geometry, { color: i === sel ? '#1a73e8' : '#8fb8f2', weight: i === sel ? 7 : 5, onClick: () => { sel = i; draw(); } }));
      mapObj.marker(a, { title: a.name, color: '#1a73e8', label: 'A' });
      mapObj.marker(b, { title: b.name, color: '#e5254f', label: 'B' });
    };
    mount(el, html`<div class="page">
      ${pageHead(rt)}
      <div class="form-row rise">
        <label class="field"><span>From</span><select class="select" data-from><option value="me">My location${settings().useDemoLocation ? ' (demo)' : ''}</option>${PLACES.map((p) => html`<option value="${p.id}">${p.name}</option>`)}</select></label>
        <label class="field"><span>To</span><select class="select" data-to>${PLACES.map((p) => html`<option value="${p.id}" ${p.id === toId ? 'selected' : ''}>${p.name}</option>`)}<option value="custom" hidden>Search result</option></select></label>
        <label class="field"><span>Or search a place</span><input class="input" data-q placeholder="Search a place" /></label>
      </div>
      <div data-hits></div>
      <div class="grid g-main">
        <div class="card tight" style="padding:8px;position:relative"><div class="map-box" data-map></div>
          <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button class="chip" data-traffic>${icon('layers')} Traffic</button><span class="small muted" data-mapnote></span></div></div>
        <div class="stack" data-panel></div>
      </div>
    </div>`);
    mapObj = await createMap(el.querySelector('[data-map]'), { center: { lat: config.city.lat, lng: config.city.lng }, zoom: config.city.zoom, leaflet: Lx });
    el.querySelector('[data-mapnote]').textContent = mapObj.kind === 'google' ? 'Map, routes and traffic: Google Maps' : googleWebConfigured ? 'Google Maps could not load (key refused or offline): OpenStreetMap shown, no traffic layer' : 'OpenStreetMap map (no traffic layer). Add a Google browser key for Google Maps.';
    if (mapObj.kind !== 'google') el.querySelector('[data-traffic]').disabled = true;
    surfaceModes = modesHere();
    await fetchRoutes(); draw();
    if (result?.ok) mapObj.fit(result.routes.flatMap((r) => r.geometry.filter((_, i) => i % 4 === 0)));
    const refresh = async () => { await fetchRoutes(); draw(); if (result?.ok) mapObj.fit(result.routes.flatMap((r) => r.geometry.filter((_, i) => i % 4 === 0))); };
    const offs = [
      on(el, 'change', '[data-from]', (e, s) => { fromId = s.value; refresh(); }),
      on(el, 'change', '[data-to]', (e, s) => { toId = s.value; refresh(); }),
      on(el, 'click', '[data-sel]', (e, b) => { sel = Number(b.dataset.sel); draw(); }),
      on(el, 'click', '[data-mode]', (e, b) => { mode = b.dataset.mode; refresh(); }),
      on(el, 'click', '[data-traffic]', (e, b) => { traffic = !traffic; b.classList.toggle('on', traffic); mapObj.traffic(traffic); }),
      on(el, 'keydown', '[data-q]', async (e, i) => {
        if (e.key !== 'Enter' || i.value.trim().length < 2) return;
        const r = await webSearch({ at: loc.current(), query: i.value.trim(), limit: 6 }, surface());
        searchHits = r.ok ? r.places.filter((p) => p.lat != null) : [];
        el.querySelector('[data-hits]').innerHTML = String(r.ok ? html`<div class="stack">${searchHits.map((p, k) => html`<button class="card tight" data-hit="${k}" style="text-align:left"><b>${p.name}</b><p class="small muted">${p.address}${p.rating != null ? ` · ★ ${p.rating}` : ''}</p></button>`)}<p class="hint">Places: ${r.attribution || r.provider}</p></div>` : html`<p class="small muted">${mapsFailureText(r.reason, lang())}</p>`);
      }),
      on(el, 'click', '[data-hit]', (e, b) => { const p = searchHits[Number(b.dataset.hit)]; custom = { lat: p.lat, lng: p.lng, name: p.name }; toId = 'custom'; const s = el.querySelector('[data-to]'); s.value = 'custom'; s.querySelector('option[value=custom]').textContent = p.name; s.querySelector('option[value=custom]').hidden = false; el.querySelector('[data-hits]').innerHTML = ''; refresh(); }),
      on(el, 'click', '[data-share]', () => {
        const r = result?.ok ? result.routes[sel] : null; const b = placeOf(toId);
        if (!r) return;
        const text = `I'm going to ${b.name}, ETA ${fmtTime(Date.now() + r.durationS * 1000)} (${(r.distanceM / 1000).toFixed(1)} km). Live: ${loc.mapsLink(loc.current())}`;
        const c = alerts.contactsInOrder()[0]; const href = c && waHref(c.phone, text);
        if (isDemo()) { toast('Demo mode: nothing is sent. This would share your trip with your trusted contact.', 'info'); return; }
        if (href) window.open(href, '_blank', 'noopener'); else shareOrCopy({ title: 'My trip', text });
      }),
    ];
    return () => { mapObj?.remove(); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ 24×7 safe spaces ═════════════════════════ */
export const safeSpaces = {
  async render(el, { route: rt }) {
    let mapObj = null;
    const draw = async () => {
      mapObj?.remove();
      const here = loc.current();
      const spaces = helpPoints().filter((p) => p.type === 'safe').map((p) => ({ p, d: loc.haversine(here, p) })).sort((a, b) => a.d - b.d);
      const pending = store.list('safeSpaces').filter((s) => !s.approved);
      mount(el, html`<div class="page">
        ${pageHead(rt)}
        <div class="grid g-main">
          <div class="stack">
            <div class="card tight" style="padding:8px"><div class="map-box sm" data-map></div></div>
            <section class="card"><div class="card-head"><h2 class="card-title">${icon('store')} Nearby</h2><span class="tag tag-demo">Unverified pins</span></div>
              <div class="list">${spaces.map(({ p, d }) => html`<div class="lrow"><span class="tile ok">${icon('store')}</span><span class="grow"><b>${L(p.name)}</b><span>${p.hours} · ${fmtDist(d)}${p.owner ? ' · joined via sign-up' : ''}</span></span></div>`)}</div></section>
          </div>
          <section class="card roomy">
            <div class="card-title">${icon('hand-heart')} Is your shop open late? Become a safe space</div>
            <p class="small ink2 mt-2">A safe space lets a woman wait inside, charge her phone and call for help. Sign-ups are checked before they appear on the map.</p>
            <form class="stack mt-4" data-form>
              <label class="field"><span>Shop name</span><input class="input" name="name" required maxlength="60"></label>
              <label class="field"><span>Area / address</span><input class="input" name="area" required maxlength="120"></label>
              <div class="form-row"><label class="field"><span>Hours</span><input class="input" name="hours" value="24×7" maxlength="30"></label><label class="field"><span>Phone</span><input class="input" name="phone" inputmode="tel" maxlength="16"></label></div>
              <p class="hint">Pin: your current location (${loc.fmtCoord(loc.current())}).</p>
              <button class="btn btn-lg">${icon('send')} Submit for approval</button>
            </form>
            ${pending.length ? html`<h3 class="caps mt-5" style="margin-bottom:8px">Pending approval</h3><div class="list">${pending.map((s) => html`<div class="lrow"><span class="tile warn">${icon('hourglass')}</span><span class="grow"><b>${s.name.en}</b><span>${s.area}</span></span>${isDemo() ? html`<button class="btn btn-sm" data-approve="${s.id}">Approve (admin demo)</button>` : ''}</div>`)}</div>` : ''}
          </section>
        </div>
      </div>`);
      const { L: Lx, map: m } = await makeMap(el.querySelector('[data-map]'), { center: [here.lat, here.lng], zoom: 13 });
      mapObj = m;
      spaces.forEach(({ p }) => Lx.marker([p.lat, p.lng], { icon: pinIcon(Lx, 'safe') }).bindPopup(esc(L(p.name))).addTo(m));
      Lx.marker([here.lat, here.lng], { icon: meIcon(Lx) }).addTo(m);
    };
    await draw();
    const offs = [
      on(el, 'submit', '[data-form]', (e, f) => {
        e.preventDefault();
        const here = loc.current();
        store.add('safeSpaces', { name: { en: f.name.value.trim() }, area: f.area.value.trim(), hours: f.hours.value.trim() || '24×7', owner: f.phone.value.trim(), lat: here.lat + 0.002, lng: here.lng + 0.002, approved: false, source: 'Shop sign-up' });
        toast('Thank you! Your shop will appear after approval.', 'ok');
        draw();
      }),
      on(el, 'click', '[data-approve]', (e, b) => { store.patch('safeSpaces', b.dataset.approve, { approved: true }); draw(); }),
    ];
    return () => { mapObj?.remove(); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ Cyclone & flood ═════════════════════════ */
const KIT = ['Aadhaar, MCP card and bank papers in a plastic bag', 'Medicines for 3 days, ORS and sanitary pads', 'Torch, power bank and a charged phone', 'Drinking water and dry food', 'Baby supplies: clothes, cloth nappies, feeding cup'];
export const disaster = {
  render(el, { route: rt }) {
    const draw = () => {
      const alert = store.get('disasterAlert') || (isDemo() ? { level: 'Watch', title: 'Deep depression over the Bay of Bengal', text: 'Demo bulletin: heavy rain and strong winds possible along the north coastal districts in the next 48 hours. Follow official IMD / APSDMA advisories.', source: 'Demo — not a real bulletin', at: Date.now() - 3600_000, demo: true } : null);
      const here = loc.current();
      const shelters = HELP_POINTS.filter((p) => p.type === 'relief').map((p) => ({ p, d: loc.haversine(here, p) })).sort((a, b) => a.d - b.d);
      const consent = settings().priorityConsent;
      const kit = store.get('kit') || {};
      const kids = store.list('children');
      mount(el, html`<div class="page">
        ${pageHead(rt)}
        ${alert ? html`<section class="card grad g-sky roomy" style="display:grid;gap:10px">
          <div class="row between"><span class="badge light">${icon('cloud-lightning')} ${alert.level}</span>${alert.demo ? html`<span class="tag tag-demo">${t('demoTag')}</span>` : ''}</div>
          <div class="h2" style="color:#fff">${alert.title}</div><p style="opacity:.8">${alert.text}</p><p class="xs" style="opacity:.6">${alert.source} · ${ago(alert.at)}</p>
        </section>` : html`<section class="card soft"><div class="row"><span class="tile ok">${icon('sun')}</span><b>No active cyclone or flood alert.</b></div></section>`}
        <div class="grid g-hero-3">
          <section class="card"><div class="card-head"><h2 class="card-title">${icon('life-buoy')} Relief shelters</h2><span class="tag tag-demo">Unverified</span></div>
            <div class="list">${shelters.map(({ p, d }) => html`<div class="lrow"><span class="tile">${icon('life-buoy')}</span><span class="grow"><b>${L(p.name)}</b><span>${p.hours} · ${fmtDist(d)}</span></span></div>`)}</div></section>
          <section class="card"><div class="card-head"><h2 class="card-title">${icon('baby')} Priority list</h2></div>
            <p class="small ink2">Pregnant women and newborns registered in the Mother tab can be flagged “priority” for evacuation — only if you agree.</p>
            <label class="lrow mt-3"><span class="grow"><b>Share my priority status with relief officials</b><span>${kids.length ? `${kids.length} child profile(s)` : 'No child profile yet'}</span></span><span class="switch ok"><input type="checkbox" data-consent ${consent ? 'checked' : ''}><span class="track"></span><span class="knob"></span></span></label>
            ${consent ? html`<div class="lrow mt-2">${avatar(settings().name, { size: 'sm' })}<span class="grow"><b>${settings().name}</b><span>Mother${kids.length ? ` · ${kids.map((k) => k.name).join(', ')}` : ''} · consented</span></span><span class="badge ok">Priority</span></div>` : ''}</section>
          <section class="card"><div class="card-head"><h2 class="card-title">${icon('backpack')} Go-bag</h2><span class="chip">${Object.values(kit).filter(Boolean).length}/${KIT.length}</span></div>
            <div class="stack-sm">${KIT.map((k, i) => html`<label class="check"><input type="checkbox" data-kit="${i}" ${kit[i] ? 'checked' : ''}><span class="box">${icon('check')}</span><span class="grow small">${k}</span></label>`)}</div></section>
        </div>
        ${isDemo() ? html`<section class="card"><div class="card-head"><h2 class="card-title">${icon('megaphone')} Post a bulletin (admin demo)</h2></div>
          <form class="form-row" data-bulletin><select class="select" name="level"><option>Watch</option><option>Warning</option><option>Evacuate</option></select><input class="input" name="title" placeholder="Title" required maxlength="80"><input class="input" name="text" placeholder="Details" maxlength="240"><button class="btn">${icon('send')} Post</button></form>
          <p class="hint mt-2">Production: entered from official IMD / APSDMA bulletins by an admin, or read from an official feed.</p></section>` : ''}
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'change', '[data-consent]', (e, i) => { setSetting('priorityConsent', i.checked); draw(); }),
      on(el, 'change', '[data-kit]', (e, i) => store.update('kit', (k) => ({ ...k, [i.dataset.kit]: i.checked }), {})),
      on(el, 'submit', '[data-bulletin]', (e, f) => { e.preventDefault(); store.set('disasterAlert', { level: f.level.value, title: f.title.value.trim(), text: f.text.value.trim(), source: 'Admin (demo)', at: Date.now(), demo: true }); toast('Bulletin posted', 'ok'); draw(); }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Lost-child QR ═════════════════════════ */
export const childQr = {
  async render(el, { route: rt }) {
    const kids = store.list('children');
    let kidId = kids[0]?.id;
    const draw = async () => {
      const tag = store.list('childQr').find((q) => q.childId === kidId);
      const url = tag ? `${location.origin}${location.pathname}#/found/${tag.token}` : '';
      const qr = tag ? await QRCode.toDataURL(url, { margin: 1, width: 480, color: { dark: '#111114', light: '#ffffff' } }) : null;
      const scans = tag ? store.list('qrScans').filter((s) => s.token === tag.token) : [];
      mount(el, html`<div class="page">
        ${pageHead(rt)}
        ${!kids.length ? html`<section class="card">${empty('baby', 'Add a child first', 'Create a child profile in the Mother tab.', html`<a class="btn mt-2" href="#/mother">Open Mother</a>`)}</section>` : html`
        <div class="pills rise">${kids.map((k) => html`<button class="pill ${k.id === kidId ? 'on' : ''}" data-kid="${k.id}">${avatar(k.name, { size: 'xs' })} ${k.name}</button>`)}</div>
        <div class="grid g-hero">
          <section class="card grad g-peach roomy" style="display:grid;gap:18px;justify-items:center;text-align:center">
            ${qr ? html`<div class="qr"><img src="${qr}" alt="BalaSuraksha QR tag"></div><div class="small" style="opacity:.85">Stick this on the school bag or ID card</div>
              <div class="row wrap" style="justify-content:center"><button class="btn btn-white" data-dl>${icon('download')} Save image</button><a class="btn btn-glass" href="#/found/${tag.token}">${icon('scan')} Test the finder page</a><button class="btn btn-glass" data-renew>${icon('rotate-ccw')} New code</button></div>`
              : html`<div class="big" style="font-size:3rem">QR</div><p>Make a tag. It contains only a random code — no name, address or phone.</p><button class="btn btn-white btn-lg" data-make>${icon('qr-code')} Make QR tag</button>`}
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('scan')} Scan history</h2><span class="badge ink">${scans.length}</span></div>
            ${scans.length ? html`<div class="list">${scans.map((s) => html`<div class="lrow"><span class="tile accent">${icon('map-pin')}</span><span class="grow"><b>Scanned ${ago(s.at)}</b><span>${s.lat ? loc.fmtCoord(s) : 'Location not shared'}${s.note ? ` · “${s.note}”` : ''}</span></span>${s.lat ? html`<a class="btn btn-sm" href="${loc.mapsLink(s)}" target="_blank" rel="noopener">Map</a>` : ''}</div>`)}</div>` : html`<p class="small muted">When someone scans the tag and presses “Notify parent”, the scan and its location appear here and you get an alert.</p>`}
            <p class="hint mt-3">Production: the finder page saves the scan to the server, which sends you a push / SMS with the location.</p>
          </section>
        </div>`}
      </div>`);
    };
    await draw();
    const offS = store.subscribe('qrScans', () => draw());
    const offs = [
      on(el, 'click', '[data-kid]', (e, b) => { kidId = b.dataset.kid; draw(); }),
      on(el, 'click', '[data-make]', () => { store.add('childQr', { childId: kidId, token: randToken(12) }); draw(); }),
      on(el, 'click', '[data-renew]', () => { store.set('childQr', store.list('childQr').filter((q) => q.childId !== kidId)); store.add('childQr', { childId: kidId, token: randToken(12) }); toast('Old tag no longer works', 'info'); draw(); }),
      on(el, 'click', '[data-dl]', () => { const img = el.querySelector('.qr img'); downloadBlob(dataUrlToBlob(img.src), 'balasuraksha-tag.png'); }),
    ];
    return () => { offS(); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ Finder page (opened by scanning the QR) ═════════════════════════ */
export const found = {
  render(el, { params }) {
    const tok = String(params.token || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
    let done = false;
    const draw = () => mount(el, html`<div style="min-height:100dvh;padding:24px 16px;display:grid;place-items:center;background:var(--g-peach)">
      <section class="card roomy" style="max-width:520px;width:100%;display:grid;gap:16px">
        <span class="tile lg warn">${icon(done ? 'circle-check' : 'hand-heart')}</span>
        <h1 class="h2">${done ? 'Thank you. The parent has been notified.' : 'You found a child who may be lost.'}</h1>
        ${done ? html`<p class="ink2">Please stay with the child in a safe, public place until the parent or police arrive.</p>` : html`
          <ol class="stack-sm small ink2" style="padding-left:18px;list-style:decimal"><li>Stay with the child in a safe, public place.</li><li>Press the button to send your location to the parent.</li><li>If no one comes, call Childline 1098 or 112.</li></ol>
          <label class="field"><span>Message for the parent (optional)</span><input class="input" data-note maxlength="140" placeholder="We are at the bus stop near the temple"></label>
          <button class="btn btn-accent btn-lg btn-block" data-notify>${icon('send')} Share my location & notify parent</button>`}
        <div class="grid g-2"><button class="btn btn-ghost" data-call="1098">${icon('phone-call')} Call 1098</button><button class="btn btn-ghost" data-call="112">${icon('siren')} Call 112</button></div>
        <p class="xs muted">MOTHER:001 · BalaSuraksha. This page does not show the child's personal details.</p>
      </section>
    </div>`);
    draw();
    const offs = [
      on(el, 'click', '[data-notify]', async () => {
        const note = el.querySelector('[data-note]')?.value.trim().slice(0, 140) || '';
        let fix = null;
        if ('geolocation' in navigator) {
          fix = await new Promise((res) => navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { timeout: 8000 }));
        }
        store.add('qrScans', { token: tok, at: Date.now(), lat: fix?.lat, lng: fix?.lng, note });
        if (n8nEnabled()) post('qr_scan', { token: tok, location: fix, note });
        done = true;
        draw();
      }),
      on(el, 'click', '[data-call]', (e, b) => dial(b.dataset.call)),
    ];
    return () => offs.forEach((f) => f());
  },
};
