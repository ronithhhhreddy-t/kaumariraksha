// Cab Safety / Ride Evidence: rules shared by the phone and the server. Pure functions, unit-tested.
//   plateCandidates  — reads Indian number plates out of OCR text (photo of the cab), with a confidence per candidate.
//                      An uncertain plate is never accepted silently: the screen always asks her to confirm / correct.
//   rideMessage      — the text her trusted contacts get. It says what she recorded; it never claims the cab is tracked.
//   rideStatus       — active / overdue (expected arrival passed) / arrived; the missed-arrival warning uses this.
import { cleanPlate, isValidPlate } from './text.ts';

export interface PlateCandidate { plate: string; confidence: number; from: string; fixes: number }

// OCR confusions between letters and digits, applied by position (series letters vs. digits)
const TO_DIGIT: Record<string, string> = { O: '0', D: '0', Q: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6', T: '7' };
const TO_LETTER: Record<string, string> = { 0: 'O', 1: 'I', 2: 'Z', 5: 'S', 8: 'B', 6: 'G', 7: 'T', 4: 'A' };
/** All current Indian state / UT codes (Motor Vehicles Act registration marks). */
export const STATE_PREFIXES = new Set('AN AP AR AS BR CG CH DD DL DN GA GJ HP HR JH JK KA KL LA LD MH ML MN MP MZ NL OD OR PB PY RJ SK TG TN TR TS UK UP WB'.split(' '));

function fixTo(s: string, kind: 'L' | 'D'): [string, number] {
  let n = 0;
  const out = [...s].map((c) => {
    if (kind === 'D' && !/\d/.test(c) && TO_DIGIT[c]) { n++; return TO_DIGIT[c]; }
    if (kind === 'L' && !/[A-Z]/.test(c) && TO_LETTER[c]) { n++; return TO_LETTER[c]; }
    return c;
  }).join('');
  return [out, n];
}

/** Every plate-shaped string in OCR text, best first. Never more than 5. */
export function plateCandidates(ocrText: string, ocrConfidence = 0.8): PlateCandidate[] {
  const lines = String(ocrText || '').toUpperCase().split(/\n+/);
  // plates are often split over two lines on Indian cars ("AP 31" / "TX 1234"): also try line pairs
  const chunks = [...lines, ...lines.slice(1).map((l, i) => `${lines[i]} ${l}`), lines.join(' ')];
  const seen = new Map<string, PlateCandidate>();
  for (const raw of chunks) {
    // compact text plus where each OCR word starts: a plate never starts or ends in the middle of a word, and when its
    // parts are separated by spaces ("AP 31 TX 1234") the split must follow those spaces
    const words = raw.replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
    const compact = words.join('');
    const bounds = new Set<number>([0]);
    let at = 0;
    for (const w of words) { at += w.length; bounds.add(at); }
    for (const i of bounds) {
      for (const len of [10, 9, 8]) {
        if (!bounds.has(i + len) || i + len > compact.length) continue;
        const s = compact.slice(i, i + len);
        const inner = [...bounds].filter((b) => b > i && b < i + len).map((b) => b - i);
        const fits = (cuts: number[]) => inner.every((b) => cuts.includes(b));
        // BH series: 22 BH 1234 AA
        if (/^..BH/.test(s) && len >= 9) {
          if (!fits([2, 4, 8])) continue;
          const [yy, f1] = fixTo(s.slice(0, 2), 'D'); const [num, f2] = fixTo(s.slice(4, 8), 'D'); const [tail, f3] = fixTo(s.slice(8), 'L');
          const p = cleanPlate(`${yy}BH${num}${tail}`);
          if (isValidPlate(p) && f1 + f2 + f3 <= 2) add(p, f1 + f2 + f3, raw);
          continue;
        }
        // state(2 letters) district(1–2 digits) series(1–3 letters) number(4 digits)
        for (const dl of [2, 1]) for (const sl of [1, 2, 3]) {
          if (2 + dl + sl + 4 !== len || !fits([2, 2 + dl, 2 + dl + sl])) continue;
          const [st, a] = fixTo(s.slice(0, 2), 'L'); const [di, b] = fixTo(s.slice(2, 2 + dl), 'D');
          const [se, c] = fixTo(s.slice(2 + dl, 2 + dl + sl), 'L'); const [nu, d] = fixTo(s.slice(2 + dl + sl), 'D');
          if (!STATE_PREFIXES.has(st) || a + b + c + d > 2) continue;
          const p = cleanPlate(`${st}${di}${se}${nu}`);
          if (isValidPlate(p)) add(p, a + b + c + d, raw);
        }
      }
    }
  }
  function add(plate: string, fixes: number, from: string) {
    // each letter↔digit swap the reader needed lowers trust; so does a weak OCR result
    const confidence = Math.max(0, Math.min(1, ocrConfidence - 0.12 * fixes));
    const old = seen.get(plate);
    if (!old || old.confidence < confidence) seen.set(plate, { plate, confidence: +confidence.toFixed(2), from: from.trim(), fixes });
  }
  return [...seen.values()].sort((a, b) => b.confidence - a.confidence).slice(0, 5);
}

/** A plate read from a photo is only pre-filled as "probably right" above this; it is still shown for her to confirm. */
export const PLATE_CONFIDENT = 0.75;

export interface RideLike {
  plate: string; model?: string; colour?: string; driverName?: string; destination?: string;
  startedAt: number; expectedArrivalAt?: number | null; endedAt?: number | null;
  boarding?: { lat: number; lng: number; acc?: number | null } | null; trackUrl?: string | null;
}

/** SMS to trusted contacts. Plain ASCII-safe parts first; the place is a map link she can open. */
export function rideMessage(r: RideLike, name: string): string {
  const time = (t: number) => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const parts = [
    `${name || 'I'} boarded a cab at ${time(r.startedAt)}.`,
    `Vehicle: ${r.plate}${r.model ? `, ${r.model}` : ''}${r.colour ? `, ${r.colour}` : ''}.`,
    r.driverName ? `Driver: ${r.driverName}.` : '',
    r.destination ? `Going to: ${r.destination}.` : '',
    r.expectedArrivalAt ? `Expected by ${time(r.expectedArrivalAt)}.` : '',
    r.boarding ? `Boarded here: https://maps.google.com/?q=${r.boarding.lat.toFixed(5)},${r.boarding.lng.toFixed(5)}` : 'Boarding location not available.',
    r.trackUrl ? `Live: ${r.trackUrl}` : '',
    '- sent by Kaumari Raksha (details she recorded; the cab itself is not tracked)',
  ];
  return parts.filter(Boolean).join(' ');
}

export type RideState = 'active' | 'overdue' | 'arrived' | 'cancelled' | 'sos';
/** Overdue = the expected arrival time plus a grace period has passed and she has not marked the trip complete. */
export function rideStatus(r: RideLike & { status?: RideState }, now = Date.now(), graceMs = 10 * 60_000): RideState {
  if (r.status === 'cancelled' || r.status === 'sos') return r.status;
  if (r.endedAt) return 'arrived';
  if (r.expectedArrivalAt && now > r.expectedArrivalAt + graceMs) return 'overdue';
  return 'active';
}

// ── Make and model from the badge text on the car (Phase 2) ──────────────────────────────────────────────────────
// The same OCR that reads the plate often reads the model badge on the boot ("DZIRE", "INNOVA CRYSTA"). Only whole
// words that are model names count, so a model is never guessed from the car's shape: if no badge is read, it stays
// empty for her to type. Common cab and auto models in India.
const MODELS: [make: string, model: string, words: string[]][] = [
  ['Maruti Suzuki', 'Dzire', ['dzire', 'swift dzire']], ['Maruti Suzuki', 'Swift', ['swift']], ['Maruti Suzuki', 'Wagon R', ['wagonr', 'wagon r']],
  ['Maruti Suzuki', 'Ertiga', ['ertiga']], ['Maruti Suzuki', 'Baleno', ['baleno']], ['Maruti Suzuki', 'Alto', ['alto']], ['Maruti Suzuki', 'Celerio', ['celerio']],
  ['Maruti Suzuki', 'Ciaz', ['ciaz']], ['Maruti Suzuki', 'Brezza', ['brezza', 'vitara brezza']], ['Maruti Suzuki', 'Eeco', ['eeco']], ['Maruti Suzuki', 'S-Presso', ['spresso', 's presso']],
  ['Hyundai', 'Grand i10', ['grand i10']], ['Hyundai', 'i10', ['i10']], ['Hyundai', 'i20', ['i20']], ['Hyundai', 'Aura', ['aura']], ['Hyundai', 'Xcent', ['xcent']],
  ['Hyundai', 'Verna', ['verna']], ['Hyundai', 'Creta', ['creta']], ['Hyundai', 'Venue', ['venue']],
  ['Toyota', 'Innova Crysta', ['innova crysta', 'crysta']], ['Toyota', 'Innova', ['innova']], ['Toyota', 'Etios', ['etios']], ['Toyota', 'Glanza', ['glanza']], ['Toyota', 'Fortuner', ['fortuner']],
  ['Honda', 'Amaze', ['amaze']], ['Honda', 'City', ['honda city']], ['Tata', 'Tiago', ['tiago']], ['Tata', 'Tigor', ['tigor']], ['Tata', 'Nexon', ['nexon']],
  ['Tata', 'Indica', ['indica']], ['Tata', 'Indigo', ['indigo']], ['Tata', 'Punch', ['tata punch']], ['Mahindra', 'Scorpio', ['scorpio']], ['Mahindra', 'Bolero', ['bolero']],
  ['Mahindra', 'Marazzo', ['marazzo']], ['Mahindra', 'XUV', ['xuv300', 'xuv500', 'xuv700', 'xuv']], ['Renault', 'Kwid', ['kwid']], ['Renault', 'Triber', ['triber']],
  ['Kia', 'Seltos', ['seltos']], ['Kia', 'Carens', ['carens']], ['Kia', 'Sonet', ['sonet']], ['Bajaj', 'RE auto-rickshaw', ['bajaj re', 'maxima']], ['TVS', 'King auto-rickshaw', ['tvs king']],
];
const MAKES: [string, string[]][] = [['Maruti Suzuki', ['maruti', 'suzuki']], ['Hyundai', ['hyundai']], ['Toyota', ['toyota']], ['Honda', ['honda']], ['Tata', ['tata']],
  ['Mahindra', ['mahindra']], ['Renault', ['renault']], ['Kia', ['kia']], ['Nissan', ['nissan']], ['Bajaj', ['bajaj']], ['Volkswagen', ['volkswagen']], ['Skoda', ['skoda']]];

export interface VehicleGuess { make: string | null; model: string | null; /** the words on the car that gave it away */ seen: string[] }

export function vehicleFromText(ocrText: string): VehicleGuess {
  const t = ` ${ocrText.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const has = (w: string) => t.includes(` ${w} `);
  const m = MODELS.find(([, , words]) => words.some(has));
  const make = m?.[0] ?? MAKES.find(([, words]) => words.some(has))?.[0] ?? null;
  const seen = [...(m ? m[2].filter(has) : []), ...(MAKES.find(([n]) => n === make)?.[1].filter(has) ?? [])];
  return { make, model: m?.[1] ?? null, seen: [...new Set(seen)] };
}
