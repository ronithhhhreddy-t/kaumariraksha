// SOS runtime on the iPhone. The Raksha coordinator (packages/core/agent) decides WHAT happens; this file
// performs each effect with iOS APIs and reports the result back as a TOOL_RESULT event:
//   share_location → expo-location · record_audio → expo-audio (15 s encrypted, hashed chunks)
//   open_sms_composer → Messages composer (iOS can't send SMS silently: one tap) · call → tel: (one tap)
//   notify_backend → optional Supabase edge function (9 s timeout) · notify_watch → WatchConnectivity
//   speak_prompt → pre-recorded clips · siren · compass to the nearest staffed help point
// State is saved after every step, so an SOS survives an app kill (RESUME on next launch).
import { Linking, AppState as RNAppState } from 'react-native';
import * as SMS from 'expo-sms';
import * as Haptics from 'expo-haptics';
import * as Battery from 'expo-battery';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';
import { File, Paths } from 'expo-file-system';
import { createAudioPlayer, setAudioModeAsync, type AudioRecorder, type AudioPlayer } from 'expo-audio';
import { agent, buildSosSms, buildLocalSms, medicalLine, nearest, bearing, haversine, compassPoint, formatDistance, crypto as C, data, type Fix } from '@mother/core';
import { getState, update, uid, type AppState } from '../state/store';
import { currentFix, watchFixes } from '../platform/location';
import { watch } from '../../modules/mother-native';

type Listener = (inc: agent.Incident | null) => void;
const listeners = new Set<Listener>();
export const onIncident = (fn: Listener) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

let ticker: ReturnType<typeof setInterval> | null = null;
let stopLoc: (() => void) | null = null;
let recorder: AudioRecorder | null = null;
let chunkTimer: ReturnType<typeof setInterval> | null = null;
let siren: AudioPlayer | null = null;
let netState: Network.NetworkState | null = null;
let battery: number | null = null;
let seenWatchIds = new Set<string>();

/** The root component hands over its expo-audio recorder (expo-audio only exposes recorders as a hook). */
export function registerRecorder(r: AudioRecorder | null) { recorder = r; }

const CLIPS: Record<string, Record<string, number>> = {
  'are-you-ok': { en: require('../../assets/voice/are-you-ok-en.m4a'), te: require('../../assets/voice/are-you-ok-te.m4a'), hi: require('../../assets/voice/are-you-ok-hi.m4a') },
  'help-called': { en: require('../../assets/voice/help-called-en.m4a'), te: require('../../assets/voice/help-called-te.m4a'), hi: require('../../assets/voice/help-called-hi.m4a') },
  'sending-location': { en: require('../../assets/voice/sending-location-en.m4a'), te: require('../../assets/voice/sending-location-te.m4a'), hi: require('../../assets/voice/sending-location-hi.m4a') },
};
export function playPrompt(prompt: keyof typeof CLIPS, lang: string) {
  try { const p = createAudioPlayer(CLIPS[prompt][lang] ?? CLIPS[prompt].en); p.play(); setTimeout(() => p.remove(), 8000); } catch { /* no audio */ }
}

function networkKind(): agent.Network {
  const n = netState;
  if (!n) return 'unknown';
  if (!n.isConnected || n.isInternetReachable === false) return 'none';
  if (n.type === Network.NetworkStateType.WIFI) return 'wifi';
  if (n.type === Network.NetworkStateType.CELLULAR) return '4g';
  return 'unknown';
}

export function envNow(s: AppState = getState()): agent.Env {
  const w = watch.state();
  const infant = s.children.some((c) => Date.now() - new Date(c.dob).getTime() < 365 * 86400_000);
  return {
    platform: 'ios', network: networkKind(), signalBars: netState?.isConnected ? 3 : 0, battery, backend: Boolean(s.settings.backendUrl),
    demo: s.settings.demo, fastDemo: s.settings.fastDemo, demoPhone: s.settings.demoPhone, canAutoSms: false, canAutoCall: false, bleRelay: false,
    watchReachable: Boolean(w.reachable), callTarget: s.settings.callTarget, siren: s.settings.siren, lang: s.profile.sosLang || s.settings.lang,
    pregnantOrInfant: s.medical.pregnant || infant,
  };
}

/* ───────── triggers ───────── */
export async function trigger(source: agent.TriggerSource, opts: { silent?: boolean; kind?: agent.IncidentKind; fix?: Fix | null; origin?: agent.Origin } = {}) {
  const s = getState();
  const cur = s.incident;
  if (cur && ['countdown', 'checkin', 'active'].includes(cur.phase)) {
    dispatch({ type: 'TRIGGER', source, silent: opts.silent }, opts.origin ?? 'user');
    return cur.id;
  }
  const fix = opts.fix ?? (await currentFix(3000));
  const r = agent.createIncident({ id: uid('inc_'), at: Date.now(), source, silent: opts.silent, kind: opts.kind, env: envNow(s), contacts: s.contacts, profile: { name: s.profile.name || 'MOTHER001 user', medical: medicalLine(s.medical) }, fix });
  if (source === 'duress-pin') update(() => ({ duressLock: true }), { now: true });
  apply(r);
  return r.incident.id;
}

export function startCheckin(question: string, onTimeout: agent.CheckIn['onTimeout'], reason: string, kind: agent.IncidentKind = 'safety', source: agent.TriggerSource = 'fall') {
  const s = getState();
  if (s.incident && ['countdown', 'checkin', 'active'].includes(s.incident.phase)) return;
  const r = agent.createCheckin({ id: uid('chk_'), at: Date.now(), source, kind, env: envNow(s), contacts: s.contacts, profile: { name: s.profile.name }, question, onTimeout, reason });
  apply(r);
  watch.send({ type: 'checkin.ask', id: r.incident.id, question, timeout: 30 });
}

export function dispatch(e: agent.AgentEvent, origin: agent.Origin = 'user') {
  const inc = getState().incident;
  if (!inc) return;
  apply(agent.reduce(inc, { ...e, at: Date.now(), origin } as agent.Event));
}

let lastLogged = '';
let lastVisible = '';
function apply(r: agent.Reduced) {
  const inc = r.incident;
  // one system-log line per state change (no personal data): lets testers follow a silent SOS
  const sig = `${inc.id} ${inc.phase} silent=${inc.silent} displayCancelled=${inc.displayCancelled} steps=${Object.keys(inc.steps).length} source=${inc.source}`;
  if (sig !== lastLogged) { lastLogged = sig; console.log(`[mother-sos] ${sig}`); }
  const done = ['resolved', 'cancelled', 'dismissed'].includes(inc.phase);
  update((s) => ({ incident: inc, history: done ? [inc, ...s.history.filter((h) => h.id !== inc.id)].slice(0, 50) : s.history, duressLock: done && inc.phase === 'resolved' ? false : s.duressLock }), { now: true });
  if (done) setTimeout(() => { if (getState().incident?.id === inc.id) update(() => ({ incident: null })); }, 2500);
  for (const e of r.effects) runEffect(e, inc).catch((err) => console.warn('effect failed', e.kind, err));
  ensureTicker(inc);
  listeners.forEach((fn) => fn(inc));
  const visible = `${inc.id}|${inc.phase}|${inc.silent}|${inc.displayCancelled}|${inc.timeline.length}`;
  if (visible !== lastVisible) { lastVisible = visible; pushStatusToWatch(inc); }
}

function ensureTicker(inc: agent.Incident) {
  const live = ['countdown', 'checkin', 'active'].includes(inc.phase);
  if (live && !ticker) ticker = setInterval(() => dispatch({ type: 'TICK' }, 'system'), 1000);
  if (!live && ticker) { clearInterval(ticker); ticker = null; }
}

/* ───────── effects ───────── */
const result = (stepId: string, ok: boolean, note: string, state?: agent.StepState, channel?: agent.Channel) => dispatch({ type: 'TOOL_RESULT', stepId, ok, note, state, channel }, 'system');

async function runEffect(e: agent.Effect, inc: agent.Incident) {
  switch (e.kind) {
    case 'persist': return;
    case 'haptic':
      if (inc.silent || getState().settings.hapticOnly === undefined) return;
      if (e.pattern === 'started') await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      else if (e.pattern === 'cancelled') await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      else await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      return;
    case 'speak': if (!inc.silent) playPrompt(e.prompt, inc.env.lang); return;
    case 'location-interval':
      stopLoc?.();
      stopLoc = await watchFixes(e.ms, (f) => dispatch({ type: 'LOCATION', fix: f }, 'sensor'));
      return;
    case 'stop-all': stopAll(); return;
    case 'run': return runStep(e.step, inc);
  }
}

function smsBody(inc: agent.Incident, extra?: string) {
  const s = getState();
  const fix = inc.trail.at(-1) ?? null;
  const first = buildSosSms({ name: s.profile.name || 'MOTHER001 user', fix, battery, kind: inc.kind, demo: inc.demo, medical: medicalLine(s.medical) });
  const local = buildLocalSms(inc.env.lang, { name: s.profile.name, kind: inc.kind, medical: medicalLine(s.medical) });
  return [first, local, extra].filter(Boolean).join('\n');
}

async function runStep(step: agent.PlanStep, inc: agent.Incident) {
  const a = step.args as Record<string, string | boolean | number | null>;
  switch (step.tool) {
    case 'share_location': {
      const fix = await currentFix(4000);
      dispatch({ type: 'LOCATION', fix }, 'sensor');
      stopLoc?.();
      stopLoc = await watchFixes(Number(a.intervalMs) || 5000, (f) => dispatch({ type: 'LOCATION', fix: f }, 'sensor'));
      return result(step.id, true, `${fix.demo ? 'Simulated position (demo)' : `±${fix.acc ?? '?'} m${fix.src === 'last' ? ' (last known)' : ''}`} · every ${Math.round((Number(a.intervalMs) || 5000) / 1000)} s`);
    }
    case 'record_audio': return startRecording(step.id, inc.id);
    case 'open_sms_composer': {
      if (a.simulated) return result(step.id, true, 'Demo: SMS simulated (set a test number in Settings to send a real one)', 'simulated', 'sms');
      if (!(await SMS.isAvailableAsync())) {
        queueSms(String(a.to), smsBody(inc), inc.id);
        return result(step.id, false, 'SMS is not available on this device (simulator / no SIM) — queued', 'queued', 'sms');
      }
      const r = await SMS.sendSMSAsync([String(a.to)], smsBody(inc));
      return result(step.id, r.result !== 'cancelled', r.result === 'sent' ? 'Sent from Messages' : r.result === 'cancelled' ? 'Composer closed — tap to send again' : 'Composer opened', r.result === 'cancelled' ? 'manual' : 'done', 'sms');
    }
    case 'open_whatsapp': {
      if (a.simulated) return result(step.id, true, 'Demo: WhatsApp simulated', 'simulated', 'data');
      const url = `whatsapp://send?phone=${String(a.to).replace(/[^\d]/g, '')}&text=${encodeURIComponent(smsBody(inc))}`;
      if (await Linking.canOpenURL(url)) { await Linking.openURL(url); return result(step.id, true, 'Opened WhatsApp — tap send', 'manual', 'data'); }
      return result(step.id, false, 'WhatsApp is not installed', 'skipped');
    }
    case 'call': {
      if (a.simulated) return result(step.id, true, `Demo: call to ${a.label} simulated — no real call`, 'simulated', 'call');
      const url = `tel:${String(a.to).replace(/[^\d+]/g, '')}`;
      if (await Linking.canOpenURL(url)) { await Linking.openURL(url); return result(step.id, true, `Calling ${a.label === a.to ? a.to : `${a.to} (instead of ${a.label})`}`, 'done', 'call'); }
      return result(step.id, false, 'Calls are not available on this device (simulator) — retrying', 'failed', 'call');
    }
    case 'notify_backend': {
      const base = getState().settings.backendUrl;
      if (!base) return result(step.id, false, 'No server configured', 'skipped');
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), Number(a.timeoutMs) || 9000);
      try {
        const body = a.lite ? { id: inc.id, k: inc.kind, f: inc.trail.at(-1), b: battery, d: inc.demo } : { incidentId: inc.id, kind: inc.kind, source: inc.source, silent: inc.silent, trail: inc.trail.slice(-5), battery, demo: inc.demo, message: smsBody(inc), contacts: getState().contacts.map((c) => ({ name: c.name, phone: c.phone, order: c.order })) };
        const res = await fetch(`${base.replace(/\/$/, '')}/functions/v1/sos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
        return result(step.id, res.ok, res.ok ? 'Server notified: live-tracking link sent, escalation running on the server' : `Server error ${res.status}`, res.ok ? 'done' : 'failed', 'data');
      } catch { return result(step.id, false, 'Server not reachable (9 s timeout)', 'failed', 'data'); } finally { clearTimeout(tm); }
    }
    case 'notify_watch': {
      const r = await watch.send(statusMessage(inc));
      return result(step.id, r === 'sent' || r === 'queued', r === 'sent' ? 'Apple Watch shows the steps' : r === 'queued' ? 'Apple Watch will update when it connects' : 'No Apple Watch app', r === 'sent' ? 'done' : r === 'queued' ? 'queued' : 'skipped', 'watch');
    }
    case 'speak_prompt': playPrompt(String(a.prompt) as 'help-called', String(a.lang)); return result(step.id, true, 'Voice prompt played');
    case 'show_compass_to_help_point': {
      const fix = inc.trail.at(-1) ?? (await currentFix(2000));
      const { item, dist } = nearest(fix, data.HELP_POINTS as never[], (p: { staffed24x7?: boolean; type?: string }) => Boolean(p.staffed24x7) && p.type !== 'relief');
      const hp = item as unknown as { lat: number; lng: number; name: { en: string } } | null;
      return result(step.id, Boolean(hp), hp ? `Nearest staffed help: ${hp.name.en}, ${formatDistance(dist)} ${compassPoint(bearing(fix, hp))} (offline compass on the SOS sheet)` : 'No staffed help point in the offline pack', hp ? 'done' : 'failed');
    }
    case 'siren': {
      await setAudioModeAsync({ playsInSilentMode: true });
      siren = createAudioPlayer(require('../../assets/voice/siren.m4a'));
      siren.loop = true; siren.volume = 1; siren.play();
      return result(step.id, true, 'Siren playing');
    }
    case 'relay_ble':
    case 'send_sms':
      return result(step.id, false, 'Android only — not available on iPhone', 'skipped');
  }
}

function queueSms(to: string, body: string, incidentId: string) {
  update((s) => ({ smsQueue: [...s.smsQueue, { id: uid('sms_'), to, body, tries: 0, status: 'queued', incidentId }] }), { now: true });
}

/* ───────── evidence recording: 15 s chunks, SHA-256 + AES-GCM, kept in the vault ───────── */
async function startRecording(stepId: string, incidentId: string) {
  if (!recorder) return result(stepId, false, 'Recorder not ready', 'failed');
  try {
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    let n = 0;
    chunkTimer = setInterval(async () => {
      if (!recorder) return;
      await saveChunk(incidentId);
      await recorder.prepareToRecordAsync();
      recorder.record();
      n++;
      result(stepId, true, `${n} chunk${n === 1 ? '' : 's'} saved · SHA-256 hashed · encrypted`);
    }, 15_000);
    return result(stepId, true, 'Recording · first chunk in 15 s');
  } catch (e) {
    return result(stepId, false, `Microphone not available (${String((e as Error).message || e).slice(0, 60)})`, 'failed');
  }
}

async function saveChunk(incidentId: string) {
  if (!recorder) return;
  await recorder.stop();
  const uri = recorder.uri;
  if (!uri) return;
  try {
    const src = new File(uri);
    const bytes = src.bytesSync();
    const sha = C.sha256Hex(bytes);
    const keyB64 = await deviceKeyForEvidence();
    const { iv, ct } = C.encryptBytes(keyB64, bytes);
    const out = new File(Paths.document, `ev_${incidentId}_${Date.now()}.enc`);
    out.write(ct);
    src.delete();
    const fix = getState().incident?.trail.at(-1);
    update((s) => ({ vault: [{ id: uid('v_'), kind: 'recording', title: `SOS audio ${new Date().toLocaleTimeString('en-IN')}`, createdAt: Date.now(), sha256: sha, enc: { v: 1, iv, ct: '' }, file: out.uri, lat: fix?.lat, lng: fix?.lng, incidentId }, ...s.vault] }), { now: true });
  } catch (e) { console.warn('chunk save failed', e); }
}

let evKey: Uint8Array | null = null;
async function deviceKeyForEvidence(): Promise<Uint8Array> {
  if (evKey) return evKey;
  const SecureStore = await import('expo-secure-store');
  let k = await SecureStore.getItemAsync('mother.evidenceKey');
  if (!k) { k = C.b64.from(C.randomBytes(32)); await SecureStore.setItemAsync('mother.evidenceKey', k, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }); }
  evKey = C.b64.to(k);
  return evKey;
}

function stopAll() {
  stopLoc?.(); stopLoc = null;
  if (chunkTimer) { clearInterval(chunkTimer); chunkTimer = null; }
  const id = getState().incident?.id;
  if (recorder?.isRecording && id) saveChunk(id).catch(() => {});
  try { siren?.pause(); siren?.remove(); } catch { /* */ } siren = null;
}

/* ───────── Apple Watch bridge ───────── */
export function statusMessage(inc: agent.Incident) {
  return {
    type: 'sos.status', id: inc.id, phase: inc.phase, kind: inc.kind, silent: inc.silent, displayCancelled: inc.displayCancelled, startedAt: inc.startedAt, via: 'phone',
    steps: watchSteps(inc.timeline).map(([key, e]) => ({ id: `${inc.id}:${key}`, text: e.text, state: e.kind === 'ok' ? 'done' : e.kind === 'bad' ? 'failed' : e.kind === 'warn' ? 'queued' : 'info', t: e.t })),
  };
}
/** Latest line per action ("record audio — done: 5 chunks" replaces "… 4 chunks"), most recent last, max 10. */
export function watchSteps(timeline: agent.Incident['timeline']) {
  const latest = new Map<string, agent.Incident['timeline'][number]>();
  for (const e of timeline) {
    if (e.kind === 'plan') continue;
    const key = e.text.split(' — ')[0];
    latest.delete(key);
    latest.set(key, e);
  }
  return [...latest.entries()].slice(-10);
}
// At most one push per 800 ms, but ALWAYS a trailing push, so the watch ends on the latest state.
let lastPush = 0;
let trailing: ReturnType<typeof setTimeout> | null = null;
function pushStatusToWatch(inc: agent.Incident) {
  const wait = 800 - (Date.now() - lastPush);
  if (wait > 0 && inc.phase === 'active') {
    if (!trailing) trailing = setTimeout(() => { trailing = null; const cur = getState().incident; if (cur) pushStatusToWatch(cur); }, wait);
    return;
  }
  lastPush = Date.now();
  watch.send(statusMessage(inc)).catch(() => {});
}

export function handleWatchMessage(m: Record<string, unknown>) {
  const id = String(m.id ?? '');
  if (id && seenWatchIds.has(id)) return; // the same SOS can arrive live AND queued: never two incidents
  if (id) { seenWatchIds.add(id); if (seenWatchIds.size > 500) seenWatchIds = new Set([...seenWatchIds].slice(-200)); }
  const loc = m.location as { lat: number; lng: number; acc?: number } | undefined;
  switch (m.type) {
    case 'sos.trigger':
      trigger((m.silent ? 'watch-silent' : (m.source as agent.TriggerSource)) || 'watch', { silent: Boolean(m.silent), kind: m.kind === 'medical' ? 'medical' : 'safety', fix: loc ? { ...loc, src: 'watch', t: Date.now() } : null, origin: 'watch' });
      break;
    case 'sos.cancel': dispatch({ type: 'CANCEL', pin: m.pinType === 'duress' ? 'duress' : 'real' }, 'watch'); break;
    case 'status.request': {
      const cur = getState().incident;
      if (cur && ['countdown', 'checkin', 'active'].includes(cur.phase)) { lastPush = Date.now(); watch.send(statusMessage(cur)).catch(() => {}); }
      break;
    }
    case 'checkin.reply': dispatch({ type: 'CHECKIN_REPLY', answer: m.answer === 'help' ? 'help' : 'ok' }, 'watch'); break;
    default: break;
  }
}

/** Latest state for the watch (application context): names, settings, PIN HASH records, medical card. */
export function pushWatchContext() {
  const s = getState();
  const readiness = readinessScore(s).score;
  watch.updateContext({
    name: s.profile.name || 'Sravani', language: s.settings.lang, readiness,
    contacts: s.contacts.sort((a, b) => a.order - b.order).map((c) => ({ name: c.name, relation: c.relation ?? null, ...(s.settings.watch.directCalling ? { phone: c.phone } : {}) })),
    disguise: s.settings.disguise === 'none' ? null : s.settings.disguise, demoMode: s.settings.demo, demoPhone: s.settings.demoPhone,
    pinReal: s.pins.real, pinDuress: s.pins.duress,
    medical: { blood: s.medical.blood, conditions: s.medical.conditions, allergies: s.medical.allergies, medicines: s.medical.medicines, pregnant: s.medical.pregnant, weeks: pregnancyWeek(s.medical.dueDate) },
    settings: { hapticOnly: s.settings.hapticOnly, siren: s.settings.siren, triggers: { hold: true, silent: true, complication: true, fall: s.settings.triggers.fall, checkin: true, walk: true, kws: s.settings.watch.kws }, sessionLimitH: s.settings.watch.sessionLimitH, directCalling: s.settings.watch.directCalling, complicationDetail: s.settings.watch.complicationDetail },
    backendUrl: s.settings.backendUrl || null, hrBaseline: s.profile.hrBaseline, pregnancyWeek: pregnancyWeek(s.medical.dueDate), nextReminder: null,
  });
}

export function pregnancyWeek(due: string): number | null {
  if (!due) return null;
  const d = new Date(due + 'T00:00:00').getTime();
  if (!Number.isFinite(d)) return null;
  const w = 40 - Math.ceil((d - Date.now()) / (7 * 86400_000));
  return w >= 1 && w <= 42 ? w : null;
}

/** How ready she is for an emergency (dashboard ring + watch dot). */
export function readinessScore(s: AppState) {
  const items = [
    { key: 'contacts', ok: s.contacts.length >= 1, w: 3, label: 'Trusted contact' },
    { key: 'contacts2', ok: s.contacts.length >= 2, w: 1, label: 'Second contact' },
    { key: 'pins', ok: Boolean(s.pins.real && s.pins.duress), w: 3, label: 'Normal + SOS PIN' },
    { key: 'medical', ok: Boolean(s.medical.blood), w: 1, label: 'Medical ID' },
    { key: 'name', ok: Boolean(s.profile.name), w: 1, label: 'Your name' },
    { key: 'drill', ok: s.history.some((h) => h.source === 'drill'), w: 1, label: 'Practice drill' },
  ];
  const total = items.reduce((a, b) => a + b.w, 0);
  return { score: items.filter((i) => i.ok).reduce((a, b) => a + b.w, 0) / total, items };
}

/* ───────── start-up: listeners, resume after kill ───────── */
let started = false;
export async function startEngine() {
  if (started) return;
  started = true;
  try { netState = await Network.getNetworkStateAsync(); } catch { /* */ }
  Network.addNetworkStateListener((n) => {
    const before = networkKind();
    netState = n;
    const after = networkKind();
    if (before !== after) dispatch({ type: 'ENV', env: { network: after, signalBars: n.isConnected ? 3 : 0 } }, 'system');
  });
  // -1 means unknown (e.g. the simulator): treat it as unknown, not as an empty battery
  try { const b = await Battery.getBatteryLevelAsync(); battery = b >= 0 ? b : null; } catch { /* */ }
  Battery.addBatteryLevelListener(({ batteryLevel }) => {
    if (batteryLevel < 0) return;
    const prev = battery;
    battery = batteryLevel;
    if (prev != null && Math.round(prev * 100) !== Math.round(batteryLevel * 100)) dispatch({ type: 'ENV', env: { battery: batteryLevel } }, 'system');
    if (prev != null && prev > 0.05 && batteryLevel <= 0.05) lastGasp();
  });
  for (const m of watch.drain()) handleWatchMessage(m);
  watch.onMessage((m) => handleWatchMessage(m));
  watch.onState(() => pushWatchContext());
  pushWatchContext();
  const inc = getState().incident;
  if (inc && ['countdown', 'checkin', 'active'].includes(inc.phase)) dispatch({ type: 'RESUME' }, 'system');
  RNAppState.addEventListener('change', (st) => { if (st === 'active') { for (const m of watch.drain()) handleWatchMessage(m); } });
}

/** Battery ≤ 5 %: tell contacts where she was (iOS: a notification to tap, or the server when configured). */
async function lastGasp() {
  const s = getState();
  if (!s.contacts.length) return;
  const fix = await currentFix(3000);
  const body = buildSosSms({ name: s.profile.name, fix, battery, demo: s.settings.demo }).replace(/^(\[DEMO\] )?SOS/, '$1Battery 5%');
  if (s.settings.backendUrl) fetch(`${s.settings.backendUrl}/functions/v1/sos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'last-gasp', message: body, demo: s.settings.demo }) }).catch(() => {});
  await Notifications.scheduleNotificationAsync({ content: { title: 'MOTHER:001 · battery 5%', body: 'Tap to send your last location to your trusted contacts.', data: { lastGasp: body } }, trigger: null });
}

export function haversineM(a: Fix, b: Fix) { return haversine(a, b); }
