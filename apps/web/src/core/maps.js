// Web maps: Google Maps JavaScript API when a browser key is configured (VITE_GOOGLE_MAPS_BROWSER_KEY, restricted to
// this site's origins; it is a browser key by design, never a server secret), otherwise Leaflet + OpenStreetMap.
// Routes and places always come from our `maps` Edge Function (provider keys stay on the server). The request says
// which map shows the answer: Google routes / places are only returned for a Google map (Maps Platform terms).
import { proxyMapsProvider } from '@mother/core';
import { functionUrl, SUPABASE_KEY } from './account.js';

const KEY = String(import.meta.env?.VITE_GOOGLE_MAPS_BROWSER_KEY || '').trim();
export const googleWebConfigured = /^[A-Za-z0-9_-]{30,}$/.test(KEY);
let googleFailed = false;
let loading = null;

/** Loads the Maps JavaScript API once. Resolves to google.maps, or null (no key, offline, or the key was refused). */
export function loadGoogle() {
  if (!googleWebConfigured || googleFailed) return Promise.resolve(null);
  if (loading) return loading;
  loading = new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 12000);
    window.__motherMapsReady = () => { clearTimeout(timer); resolve(window.google?.maps ?? null); };
    window.gm_authFailure = () => { googleFailed = true; }; // Google calls this when the key is refused
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(KEY)}&v=weekly&loading=async&callback=__motherMapsReady`;
    s.async = true;
    s.onerror = () => { clearTimeout(timer); loading = null; resolve(null); };
    document.head.appendChild(s);
  });
  return loading;
}
export const googleRefused = () => googleFailed;

let provider = null;
export function maps() {
  const url = functionUrl('maps');
  if (!url) return null;
  if (!provider) provider = proxyMapsProvider({ endpoint: url, headers: () => ({ apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }), timeoutMs: 25000 });
  return provider;
}
const nc = () => Promise.resolve({ ok: false, reason: 'not_configured' });
export const webRoute = (r, surface) => maps()?.route({ ...r, surface }) ?? nc();
export const webSearch = (r, surface) => maps()?.search({ ...r, surface }) ?? nc();
export const webCaps = () => maps()?.caps() ?? nc();

/**
 * One small map layer for both renderers: lines, markers, circles, traffic, fitting.
 * kind 'google' uses google.maps; kind 'leaflet' uses the Leaflet instance passed in.
 */
export async function createMap(node, { center, zoom, leaflet }) {
  const g = await loadGoogle();
  if (g && !googleFailed) {
    const map = new g.Map(node, { center, zoom, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false, gestureHandling: 'greedy' });
    let objs = [];
    const traffic = new g.TrafficLayer();
    return {
      kind: 'google',
      clear() { objs.forEach((o) => o.setMap(null)); objs = []; },
      line(points, { color, weight, opacity = 1, onClick }) { const o = new g.Polyline({ path: points, strokeColor: color, strokeWeight: weight, strokeOpacity: opacity, map }); if (onClick) o.addListener('click', onClick); objs.push(o); },
      marker(p, { title, color = '#e5254f', label }) { const o = new g.Marker({ position: p, map, title, label: label ? { text: label, color: '#fff', fontSize: '11px', fontWeight: '700' } : undefined, icon: { path: g.SymbolPath.CIRCLE, scale: label ? 12 : 8, fillColor: color, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } }); objs.push(o); },
      circle(p, r, { color }) { objs.push(new g.Circle({ center: p, radius: r, map, fillColor: color, fillOpacity: 0.2, strokeColor: color, strokeOpacity: 0.6, strokeWeight: 1 })); },
      fit(points) { if (!points.length) return; const b = new g.LatLngBounds(); points.forEach((p) => b.extend(p)); map.fitBounds(b, 40); },
      traffic(on) { traffic.setMap(on ? map : null); },
      remove() { this.clear(); traffic.setMap(null); node.innerHTML = ''; },
    };
  }
  const L = leaflet;
  const map = L.map(node, { zoomControl: true, attributionControl: true, preferCanvas: true, zoomSnap: 0.5 }).setView([center.lat, center.lng], zoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map);
  setTimeout(() => map.invalidateSize(), 120);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => map.invalidateSize()) : null; // keep tiles filled when the layout changes
  ro?.observe(node);
  let group = L.layerGroup().addTo(map);
  return {
    kind: 'leaflet',
    clear() { group.clearLayers(); },
    line(points, { color, weight, opacity = 1, onClick }) { const o = L.polyline(points.map((p) => [p.lat, p.lng]), { color, weight, opacity }).addTo(group); if (onClick) o.on('click', onClick); },
    marker(p, { title, color = '#e5254f', label }) { L.circleMarker([p.lat, p.lng], { radius: label ? 11 : 7, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 }).bindTooltip(label ? `${label} · ${title}` : title).addTo(group); },
    circle(p, r, { color }) { L.circle([p.lat, p.lng], { radius: r, color, weight: 1, fillOpacity: 0.2 }).addTo(group); },
    fit(points) { if (points.length) map.fitBounds(points.map((p) => [p.lat, p.lng]), { padding: [30, 30] }); },
    traffic() { /* no traffic tiles on OpenStreetMap */ },
    remove() { ro?.disconnect(); map.remove(); },
  };
}
