// Background triggers while the app is open: shake SOS (3 shakes > 2.5 g in 1.5 s), battery last-gasp
// (≤ 5 %, once per charge cycle), and a motion tracker used by the false-alarm filter.
import { settings, setSetting, isDemo } from './settings.js';
import * as alerts from './alerts.js';
import * as store from './store.js';
import * as loc from './location.js';
import { post, n8nEnabled } from './n8n.js';
import { toast } from './ui.js';
import { startCountdown } from './emergency-ui.js';

const G = 9.81;
const motion = { peakG: 0, peakAt: 0, freefallAt: 0, freefallImpact: false, running: false, steps: [] };
const shakes = [];
let motionOn = false;

function onMotion(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null) return;
  const g = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z) / G;
  const now = performance.now();
  if (g > motion.peakG || now - motion.peakAt > 5000) { motion.peakG = g; motion.peakAt = now; }
  if (g < 0.3) motion.freefallAt = now;
  if (g > 2.5 && now - motion.freefallAt < 800) motion.freefallImpact = true;
  if (g > 1.6) { motion.steps.push(now); while (motion.steps.length && now - motion.steps[0] > 3000) motion.steps.shift(); motion.running = motion.steps.length > 12; }
  // shake detection
  if (settings().shakeSOS && g > 2.5) {
    if (!shakes.length || now - shakes[shakes.length - 1] > 250) shakes.push(now);
    while (shakes.length && now - shakes[0] > 1500) shakes.shift();
    if (shakes.length >= 3 && !alerts.isActive()) {
      shakes.length = 0;
      startCountdown({ reasons: ['Shake ×3'], source: 'shake' });
    }
  }
}

/** Snapshot for the fusion engine (decays after 5 s). */
export function motionSnapshot() {
  const now = performance.now();
  const fresh = now - motion.peakAt < 5000;
  const snap = { peakG: fresh ? motion.peakG : 0, running: motion.running, freefallImpact: motion.freefallImpact && fresh };
  if (!fresh) motion.freefallImpact = false;
  return snap;
}
/** Simulate a motion signal (demo buttons). */
export function simulateMotion(kind = 'shake') {
  motion.peakAt = performance.now();
  motion.peakG = kind === 'shake' ? 3.1 : 1.2;
  motion.freefallImpact = kind === 'fall';
  if (kind === 'fall') motion.peakG = 3.4;
}

export async function enableMotion() {
  if (motionOn) return true;
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      const r = await DeviceMotionEvent.requestPermission();
      if (r !== 'granted') return false;
    }
    window.addEventListener('devicemotion', onMotion);
    motionOn = true;
    return true;
  } catch { return false; }
}

/* ── battery last-gasp ── */
let battery = null;
export const batteryLevel = () => battery?.level ?? null;
export async function initBattery() {
  if (!navigator.getBattery) return;
  try {
    battery = await navigator.getBattery();
    const check = () => {
      if (!settings().batteryGasp) return;
      if (battery.charging) { if (settings().gaspSent) setSetting('gaspSent', false); return; }
      if (battery.level <= 0.05 && !settings().gaspSent) lastGasp('battery');
    };
    battery.addEventListener('levelchange', check);
    battery.addEventListener('chargingchange', check);
    check();
  } catch { /* unsupported */ }
}

/** Send the last location + recent trail to trusted contacts (also used by the demo simulator). */
export async function lastGasp(reason = 'battery') {
  setSetting('gaspSent', true);
  const fix = await loc.locate({ timeout: 3000 });
  const contacts = alerts.contactsInOrder();
  const msg = `Battery dying — ${settings().name}'s last location ${loc.fmtCoord(fix)} ${loc.mapsLink(fix)}`;
  store.add('gaspLog', { reason, fix, msg, demo: isDemo() });
  if (n8nEnabled()) await post('emergency', { emergencyType: 'battery_last_gasp', message: msg, location: fix, contacts: contacts.map((c) => c.phone) });
  toast(isDemo() ? `Demo: last location sent to ${contacts.length} contacts` : 'Last location sent to your contacts', 'warn', { iconName: 'battery-warning' });
}

export function initTriggers() {
  initBattery();
  if (settings().shakeSOS) enableMotion();
}
