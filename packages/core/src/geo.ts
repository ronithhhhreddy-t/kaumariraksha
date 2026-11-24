// Geometry helpers used by the safety score, routes, compass and the watch. Pure functions.

export interface LatLng { lat: number; lng: number }
export interface Fix extends LatLng {
  /** accuracy radius in metres */
  acc?: number;
  t?: number;
  heading?: number | null;
  speed?: number | null;
  demo?: boolean;
  /** where the fix came from: gps, network, last-known, watch */
  src?: 'gps' | 'network' | 'last' | 'watch' | 'demo';
}

/** Pilot city: Visakhapatnam. */
export const PILOT_CITY = { name: 'Visakhapatnam', lat: 17.6868, lng: 83.2185, zoom: 13 } as const;

const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function haversine(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Initial bearing in degrees (0 = north), used by the offline compass. */
export function bearing(a: LatLng, b: LatLng): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Distance in metres from point p to the polyline pts (flat-earth projection, fine below ~50 km). */
export function distanceToPolyline(p: LatLng, pts: LatLng[]): number {
  if (!pts.length) return Infinity;
  if (pts.length === 1) return haversine(p, pts[0]);
  let best = Infinity;
  const kx = Math.cos(rad(p.lat)) * 111320;
  const ky = 110540;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const ax = (a.lng - p.lng) * kx; const ay = (a.lat - p.lat) * ky;
    const bx = (b.lng - p.lng) * kx; const by = (b.lat - p.lat) * ky;
    const dx = bx - ax; const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const cx = ax + t * dx; const cy = ay + t * dy;
    best = Math.min(best, Math.hypot(cx, cy));
  }
  return best;
}

/** Nearest item to `at` among points (returns item and distance in metres). */
export function nearest<T extends LatLng>(at: LatLng, items: T[], filter: (x: T) => boolean = () => true): { item: T | null; dist: number } {
  let item: T | null = null;
  let dist = Infinity;
  for (const x of items) {
    if (!filter(x)) continue;
    const d = haversine(at, x);
    if (d < dist) { dist = d; item = x; }
  }
  return { item, dist };
}

/** Compass point name for a bearing (N, NE, E …). */
export function compassPoint(deg: number): string {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

/** Human distance: "450 m" / "2.3 km". */
export function formatDistance(m: number): string {
  if (!Number.isFinite(m)) return '—';
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}
