// Anonymised heat-map cells for insights: snap points to a grid, drop any cell with fewer than k items,
// round counts so small differences can't single out a person. No individual points ever leave this function.
export interface Cell { lat: number; lng: number; count: number }
export function kAnonGrid(points: { lat: number; lng: number }[], opts: { cellDeg?: number; k?: number; round?: number } = {}): Cell[] {
  const cell = opts.cellDeg ?? 0.01, k = opts.k ?? 5, round = opts.round ?? 5;
  const m = new Map<string, number>();
  for (const p of points) { const key = `${Math.floor(p.lat / cell)}:${Math.floor(p.lng / cell)}`; m.set(key, (m.get(key) ?? 0) + 1); }
  const out: Cell[] = [];
  for (const [key, n] of m) {
    if (n < k) continue;
    const [a, b] = key.split(':').map(Number);
    out.push({ lat: +((a + 0.5) * cell).toFixed(4), lng: +((b + 0.5) * cell).toFixed(4), count: Math.round(n / round) * round || round });
  }
  return out;
}
