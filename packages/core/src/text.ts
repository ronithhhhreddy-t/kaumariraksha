// Text helpers: number-plate validation (guide §7.7) and simple sentiment / emotion / urgency cues.

const PLATE = /^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,3}\s?\d{4}$/;
const BH = /^\d{2}\s?BH\s?\d{4}\s?[A-Z]{1,2}$/;

/** Clean OCR / typed text into a plate: uppercase, fix common OCR swaps, normalise spacing. */
export function cleanPlate(raw: string): string {
  let s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^\d{2}BH/.test(s)) return s.replace(/^(\d{2})(BH)(\d{4})([A-Z]{1,2})$/, '$1 $2 $3 $4');
  // the state code must be letters: 0→O, 1→I, 5→S, 8→B, 2→Z in the first two characters
  const fixL: Record<string, string> = { 0: 'O', 1: 'I', 5: 'S', 8: 'B', 2: 'Z' };
  s = s.slice(0, 2).replace(/[01582]/g, (c) => fixL[c]) + s.slice(2);
  const m = s.match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{4})$/);
  return m ? `${m[1]} ${m[2].padStart(2, '0')} ${m[3]} ${m[4]}` : s;
}
export const isValidPlate = (s: string): boolean => PLATE.test(String(s).trim()) || BH.test(String(s).trim());

/** State codes for the pilot area and neighbours (plates seen on the Araku / Ananthagiri ghat roads). */
export const STATE_CODES: Record<string, string> = { AP: 'Andhra Pradesh', TS: 'Telangana', TG: 'Telangana', OD: 'Odisha', OR: 'Odisha', CG: 'Chhattisgarh', TN: 'Tamil Nadu', KA: 'Karnataka', MH: 'Maharashtra' };

const POS = ['good', 'great', 'safe', 'secure', 'comfortable', 'happy', 'calm', 'better', 'fine', 'relieved', 'supported', 'loved', 'confident', 'strong'];
const NEG = ['scared', 'afraid', 'unsafe', 'dangerous', 'threat', 'fear', 'worried', 'anxious', 'stressed', 'helpless', 'alone', 'hurt', 'pain', 'followed', 'stalked', 'harassed', 'abuse', 'cry', 'crying', 'panic', 'terrified'];

export function sentiment(text: string) {
  const t = String(text || '').toLowerCase();
  const p = POS.filter((w) => t.includes(w)).length;
  const n = NEG.filter((w) => t.includes(w)).length;
  const total = p + n;
  if (!total) return { sentiment: 'neutral', confidence: 0.5, score: 0 };
  if (p > n) return { sentiment: 'positive', confidence: p / total, score: (p - n) / total };
  if (n > p) return { sentiment: 'negative', confidence: n / total, score: (p - n) / total };
  return { sentiment: 'mixed', confidence: 0.5, score: 0 };
}

const EMO: Record<string, string[]> = {
  fear: ['scared', 'afraid', 'terrified', 'frightened', 'panic', 'anxious', 'worried', 'nervous', 'భయం', 'डर'],
  anger: ['angry', 'mad', 'furious', 'rage', 'irritated', 'annoyed', 'frustrated', 'కోపం', 'गुस्सा'],
  sadness: ['sad', 'depressed', 'down', 'lonely', 'grief', 'cry', 'దిగులు', 'उदास'],
  calm: ['calm', 'okay', 'fine', 'safe', 'relaxed', 'better'],
};
export function emotion(text: string): { emotion: string; confidence: number } {
  const t = String(text || '').toLowerCase();
  let best = 'neutral';
  let max = 0;
  for (const [k, ws] of Object.entries(EMO)) {
    const s = ws.filter((w) => t.includes(w)).length;
    if (s > max) { max = s; best = k; }
  }
  return { emotion: best, confidence: Math.min(1, max / 3) };
}

export function urgency(text: string): 'critical' | 'high' | 'medium' | 'low' {
  const t = String(text || '').toLowerCase();
  let s = 0;
  for (const w of ['emergency', 'urgent', 'help', 'danger', 'attack', 'violence', 'now', 'following me', 'hurt me', 'kill']) if (t.includes(w)) s += 2;
  for (const w of ['scared', 'terrified', 'panic', "can't", 'alone']) if (t.includes(w)) s += 1;
  return s > 3 ? 'critical' : s > 1 ? 'high' : s > 0 ? 'medium' : 'low';
}
