// Compatibility facade for older web callers. There is NO SOS state machine here any more: every start,
// countdown, escalation, cancel and duress fake-cancel goes through the shared Raksha coordinator
// (packages/core/src/agent), run by core/sos-engine.js. These helpers only translate the old call shapes.
import * as store from './store.js';
import { settings } from './settings.js';
import * as loc from './location.js';
import * as engine from './sos-engine.js';

export const setUi = engine.setUi;
export const contactsInOrder = engine.contactsInOrder;
/** The live incident (countdown / check-in / active), or null. */
export const getActive = () => engine.getLive();
export const isActive = () => Boolean(engine.getLive());
export const onSos = (fn) => engine.onIncident((inc) => fn(inc && ['countdown', 'checkin', 'active'].includes(inc.phase) ? inc : null));

/** Start an SOS. Called with no arguments while one is running, it opens the status sheet. */
export async function trigger(opts) {
  const live = engine.getLive();
  if (!opts && live) { if (engine.isVisible(live)) engine.openStatus(); return live; }
  const inc = await engine.trigger(opts || {});
  if (engine.isVisible(inc)) engine.openStatus();
  return inc;
}

/** ≤140-character text plus a map link (used outside the SOS: trip shares, home page). */
export function buildMessage(fix = loc.current(), name = settings().name) {
  const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const ll = `${fix.lat.toFixed(5)},${fix.lng.toFixed(5)}`;
  return `SOS ${name}: I need help now. Loc ${ll} at ${time}. maps.google.com/?q=${ll}`.slice(0, 140);
}

/** Page notes next to the incident (e.g. "vehicle left the route"). Not coordinator events: they never steer the SOS. */
export function logEvent(kind, data = {}) {
  const inc = engine.getLive();
  if (inc) store.patch('incidents', inc.id, (x) => ({ notes: [...(x.notes || []), { t: Date.now(), kind, data }].slice(-100) }));
}

/** Silent tap reply during an SOS → coordinator CHECKIN_REPLY (recorded for responders). */
export function addTapReply(_question, answer) {
  engine.dispatch({ type: 'CHECKIN_REPLY', answer: answer === 'yes' ? 'ok' : 'help' }, 'user');
}

/** Demo button: a contact answers "I am on my way" (the same ACK the server poll delivers). */
export function acknowledge(contactName, response = 'on_my_way') {
  engine.dispatch({ type: 'ACK', by: contactName, response }, 'contact');
}

/** PIN-checked cancel. The duress PIN looks like a cancel; the coordinator keeps the SOS running silently. */
export async function cancel(pin) {
  if (!engine.getLive()) return { ok: true };
  if (settings().pins?.real) {
    const { verifyPin } = await import('./vault-key.js');
    const r = await verifyPin(pin);
    if (r === 'duress') { engine.dispatch({ type: 'CANCEL', pin: 'duress' }, 'user'); return { ok: true, duress: true }; }
    if (r !== 'real') return { ok: false, locked: r === 'locked' };
  }
  engine.dispatch({ type: 'CANCEL', pin: 'real' }, 'user');
  return { ok: true };
}

export const localSummary = (inc) => engine.summary(inc);
export const ladderEta = () => engine.ladderEta(engine.getLive());
export const runRecording = () => engine.retryRecording();
