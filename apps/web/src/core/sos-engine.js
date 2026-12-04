// SOS runtime for the web app. The Raksha coordinator (packages/core/src/agent) decides WHAT happens — start,
// countdown, plan, ladder, cancel, duress fake-cancel — and this file only performs its effects with browser
// APIs, reporting each result back as a TOOL_RESULT event (mirrors apps/mobile/src/sos/engine.ts):
//   share_location → geolocation trail · record_audio → MediaRecorder (5 s chunks, SHA-256 + AES-GCM)
//   open_sms_composer / open_whatsapp / call → sms: / wa.me / tel: links. A browser cannot send or dial by
//     itself, so each waits for one tap; the tap is reported as 'manual' (composer opened), never "sent"
//   notify_backend → outbox to the optional `sos` function; contact answers come back as ACK events
//   speak_prompt → speech synthesis · siren → Web Audio · compass → nearest staffed help point
// Demo mode: numbers come from agent.routeNumber in the planner — 112/108/181 and real contacts are never used.
import { agent, nearest, bearing, compassPoint, formatDistance, buildSosSms, buildLocalSms, medicalLine, sortContacts, intervalMs, ladderEta as coreLadderEta } from '@mother/core';
import { HELP_POINTS } from '@mother/core/data/help-points.js';
import * as store from './store.js';
import { settings } from './settings.js';
import * as loc from './location.js';
import { sha256, deviceKey, encryptBytes } from './crypto.js';
import { haptic } from './ui.js';
import { speak } from './voice.js';
import { t, speechLang } from './i18n.js';
import * as sosSync from './sos-sync.js';

const LIVE = new Set(['countdown', 'checkin', 'active']);
const listeners = new Set();
let ui = { openStatus: () => {}, notify: () => {} };
export const setUi = (u) => { ui = { ...ui, ...u }; };
export const onIncident = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** Web-only fields kept on the stored record next to the coordinator incident. */
const STATUS = { countdown: 'countdown', checkin: 'checkin', active: 'active', resolved: 'resolved', cancelled: 'cancelled', dismissed: 'dismissed' };

/** What the screen calls it. A duress fake-cancel reads "cancelled" everywhere on this device. */
const statusOf = (inc) => (inc.displayCancelled ? 'cancelled' : STATUS[inc.phase]);

const activeId = () => store.get('sosActiveId') || null;
export const current = () => { const id = activeId(); return id ? store.find('incidents', id) || null : null; };
/** The live incident (countdown, check-in or active), or null. */
export const getLive = () => { const inc = current(); return inc && LIVE.has(inc.phase) ? inc : null; };
/** Visible to the screen: active, not silent, not fake-cancelled. */
export const isVisible = (inc) => Boolean(inc && inc.phase === 'active' && !inc.silent && !inc.displayCancelled);

export const contactsInOrder = () => [...store.list('contacts')].sort((a, b) => (a.order || 99) - (b.order || 99));
const ladderContacts = () => sortContacts(contactsInOrder().map((c, i) => ({ name: c.name, phone: c.phone, order: c.order ?? i + 1 })));

/* ───────── environment ───────── */
let battery = null;
navigator.getBattery?.().then((b) => {
  battery = b;
  const push = () => dispatch({ type: 'ENV', env: { battery: b.level, charging: b.charging } }, 'system');
  b.addEventListener('levelchange', push);
  b.addEventListener('chargingchange', push);
}).catch(() => {});

function networkKind() {
  if (settings().offlineSim || !navigator.onLine) return 'none';
  const e = navigator.connection?.effectiveType;
  // online but the browser does not say how (Safari, Firefox): treated as working data
  return e === 'slow-2g' || e === '2g' ? '2g' : e === '3g' ? '3g' : '4g';
}

export function envNow() {
  const s = settings();
  const infant = store.list('children').some((c) => Date.now() - new Date(c.dob).getTime() < 365 * 86400_000);
  const network = networkKind();
  return {
    platform: 'web', network, signalBars: network === 'none' ? 0 : null, battery: battery?.level ?? null, charging: battery?.charging,
    backend: sosSync.configured(), demo: Boolean(s.demo), fastDemo: Boolean(s.fastDemo), demoPhone: String(s.demoPhone || '').replace(/[^\d+]/g, ''),
    canAutoSms: false, canAutoCall: false, bleRelay: false, watchReachable: false,
    callTarget: s.callTarget === 'contact1' ? 'contact1' : '112', siren: Boolean(s.siren), lang: ['en', 'te', 'hi'].includes(s.lang) ? s.lang : 'en',
    pregnantOrInfant: Boolean(s.medical?.pregnant) || infant,
  };
}

/* ───────── triggers ───────── */
/** Older web callers used their own names; the coordinator only knows its TriggerSource set. */
const SOURCE_ALIASES = { button: 'hold', 'text-sos': 'typed', 'voice-guided': 'button', 'child-sos': 'button', checkin: 'button', 'missed-checkins': 'checkin-missed', 'walk-with-me': 'button', 'safe-mode': 'sound', auto: 'sound' };
const KNOWN = new Set([...agent.AUTOMATIC_SOURCES, ...agent.MANUAL_SOURCES]);
export const normaliseSource = (s) => (KNOWN.has(s) ? s : SOURCE_ALIASES[s] || 'button');

/** Start an SOS (or join the live one). Automatic sources get the coordinator's 10 s countdown. */
export async function trigger({ source = 'hold', silent = false, kind } = {}) {
  const src = normaliseSource(source);
  const live = getLive();
  if (live) { dispatch({ type: 'TRIGGER', source: src, silent }, 'user'); return getLive(); }
  const fix = await loc.locate({ timeout: 3000 });
  if (getLive()) { dispatch({ type: 'TRIGGER', source: src, silent }, 'user'); return getLive(); } // raced with another trigger
  const s = settings();
  const r = agent.createIncident({
    id: store.uid('inc_'), at: Date.now(), source: src, silent, kind, env: envNow(), contacts: ladderContacts(),
    profile: { name: s.name || 'MOTHER001 user', medical: medicalLine(s.medical) }, fix: fixFor(fix),
  });
  store.add('incidents', { ...r.incident, status: statusOf(r.incident), chunks: [] });
  store.set('sosActiveId', r.incident.id);
  apply(r);
  return getLive();
}

const fixFor = (f) => f && { lat: f.lat, lng: f.lng, acc: f.acc ?? null, t: f.t || Date.now(), src: f.demo ? 'demo' : f.error ? 'last' : 'gps', demo: Boolean(f.demo) };

/** Send any event to the coordinator for the live incident. */
export function dispatch(e, origin = 'user') {
  const inc = current();
  if (!inc) return null;
  return apply(agent.reduce(inc, { ...e, at: Date.now(), origin }));
}

function apply(r) {
  const inc = r.incident;
  const done = !LIVE.has(inc.phase);
  store.patch('incidents', inc.id, () => ({ ...inc, status: statusOf(inc) }));
  if (done && activeId() === inc.id) store.set('sosActiveId', null);
  for (const e of r.effects) runEffect(e, inc).catch((err) => console.warn('[mother-sos] effect failed', e.kind, err));
  ensureTicker(inc);
  scheduleSync(inc);
  const saved = store.find('incidents', inc.id);
  listeners.forEach((fn) => { try { fn(saved, r); } catch (err) { console.error(err); } });
  return r;
}

/* ───────── ticker: TICK every second while live; contact answers polled while active ───────── */
let ticker = null;
let lastPoll = 0;
function ensureTicker(inc) {
  const live = LIVE.has(inc.phase);
  if (live && !ticker) ticker = setInterval(onTick, 1000);
  if (!live && !getLive() && ticker) { clearInterval(ticker); ticker = null; }
}
function onTick() {
  dispatch({ type: 'TICK' }, 'system');
  const cur = getLive();
  if (!cur || cur.phase !== 'active') return;
  const every = cur.env.fastDemo ? 5000 : 15_000;
  if (Date.now() - lastPoll < every) return;
  lastPoll = Date.now();
  sosSync.pollResponses(cur).then((events) => { for (const ev of events) dispatch(ev, 'contact'); }).catch(() => {});
}

/* ───────── server mirror: latest state at most every 5 s once the SOS is active ───────── */
let syncTimer = null;
function scheduleSync(inc) {
  if (!sosSync.configured() || !inc.activatedAt || syncTimer) return; // countdowns and check-ins stay local
  syncTimer = setTimeout(() => {
    syncTimer = null;
    const cur = store.find('incidents', inc.id);
    if (cur) sosSync.queueIncident(cur, { battery: battery?.level ?? null, network: networkKind() }).catch(() => {});
  }, 5000);
}

/* ───────── effects ───────── */
const result = (stepId, ok, note, state, channel) => dispatch({ type: 'TOOL_RESULT', stepId, ok, note, state, channel }, 'system');

let locTimer = null;
function startLocation(ms) {
  clearInterval(locTimer);
  locTimer = setInterval(async () => {
    const f = await loc.locate({ timeout: 4000 });
    if (getLive()?.phase === 'active') dispatch({ type: 'LOCATION', fix: fixFor(f) }, 'sensor');
  }, ms);
}

async function runEffect(e, inc) {
  switch (e.kind) {
    case 'persist': return; // every apply() is already saved to the store
    case 'haptic':
      if (inc.silent) return;
      haptic(e.pattern === 'started' ? [60, 40, 60] : e.pattern === 'cancelled' ? [20, 30, 20] : e.pattern === 'countdown' ? [200, 100, 200] : [40]);
      return;
    case 'speak': if (!inc.silent) speak(t('areYouOk'), speechLang()); return;
    case 'location-interval': startLocation(e.ms); return;
    case 'stop-all': stopAll(); return;
    case 'run': return runStep(e.step, inc);
    default: return;
  }
}

/** SMS text: GSM-7 first message (≤ 160 chars), local-language line, the live-tracking link when there is one. */
export function smsBody(inc) {
  const s = settings();
  const fix = inc.trail.at(-1) ?? null;
  const trackUrl = inc.trackLinks?.[0]?.url || null;
  const first = buildSosSms({ name: s.name || 'MOTHER001 user', fix, battery: battery?.level ?? null, kind: inc.kind, demo: inc.demo, medical: medicalLine(s.medical), trackUrl });
  const local = buildLocalSms(inc.env.lang, { name: s.name, kind: inc.kind, medical: medicalLine(s.medical) });
  return [first, local].filter(Boolean).join('\n');
}

/** The link a tap opens for a message / call step, or null when the step is simulated or has no number. */
export function hrefFor(step, inc) {
  const a = step.args || {};
  if (a.simulated || !a.to) return null;
  const n = String(a.to).replace(/[^\d+]/g, '');
  if (step.tool === 'call') return `tel:${n}`;
  if (step.tool === 'open_sms_composer') return `sms:${n}?body=${encodeURIComponent(smsBody(inc))}`;
  if (step.tool === 'open_whatsapp') return `https://wa.me/${n.replace(/^\+/, '')}?text=${encodeURIComponent(smsBody(inc))}`;
  return null;
}

const TAP_TOOLS = new Set(['open_sms_composer', 'open_whatsapp', 'call']);
const CHANNEL = { open_sms_composer: 'sms', open_whatsapp: 'data', call: 'call' };

async function runStep(step, inc) {
  const a = step.args || {};
  switch (step.tool) {
    case 'share_location': {
      const f = fixFor(await loc.locate({ timeout: 4000 }));
      dispatch({ type: 'LOCATION', fix: f }, 'sensor');
      const ms = Number(a.intervalMs) || 5000;
      startLocation(ms);
      return result(step.id, true, `${f.demo ? 'Simulated position (demo)' : `±${f.acc ?? '?'} m${f.src === 'last' ? ' (last known)' : ''}`} · every ${Math.round(ms / 1000)} s`);
    }
    case 'record_audio': return startRecording(step.id, inc.id);
    case 'open_sms_composer':
    case 'open_whatsapp':
    case 'call': {
      if (a.simulated) {
        const what = step.tool === 'call' ? `call to ${a.label} simulated — no real call` : step.tool === 'open_whatsapp' ? 'WhatsApp simulated' : 'SMS simulated (set a test number in Settings to send a real one)';
        return result(step.id, true, `Demo: ${what}`, 'simulated', CHANNEL[step.tool]);
      }
      if (!a.to) return result(step.id, false, 'No number for this step', 'skipped');
      // A browser cannot send an SMS or place a call by itself: the step waits for her tap (tapStep below).
      const who = step.tool === 'call' ? (a.label === a.to ? a.to : `${a.to}${inc.demo ? ` (test number instead of ${a.label})` : ''}`) : a.name || a.to;
      return result(step.id, false, step.tool === 'call' ? `Tap Call to ring ${who}` : `Tap Send to open ${step.tool === 'open_whatsapp' ? 'WhatsApp' : 'your SMS app'} for ${who}`, 'pending', CHANNEL[step.tool]);
    }
    case 'notify_backend': {
      if (!sosSync.configured()) return result(step.id, false, 'No server configured', 'skipped');
      await sosSync.queueIncident(store.find('incidents', inc.id) || inc, { battery: battery?.level ?? null, network: networkKind() });
      const links = store.find('incidents', inc.id)?.trackLinks?.length;
      return sosSync.waiting(inc.id)
        ? result(step.id, false, 'Server not reachable — saved in this browser, retrying with backoff', 'queued', 'data')
        : result(step.id, true, `Server has the SOS${links ? ' · live-tracking links ready' : ''}`, 'done', 'data');
    }
    case 'speak_prompt': speak(t('helpOnWay'), speechLang()); return result(step.id, true, 'Voice prompt played');
    case 'show_compass_to_help_point': {
      const fix = inc.trail.at(-1) ?? fixFor(loc.current());
      const { item, dist } = nearest(fix, HELP_POINTS, (p) => Boolean(p.staffed24x7) && p.type !== 'relief');
      return item
        ? result(step.id, true, `Nearest staffed help: ${item.name?.en || item.name}, ${formatDistance(dist)} ${compassPoint(bearing(fix, item))}`)
        : result(step.id, false, 'No staffed help point in the offline pack', 'failed');
    }
    case 'siren': return startSiren(step.id);
    case 'notify_watch':
    case 'relay_ble':
    case 'send_sms':
    default:
      return result(step.id, false, 'Not available in the browser', 'skipped');
  }
}

/** She tapped Send / Call. Opening the composer or dialer is all a browser can confirm. */
export function tapStep(stepId) {
  const inc = current();
  const step = inc?.plan.steps.find((s) => s.id === stepId);
  if (!step || !TAP_TOOLS.has(step.tool)) return;
  const note = step.tool === 'call' ? 'Call screen opened — the browser cannot tell whether it connected' : `${step.tool === 'open_whatsapp' ? 'WhatsApp' : 'SMS app'} opened — delivery is not confirmed`;
  result(stepId, true, note, 'manual', CHANNEL[step.tool]);
}

/* ───────── evidence recording (5 s chunks, each hashed and encrypted at rest) ───────── */
let rec = null;
let stream = null;
async function startRecording(stepId, incId) {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return result(stepId, false, 'Recording is not supported in this browser', 'failed');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
    if (getLive()?.id !== incId) { stream.getTracks().forEach((x) => x.stop()); stream = null; return; }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
    rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const key = await deviceKey();
    rec.ondataavailable = async (e) => {
      if (!e.data?.size) return;
      const buf = await e.data.arrayBuffer();
      const hash = await sha256(buf);
      const { iv, data } = await encryptBytes(key, buf);
      const blobId = `ev_${incId}_${Date.now()}`;
      await store.putBlob(blobId, data);
      store.patch('incidents', incId, (x) => ({ chunks: [...(x.chunks || []), { id: blobId, iv, hash, t: Date.now(), size: e.data.size, type: e.data.type || mime }] }));
      const n = store.find('incidents', incId)?.chunks?.length || 0;
      if (getLive()?.id === incId) result(stepId, true, `${n} chunk${n === 1 ? '' : 's'} saved · SHA-256 hashed · encrypted`);
    };
    rec.start(5000);
    return result(stepId, true, 'Recording · first chunk in 5 s');
  } catch (e) {
    return result(stepId, false, e?.name === 'NotAllowedError' ? 'Microphone blocked — tap retry' : 'Could not start recording', 'failed');
  }
}
/** "Retry" on the status sheet after the microphone was blocked. */
export function retryRecording() {
  const inc = getLive();
  if (inc && !rec) startRecording('record', inc.id);
}

/* ───────── siren (only planned when she enabled it and nothing can be sent) ───────── */
let siren = null;
function startSiren(stepId) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 0.7; depth.gain.value = 350; osc.frequency.value = 900;
    lfo.connect(depth).connect(osc.frequency); osc.connect(ctx.destination);
    osc.start(); lfo.start();
    siren = ctx;
    return result(stepId, true, 'Siren playing');
  } catch { return result(stepId, false, 'Audio is not available', 'failed'); }
}

function stopAll() {
  clearInterval(locTimer); locTimer = null;
  try { if (rec?.state === 'recording') rec.stop(); } catch { /* */ }
  rec = null;
  stream?.getTracks().forEach((x) => x.stop()); stream = null;
  try { siren?.close(); } catch { /* */ } siren = null;
}

/* ───────── start-up: resume after a reload, flush the outbox when back online ───────── */
let started = false;
export function startEngine() {
  if (started) return;
  started = true;
  // records from the pre-coordinator engine have no phase: close them instead of resuming them
  for (const x of store.list('incidents')) if (!x.phase && x.status === 'active') store.patch('incidents', x.id, { status: 'interrupted', endedAt: Date.now() });
  const inc = current();
  if (inc && LIVE.has(inc.phase)) dispatch({ type: 'RESUME' }, 'system');
  else if (inc) store.set('sosActiveId', null);
  let net = networkKind();
  const onNet = () => {
    const now = networkKind();
    if (now !== net) { net = now; dispatch({ type: 'ENV', env: { network: now, signalBars: now === 'none' ? 0 : null } }, 'system'); }
    if (now !== 'none') sosSync.flush().catch(() => {});
  };
  window.addEventListener('online', onNet);
  window.addEventListener('offline', onNet);
  store.subscribe('settings', onNet);
  setInterval(() => { if ((store.get('outbox') || []).length && networkKind() !== 'none') sosSync.flush().catch(() => {}); }, 10_000);
  sosSync.flush().catch(() => {});
}

/* ───────── read helpers for the UI ───────── */
export const ladderInterval = (inc) => intervalMs(Boolean(inc?.env?.fastDemo));
/** Milliseconds until the ladder moves to the next person, or null (acknowledged / at the end). */
export const ladderEta = (inc) => (inc?.ladder ? coreLadderEta(inc.ladder, inc.contacts, Date.now(), ladderInterval(inc)) : null);
export const summary = (inc) => (inc?.timeline ? inc.summary || agent.templateSummary(inc) : inc?.summary || '');
export const openStatus = () => ui.openStatus();
export const notify = (m, type) => ui.notify(m, type);
