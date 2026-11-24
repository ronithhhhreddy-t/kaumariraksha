// Zero-signal layer 1: arrival timer ("dead man's switch"). If you do not check in by ETA + grace,
// your contacts are alerted. With n8n configured the timer also runs on the server, so it fires even
// when the phone has no signal.
import * as store from './store.js';
import { settings, isDemo } from './settings.js';
import * as alerts from './alerts.js';
import { post, n8nEnabled } from './n8n.js';
import { toast } from './ui.js';

let iv = null;
const subs = new Set();
export const onArrival = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const emit = () => subs.forEach((fn) => fn(state()));

export const state = () => store.get('arrivalTimer') || null;
export const graceMs = () => (isDemo() && settings().fastDemo ? 20_000 : 10 * 60_000);

export function startTimer({ minutes, dest = '' }) {
  const ms = isDemo() && settings().fastDemo ? minutes * 6_000 : minutes * 60_000; // fast demo: 1 min ≈ 6 s
  const st = { startedAt: Date.now(), endsAt: Date.now() + ms, minutes, dest, status: 'running', server: n8nEnabled() };
  store.set('arrivalTimer', st);
  if (n8nEnabled()) post('trip_start', { kind: 'arrival_timer', eta: new Date(st.endsAt).toISOString(), graceMinutes: 10, destination: dest });
  ensureTicking();
  emit();
}

export function checkIn() {
  const st = state();
  if (!st) return;
  store.set('arrivalTimer', { ...st, status: 'arrived', arrivedAt: Date.now() });
  if (n8nEnabled()) post('checkin', { kind: 'arrival_timer', arrived: true });
  toast('Checked in — your contacts know you arrived', 'ok', { iconName: 'shield-check' });
  emit();
}

export function cancelTimer() { store.set('arrivalTimer', null); emit(); }

function tick() {
  const st = state();
  if (!st || st.status !== 'running') { clearInterval(iv); iv = null; return; }
  if (Date.now() > st.endsAt + graceMs()) {
    store.set('arrivalTimer', { ...st, status: 'alerted', alertedAt: Date.now() });
    toast('No check-in after the arrival time — alerting your contacts', 'bad');
    alerts.trigger({ source: 'arrival-timer' });
  }
  emit();
}

export function ensureTicking() {
  if (iv) return;
  const st = state();
  if (st?.status === 'running') iv = setInterval(tick, 1000);
}
