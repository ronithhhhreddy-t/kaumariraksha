// ⚠ SYNTHETIC demo reports around Visakhapatnam — clearly labelled "Demo data" on screen. Never real.
export const CATEGORIES = {
  harassment: { en: 'Harassment', te: 'వేధింపు', hi: 'उत्पीड़न' },
  stalking: { en: 'Stalking', te: 'వెంబడించడం', hi: 'पीछा करना' },
  lighting: { en: 'Poor lighting', te: 'వెలుతురు లేదు', hi: 'कम रोशनी' },
  isolated: { en: 'Isolated stretch', te: 'నిర్మానుష్య ప్రాంతం', hi: 'सुनसान रास्ता' },
  transport: { en: 'Unsafe transport', te: 'అసురక్షిత రవాణా', hi: 'असुरक्षित परिवहन' },
  theft: { en: 'Snatching / theft', te: 'దొంగతనం', hi: 'छीना-झपटी' },
  safe: { en: 'Felt safe / patrolled', te: 'సురక్షితంగా అనిపించింది', hi: 'सुरक्षित लगा' },
};

// deterministic PRNG so the demo map looks the same every time
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

const HOTSPOTS = [
  { lat: 17.7212, lng: 83.2900, r: 0.006, cats: ['harassment', 'theft', 'transport'], n: 9 }, // railway station
  { lat: 17.6868, lng: 83.2185, r: 0.007, cats: ['lighting', 'isolated', 'harassment'], n: 8 }, // Gajuwaka
  { lat: 17.7142, lng: 83.3235, r: 0.004, cats: ['harassment', 'safe'], n: 6 }, // RK Beach
  { lat: 17.7600, lng: 83.2700, r: 0.008, cats: ['isolated', 'lighting', 'stalking'], n: 6 }, // NH16 stretch
  { lat: 17.7290, lng: 83.3200, r: 0.005, cats: ['safe', 'stalking'], n: 5 }, // Andhra University
  { lat: 17.8070, lng: 83.3570, r: 0.006, cats: ['transport', 'isolated', 'safe'], n: 5 }, // Madhurawada
  { lat: 18.2200, lng: 82.9950, r: 0.01, cats: ['isolated', 'lighting'], n: 4 }, // Ananthagiri ghat
];

export function demoReports(now = Date.now()) {
  const r = rng(1729);
  const out = [];
  let i = 0;
  for (const h of HOTSPOTS) {
    for (let k = 0; k < h.n; k++) {
      const cat = h.cats[Math.floor(r() * h.cats.length)];
      const ageH = Math.floor(r() * 24 * 26);
      out.push({
        id: `demo-${i++}`,
        lat: h.lat + (r() - 0.5) * 2 * h.r,
        lng: h.lng + (r() - 0.5) * 2 * h.r,
        category: cat,
        severity: cat === 'safe' ? 1 : 2 + Math.floor(r() * 4),
        createdAt: now - ageH * 3600_000,
        reporter: `u${Math.floor(r() * 9)}`,
        demo: true,
        text: '',
      });
    }
  }
  return out;
}
