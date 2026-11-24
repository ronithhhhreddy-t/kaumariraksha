// Vault session key. The real PIN derives the AES-GCM key (kept only in memory). The duress PIN opens a
// decoy vault and silently starts an SOS. Auto-locks after 60 s in the background.
// Wrong PINs are throttled (persisted) so a 4-digit PIN cannot be guessed quickly through the UI.
import { settings } from './settings.js';
import { checkPin, keyFromPinRecord } from './crypto.js';
import * as alerts from './alerts.js';
import * as store from './store.js';
import { askPin, toast } from './ui.js';

let key = null;
let decoy = false;
const subs = new Set();
export const onVault = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const emit = () => subs.forEach((fn) => fn({ unlocked: Boolean(key) || decoy, decoy }));

export const isUnlocked = () => Boolean(key) || decoy;
export const isRealUnlocked = () => Boolean(key) && !decoy;
export const isDecoy = () => decoy;
export const getKey = () => key;
export const hasPins = () => Boolean(settings().pins?.real);

/* ── attempt throttling: 5 free tries, then 30 s, 60 s, 120 s … (max 1 h) ── */
export function lockedFor() {
  const g = store.get('pinGuard') || {};
  return Math.max(0, (g.until || 0) - Date.now());
}
function recordFailure() {
  const g = store.get('pinGuard') || { fails: 0 };
  const fails = (g.fails || 0) + 1;
  const until = fails >= 5 ? Date.now() + Math.min(3600_000, 30_000 * 2 ** (fails - 5)) : 0;
  store.set('pinGuard', { fails, until });
}
const resetFailures = () => store.set('pinGuard', { fails: 0, until: 0 });

/**
 * Check a PIN against the real and duress records with throttling.
 * @returns {Promise<'real'|'duress'|'wrong'|'locked'|'nopin'>}
 */
export async function verifyPin(pin) {
  const pins = settings().pins;
  if (!pins?.real) return 'nopin';
  if (lockedFor() > 0) return 'locked';
  if (await checkPin(pin, pins.real)) { resetFailures(); return 'real'; }
  if (pins.duress && (await checkPin(pin, pins.duress))) { resetFailures(); return 'duress'; }
  recordFailure();
  return 'wrong';
}

/** @returns {'real'|'duress'|'wrong'|'locked'|'nopin'} */
export async function unlock(pin) {
  const r = await verifyPin(pin);
  if (r === 'real') {
    key = await keyFromPinRecord(pin, settings().pins.real);
    decoy = false;
    emit();
  } else if (r === 'duress') {
    key = null;
    decoy = true;
    alerts.trigger({ source: 'duress-pin', silent: true });
    emit();
  }
  return r;
}

export function lock() { key = null; decoy = false; emit(); }

export const lockMessage = () => `Too many wrong PINs — try again in ${Math.ceil(lockedFor() / 1000)} s`;

/**
 * Gate for private data (journal, recordings). With no PIN set the data is open.
 * Otherwise ask for the PIN; only the real PIN grants access (the duress PIN silently alerts and denies).
 */
export async function requireVault(title = 'Enter your PIN') {
  if (!hasPins() || isRealUnlocked()) return true;
  if (lockedFor() > 0) { toast(lockMessage(), 'bad'); return false; }
  const pin = await askPin({ title, sub: 'This is private' });
  if (pin == null) return false;
  const r = await unlock(pin);
  if (r === 'real') return true;
  if (r === 'locked') toast(lockMessage(), 'bad');
  else if (r === 'wrong') toast('Wrong PIN', 'bad');
  return false;
}

window.addEventListener('m001:autolock', lock);
