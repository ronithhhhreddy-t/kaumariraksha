// One GPS service for every page. Works without internet. In demo mode the position is simulated in
// Visakhapatnam so the map, score and compass are meaningful wherever the demo is run.
import { settings } from './settings.js';
import { config } from '../config.js';
import * as store from './store.js';

let last = null;
let sim = null;
let watchId = null;
const subs = new Set();
let suspicious = false;

export const demoFix = () => ({ lat: config.city.lat, lng: config.city.lng, acc: 20, t: Date.now(), demo: true });

export function current() {
  if (settings().useDemoLocation) return { ...(sim || demoFix()), t: Date.now(), demo: true };
  return last || store.get('lastFix') || { ...demoFix(), stale: true };
}

/** Move the simulated position (demo mode) — used by trip and route simulators. */
export function setSimulated(pos) {
  sim = pos ? { ...pos, acc: 15, demo: true, t: Date.now() } : null;
  emit(current());
}

function emit(fix) { subs.forEach((cb) => { try { cb(fix); } catch (e) { console.error(e); } }); }

function accept(p) {
  const fix = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), heading: p.coords.heading, speed: p.coords.speed, t: p.timestamp || Date.now() };
  // fake-GPS heuristic (web): impossible speed between fixes
  if (last) {
    const dt = (fix.t - last.t) / 1000;
    if (dt > 0) {
      const kmh = (haversine(last, fix) / dt) * 3.6;
      if (kmh > 200) suspicious = true;
    }
  }
  last = fix;
  store.set('lastFix', fix);
  emit(fix);
  return fix;
}

export const isSuspicious = () => suspicious;

export function locate({ timeout = 8000, highAccuracy = true } = {}) {
  if (settings().useDemoLocation || !('geolocation' in navigator)) return Promise.resolve(current());
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve(accept(p)),
      (err) => resolve({ ...current(), error: err.code === 1 ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: highAccuracy, timeout, maximumAge: 15000 },
    );
  });
}

/** Subscribe to position changes. Starts the hardware watch on first subscriber. */
export function watch(cb) {
  subs.add(cb);
  if (!settings().useDemoLocation && 'geolocation' in navigator && watchId == null) {
    watchId = navigator.geolocation.watchPosition(accept, () => {}, { enableHighAccuracy: true, maximumAge: 5000 });
  }
  cb(current());
  return () => {
    subs.delete(cb);
    if (!subs.size && watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
  };
}

const rad = (d) => (d * Math.PI) / 180;
/** Great-circle distance in metres. */
export function haversine(a, b) {
  const R = 6371000;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
/** Initial bearing in degrees (0 = north). */
export function bearing(a, b) {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
/** Distance in metres from point p to the polyline pts. */
export function distanceToPolyline(p, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    // project in a local equirectangular frame
    const kx = Math.cos(rad(p.lat)) * 111320;
    const ky = 110540;
    const ax = (a.lng - p.lng) * kx; const ay = (a.lat - p.lat) * ky;
    const bx = (b.lng - p.lng) * kx; const by = (b.lat - p.lat) * ky;
    const dx = bx - ax; const dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    let t = -(ax * dx + ay * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    const x = ax + t * dx; const y = ay + t * dy;
    best = Math.min(best, Math.hypot(x, y));
  }
  return best;
}

export const fmtCoord = (f) => `${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}`;
export const mapsLink = (f) => `https://maps.google.com/?q=${f.lat.toFixed(5)},${f.lng.toFixed(5)}`;
export const compassWord = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
