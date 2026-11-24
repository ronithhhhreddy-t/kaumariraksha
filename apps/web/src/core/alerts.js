// The SOS engine (guide §5.6). One trigger → many actions: WhatsApp, SMS, 112, recording, live location,
// escalation ladder and an incident summary. Silent mode runs the same steps with no visible change.
// This module has no UI; the emergency UI layer subscribes with onSos()/setUi().
import * as store from './store.js';
import { settings, isDemo, telHref, smsHref, waHref, EMERGENCY } from './settings.js';
import * as loc from './location.js';
import { post, n8nEnabled, extractReply } from './n8n.js';
import { sha256, deviceKey, encryptBytes } from './crypto.js';

let rt = null; // runtime of the active incident: { id, timers[], recorder, stream, ladderTimer }
const listeners = new Set();
let ui = { openStatus: () => {}, notify: () => {} };

export const setUi = (u) => { ui = { ...ui, ...u }; };
export const onSos = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => { const inc = getActive(); listeners.forEach((fn) => { try { fn(inc); } catch (e) { console.error(e); } }); };

export const getActive = () => (rt ? store.find('incidents', rt.id) : null);
export const isActive = () => Boolean(rt);

export const STEPS = [
  { key: 'whatsapp', icon: 'message-circle', label: 'WhatsApp to trusted contacts' },
  { key: 'sms', icon: 'message-square-text', label: 'SMS with live location' },
  { key: 'call', icon: 'phone-call', label: 'Call 112' },
  { key: 'recording', icon: 'mic', label: 'Audio evidence recording' },
  { key: 'location', icon: 'locate-fixed', label: 'Live location every 5 s' },
];

export const contactsInOrder = () => [...store.list('contacts')].sort((a, b) => (a.order || 99) - (b.order || 99));
const ladderInterval = () => (isDemo() && settings().fastDemo ? 20_000 : 120_000);

function patchInc(changes) {
  if (!rt) return null;
  const out = store.patch('incidents', rt.id, changes);
  emit();
  return out;
}
function setStep(key, state, note = '', extra = {}) {
  patchInc((x) => ({ steps: { ...x.steps, [key]: { ...(x.steps?.[key] || {}), state, note, ...extra } } }));
}
export function logEvent(kind, data = {}) {
  if (!rt) return;
  patchInc((x) => ({ events: [...(x.events || []), { t: Date.now(), kind, data }].slice(-400) }));
}

/** ≤140-character SOS text plus a map link. */
export function buildMessage(fix = loc.current(), name = settings().name) {
  const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const ll = `${fix.lat.toFixed(5)},${fix.lng.toFixed(5)}`;
  return `SOS ${name}: I need help now. Loc ${ll} at ${time}. maps.google.com/?q=${ll}`.slice(0, 140);
}

export async function trigger({ source = 'button', silent = false } = {}) {
  if (rt) { if (!silent) ui.openStatus(); return getActive(); }
  const steps = Object.fromEntries(STEPS.map((s) => [s.key, { state: 'working', note: '' }]));
  const inc = store.add('incidents', {
    source, silent, status: 'active', startedAt: Date.now(), steps, trail: [], chunks: [],
    events: [{ t: Date.now(), kind: 'start', data: { source, silent } }],
    ladder: { index: 0, startedAt: Date.now(), ackBy: null, history: [] },
    summary: null, demo: isDemo(), tapReplies: [],
  });
  rt = { id: inc.id, timers: [], recorder: null, stream: null };
  try { navigator.vibrate?.(silent ? 0 : [60, 40, 60]); } catch { /* */ }
  emit();
  if (!silent) ui.openStatus();

  runLocation();
  runRecording();
  runNotify();
  runCall();
  startLadder();
  return getActive();
}

/* ── live location ── */
async function runLocation() {
  const fix = await loc.locate();
  if (!rt) return;
  patchInc((x) => ({ trail: [...x.trail, fix] }));
  setStep('location', 'done', fix.demo ? 'Simulated position (demo)' : `±${fix.acc || '?'} m · updates every 5 s`);
  const iv = setInterval(async () => {
    if (!rt) return;
    const f = await loc.locate({ timeout: 4000 });
    if (!rt) return;
    patchInc((x) => ({ trail: [...x.trail, f].slice(-720) }));
    if (n8nEnabled() && navigator.onLine) post('sos_location', { incidentId: rt.id, location: f });
  }, 5000);
  rt.timers.push(() => clearInterval(iv));
}

/* ── evidence recording (5-second chunks, each hashed and encrypted at rest) ── */
export async function runRecording() {
  if (!rt) return;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    setStep('recording', 'failed', 'Recording is not supported in this browser');
    return;
  }
  setStep('recording', 'working', 'Asking for the microphone…');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
    if (!rt) { stream.getTracks().forEach((t) => t.stop()); return; }
    rt.stream = stream;
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    rt.recorder = rec;
    const incId = rt.id;
    const key = await deviceKey();
    rec.ondataavailable = async (e) => {
      if (!e.data || !e.data.size) return;
      const buf = await e.data.arrayBuffer();
      const hash = await sha256(buf);
      const { iv, data } = await encryptBytes(key, buf);
      const blobId = `ev_${incId}_${Date.now()}`;
      await store.putBlob(blobId, data);
      const chunk = { id: blobId, iv, hash, t: Date.now(), size: e.data.size, type: e.data.type || mime };
      store.patch('incidents', incId, (x) => ({ chunks: [...(x.chunks || []), chunk] }));
      const n = store.find('incidents', incId)?.chunks?.length || 0;
      if (rt?.id === incId) setStep('recording', 'done', `${n} chunk${n === 1 ? '' : 's'} saved · SHA-256 hashed`);
      else emit();
    };
    rec.start(5000);
    setStep('recording', 'done', 'Recording · first chunk in 5 s');
  } catch (e) {
    setStep('recording', 'failed', e?.name === 'NotAllowedError' ? 'Microphone blocked — tap retry' : 'Could not start recording');
  }
}

/* ── WhatsApp + SMS ── */
async function runNotify() {
  const contacts = contactsInOrder();
  const demo = isDemo();
  await new Promise((r) => setTimeout(r, 600));
  if (!rt) return;
  const fix = getActive()?.trail?.at(-1) || loc.current();
  const msg = buildMessage(fix);
  patchInc({ message: msg });

  if (!navigator.onLine || settings().offlineSim) {
    store.add('smsQueue', { body: msg, to: contacts.map((c) => c.phone), incidentId: rt.id, tries: 0, status: 'queued' });
    setStep('sms', 'queued', 'No signal — queued, retrying every 30 s');
    setStep('whatsapp', 'failed', 'No internet — SMS queued instead');
    logEvent('sms_queued');
    return;
  }

  if (n8nEnabled()) {
    const r = await post('emergency', { emergencyType: 'sos', incidentId: rt?.id, message: msg, location: fix, contacts: contacts.map((c) => ({ name: c.name, phone: c.phone, whatsapp: c.whatsapp, order: c.order })) });
    if (!rt) return;
    if (r) {
      setStep('whatsapp', 'done', demo ? 'Server workflow ran (demo flag set)' : `Sent to ${contacts.filter((c) => c.whatsapp).length} contacts`);
      setStep('sms', 'done', demo ? 'Server workflow ran (demo flag set)' : `Sent to ${contacts.length} contacts`);
      logEvent('dispatched', { via: 'n8n' });
      return;
    }
  }

  if (demo) {
    const test = settings().demoPhone;
    await new Promise((r) => setTimeout(r, 700));
    if (!rt) return;
    setStep('whatsapp', test ? 'manual' : 'done', test ? 'Tap to send to your test number' : `Demo: would reach ${contacts.length} contacts`, { href: waHref(contacts[0]?.phone || '', msg) });
    await new Promise((r) => setTimeout(r, 600));
    if (!rt) return;
    setStep('sms', test ? 'manual' : 'done', test ? 'Tap to send to your test number' : 'Demo: SMS simulated', { href: smsHref(contacts[0]?.phone || '', msg) });
    logEvent('dispatched', { via: 'demo' });
    return;
  }
  // Real mode without a server: the phone must send (browsers cannot send silently)
  const first = contacts.find((c) => c.whatsapp) || contacts[0];
  setStep('whatsapp', 'manual', first ? `Tap to send to ${first.name}` : 'Add a trusted contact first', { href: first ? waHref(first.phone, msg) : null });
  const nums = contacts.map((c) => String(c.phone).replace(/[^\d+]/g, '')).join(',');
  setStep('sms', 'manual', 'Tap to send to all contacts', { href: nums ? `sms:${nums}?body=${encodeURIComponent(msg)}` : null });
}

/* ── 112 ── */
async function runCall() {
  await new Promise((r) => setTimeout(r, 900));
  if (!rt) return;
  const href = telHref(EMERGENCY.police);
  if (isDemo()) {
    if (href) setStep('call', 'manual', 'Tap to call your test number (not 112)', { href });
    else setStep('call', 'done', 'Demo: 112 call simulated — no real call');
  } else {
    setStep('call', 'manual', 'Tap to call 112 now', { href });
  }
}

/* ── escalation ladder: contact 1 → wait → contact 2 → … → 112 ── */
function startLadder() {
  const step = () => {
    const inc = getActive();
    if (!inc || inc.ladder.ackBy) return;
    const contacts = contactsInOrder();
    const next = inc.ladder.index + 1;
    if (next > contacts.length) return; // already at 112
    patchInc((x) => ({ ladder: { ...x.ladder, index: next, at: Date.now(), history: [...(x.ladder.history || []), { index: next, t: Date.now() }] } }));
    logEvent('escalate', { to: next < contacts.length ? contacts[next]?.name : '112' });
    ui.notify?.(next < contacts.length ? `No answer — alerting ${contacts[next]?.name}` : 'No answer — escalating to 112', 'warn');
    if (next < contacts.length) rt.ladderTimer = setTimeout(step, ladderInterval());
  };
  rt.ladderTimer = setTimeout(step, ladderInterval());
  rt.timers.push(() => clearTimeout(rt?.ladderTimer));
}

/** A contact tapped "I'm on it" (from n8n/Supabase in production; a demo button here). */
export function acknowledge(contactName) {
  if (!rt) return;
  clearTimeout(rt.ladderTimer);
  patchInc((x) => ({ ladder: { ...x.ladder, ackBy: contactName, ackAt: Date.now() } }));
  logEvent('ack', { by: contactName });
}

export const ladderEta = () => {
  const inc = getActive();
  if (!inc || inc.ladder.ackBy) return null;
  const at = inc.ladder.history?.at(-1)?.t || inc.startedAt;
  return Math.max(0, at + ladderInterval() - Date.now());
};

/* ── silent tap replies ── */
export function addTapReply(question, answer) {
  patchInc((x) => ({ tapReplies: [...(x.tapReplies || []), { q: question, a: answer, t: Date.now() }] }));
  logEvent('tap_reply', { q: question, a: answer });
}

/* ── cancel / resolve ── */
/** Returns {ok, duress}. Duress PIN looks like a cancel but SOS continues silently. */
export async function cancel(pin) {
  if (!rt) return { ok: true };
  const pins = settings().pins;
  if (pins?.real) {
    const { verifyPin } = await import('./vault-key.js');
    const r = await verifyPin(pin);
    if (r === 'duress') {
      patchInc({ silent: true, duressAt: Date.now() });
      logEvent('duress_cancel');
      return { ok: true, duress: true };
    }
    if (r !== 'real') return { ok: false, locked: r === 'locked' };
  }
  finish('cancelled');
  return { ok: true };
}

export function finish(status = 'resolved') {
  if (!rt) return;
  const id = rt.id;
  try { if (rt.recorder?.state === 'recording') rt.recorder.stop(); } catch { /* */ }
  rt.stream?.getTracks().forEach((t) => t.stop());
  rt.timers.forEach((fn) => fn());
  store.patch('incidents', id, (x) => ({ status, endedAt: Date.now(), summary: x.summary || localSummary({ ...x, status }) }));
  rt = null;
  emit();
  summarise(id);
}

/* ── incident summary for responders (guide §7.5) ── */
export function localSummary(inc) {
  const s = settings();
  const fix = inc.trail?.at(-1);
  const contacts = contactsInOrder();
  const ackBy = inc.ladder?.ackBy;
  const lines = [
    `Who: ${s.name}${s.medical?.blood ? ` (blood group ${s.medical.blood})` : ''}`,
    `Where: ${fix ? `${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)}${fix.demo ? ' (simulated)' : ''}` : 'unknown'}`,
    `When: ${new Date(inc.startedAt).toLocaleString('en-IN')}`,
    `What was detected: SOS via ${inc.source}${inc.events?.some((e) => e.kind === 'sound') ? ', distress sound' : ''}`,
    `Route: ${inc.trail?.length > 1 ? `${inc.trail.length} location fixes recorded` : 'unknown'}`,
    `Last check-in: ${inc.events?.filter((e) => e.kind === 'checkin_ok').at(-1) ? new Date(inc.events.filter((e) => e.kind === 'checkin_ok').at(-1).t).toLocaleTimeString('en-IN') : 'unknown'}`,
    `Shared with: ${contacts.slice(0, (inc.ladder?.index || 0) + 1).map((c) => c.name).join(', ') || 'unknown'}${ackBy ? ` · acknowledged by ${ackBy}` : ''}`,
  ];
  if (inc.tapReplies?.length) lines.push(`Silent answers: ${inc.tapReplies.map((r) => `${r.q} → ${r.a}`).join('; ')}`);
  return lines.join('\n');
}

async function summarise(id) {
  const inc = store.find('incidents', id);
  if (!inc || !n8nEnabled()) return;
  const r = await post('incident_summary', {
    incidentId: id,
    instructions: 'Write a factual incident summary for emergency responders in <=8 short lines. Fields: Who, Where (place name + lat/long), When, What was detected, Route, Last check-in, Shared with. Use only the data given. If a field is unknown write "unknown". No guesses, no advice.',
    data: { startedAt: inc.startedAt, source: inc.source, trail: inc.trail.slice(-20), events: inc.events.slice(-40), tapReplies: inc.tapReplies },
  });
  const text = extractReply(r);
  if (text) store.patch('incidents', id, { summary: text, summaryBy: 'server' });
}

/* ── SMS queue retries (zero-signal layer 3) ── */
export function startSmsRetry() {
  const attempt = () => {
    const q = store.list('smsQueue').filter((m) => m.status === 'queued');
    if (!q.length || !navigator.onLine || settings().offlineSim) return;
    const via = isDemo() ? 'demo' : n8nEnabled() ? 'server' : null;
    for (const m of q) {
      // Without a server, a browser cannot send SMS by itself: mark it ready so the user can tap to send.
      if (!via) { store.patch('smsQueue', m.id, { status: 'ready', tries: (m.tries || 0) + 1 }); continue; }
      store.patch('smsQueue', m.id, { status: 'sent', sentAt: Date.now(), tries: (m.tries || 0) + 1, via });
      if (via === 'server') post('emergency', { emergencyType: 'sms_retry', message: m.body, incidentId: m.incidentId });
    }
    const inc = getActive();
    if (!via) {
      if (inc?.steps?.sms?.state === 'queued') setStep('sms', 'manual', 'Signal back — tap to send the queued SMS', { href: `sms:?body=${encodeURIComponent(q[0].body)}` });
      ui.notify?.('Signal is back — tap to send the queued SOS SMS', 'warn');
      return;
    }
    if (inc?.steps?.sms?.state === 'queued') setStep('sms', 'done', 'Signal back — queued SMS sent');
    ui.notify?.(`${q.length} queued SOS message${q.length > 1 ? 's' : ''} sent`, 'ok');
  };
  window.addEventListener('online', attempt);
  const iv = setInterval(() => {
    store.list('smsQueue').filter((m) => m.status === 'queued').forEach((m) => store.patch('smsQueue', m.id, { tries: (m.tries || 0) + 1, lastTry: Date.now() }));
    attempt();
  }, 30_000);
  return () => { window.removeEventListener('online', attempt); clearInterval(iv); };
}

/** After a reload or crash: resume an SOS that is still active (recent), close stale ones. */
export function resumeIfActive() {
  const now = Date.now();
  for (const inc of store.list('incidents')) {
    if (inc.status !== 'active') continue;
    if (!rt && now - inc.startedAt < 2 * 3600_000) {
      rt = { id: inc.id, timers: [], recorder: null, stream: null };
      logEvent('resumed');
      runLocation();
      runRecording();
      startLadder();
      emit();
    } else if (!rt || rt.id !== inc.id) {
      store.patch('incidents', inc.id, { status: 'interrupted', endedAt: now });
    }
  }
}
