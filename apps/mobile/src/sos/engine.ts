// SOS runtime on the phone. The Raksha coordinator (packages/core/agent) decides WHAT happens; this file
// performs each effect with the phone's own APIs and reports the result back as a TOOL_RESULT event:
//   share_location → expo-location · record_audio → expo-audio (15 s encrypted, hashed chunks)
//   send_sms → Android SmsManager, in the background, to every trusted contact, no tap and no other app
//   open_sms_composer → Messages composer (iPhone, or Android without the SMS permission: one tap)
//   call / open_whatsapp → never open another app by themselves on Android; she taps the row when she wants it
//   notify_backend → optional Supabase edge function (9 s timeout) · notify_watch → WatchConnectivity
//   speak_prompt → studio-recorded voice lines · siren · compass to the nearest staffed help point
// State is saved after every step, so an SOS survives an app kill (RESUME on next launch).
import { Linking, Platform, AppState as RNAppState } from 'react-native';
import * as SMS from 'expo-sms';
import * as Haptics from 'expo-haptics';
import * as Battery from 'expo-battery';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';
import { File, Paths } from 'expo-file-system';
import { AudioModule, RecordingPresets, createAudioPlayer, setAudioModeAsync, getRecordingPermissionsAsync, type AudioRecorder, type AudioPlayer } from 'expo-audio';
import { agent, buildSosSms, buildLocalSms, buildPhase2SosSms, isPublicUrl, selectEmergencyContacts, SosTimingTracker, medicalLine, nearest, bearing, haversine, compassPoint, formatDistance, crypto as C, data, type Fix, type SmsContactResult, type SosTimingReport } from '@mother/core';
import { getState, update, uid, type AppState } from '../state/store';
import { cachedFix, currentFix, lastKnownFix, watchFixes } from '../platform/location';
import { nearbyHelp, savedHelp, type NearHelp } from '../map/near-help';
import { guardHold, guardRelease } from './guard';
import { startClips, type ClipLoop } from './clip-loop';
import { uploadEvidenceChunk, flushEvidence, flushEvidenceNow, setEvidenceKeySource, evidenceStatus } from '../platform/evidence-upload';
import { watch, smsNative } from '../../modules/mother-native';
import { backendBase } from '../platform/backend';
import { queueIncident, flush, flushNow, pollResponses, deviceToken } from '../platform/sync';
import { relayRunning, relaySos, startRelay } from './relay';
import { log } from '../platform/log';
import { linkRideToSos } from '../ride/rides';
import { playPrompt, ensurePlayback, registerMicUser } from '../audio/prompts';

type Listener = (inc: agent.Incident | null) => void;
const listeners = new Set<Listener>();
export const onIncident = (fn: Listener) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

let ticker: ReturnType<typeof setInterval> | null = null;
let stopLoc: (() => void) | null = null;
let recorder: AudioRecorder | null = null;
let clips: ClipLoop | null = null;
const stopClips = async () => { const l = clips; clips = null; await l?.stop(); };
let siren: AudioPlayer | null = null;
let netState: Network.NetworkState | null = null;
let battery: number | null = null;
let seenWatchIds = new Set<string>();
let activeTiming: SosTimingTracker | null = null;
let lastTimingReport: SosTimingReport | null = null;
// one row per text: key "<incident>:<step>:<phone>". Kept in the encrypted state so a restart never texts twice.
let lastSmsResults: SmsContactResult[] = [];
const smsListeners = new Set<(rows: SmsContactResult[]) => void>();
const notifySms = () => { for (const fn of smsListeners) fn([...lastSmsResults]); };
function putSmsRows(rows: SmsContactResult[]) {
  const keys = new Set(rows.map((r) => r.key));
  lastSmsResults = [...lastSmsResults.filter((r) => !keys.has(r.key)), ...rows].slice(-80);
  update(() => ({ smsLog: lastSmsResults }), { now: true });
  notifySms();
}
export const onSmsResults = (fn: (rows: SmsContactResult[]) => void) => { smsListeners.add(fn); fn([...lastSmsResults]); return () => { smsListeners.delete(fn); }; };
export const getLastTimingReport = (): SosTimingReport | null => lastTimingReport;
export const getLastSmsResults = (): SmsContactResult[] => [...lastSmsResults];

/** One-tap standalone siren (works offline, even without triggering full SOS). */
export async function startSiren(): Promise<boolean> {
  try {
    await ensurePlayback();
    if (!siren) {
      siren = createAudioPlayer(require('../../assets/voice/siren.m4a'));
      siren.loop = true;
    }
    siren.volume = 1;
    siren.play();
    activeTiming?.mark('siren');
    return true;
  } catch (e) {
    log.warn('mother-sos', 'siren start failed', e);
    return false;
  }
}

export function stopSiren(): void {
  try { siren?.pause(); } catch { /* ignore */ }
}
export const isSirenPlaying = (): boolean => Boolean(siren?.playing);

// Speech-quality AAC in an .m4a on both systems: small (≈ 90 KB per 15 s) and playable in any browser. The Android
// default for low quality is AMR in a .3gp, which the support team's browser could not play.
const AAC = { extension: '.m4a', sampleRate: 22050, numberOfChannels: 1, bitRate: 48000, isMeteringEnabled: false };
/** The engine owns its recorder. It used to belong to a screen component: when Android rebuilt the activity, the old
 *  screen's clean-up took the new screen's recorder away and an SOS had no audio ("Recorder not ready"). */
function ownRecorder(): AudioRecorder {
  recorder ??= new AudioModule.AudioRecorder({ ...AAC, ...(Platform.OS === 'ios' ? RecordingPresets.LOW_QUALITY.ios : { outputFormat: 'mpeg4', audioEncoder: 'aac' }) } as ConstructorParameters<typeof AudioModule.AudioRecorder>[0]);
  return recorder;
}

// Fixed voice lines (studio recordings bundled in the app) live in ../audio/prompts.
export { playPrompt };
registerMicUser(() => clips !== null); // evidence recording

function networkKind(): agent.Network {
  const n = netState;
  if (!n) return 'unknown';
  if (!n.isConnected || n.isInternetReachable === false) return 'none';
  if (n.type === Network.NetworkStateType.WIFI) return 'wifi';
  if (n.type === Network.NetworkStateType.CELLULAR) return '4g';
  return 'unknown';
}

/** practice: this one SOS is a rehearsal, so nothing is sent or called (the onboarding / SOS page drill) */
export function envNow(s: AppState = getState(), practice = false): agent.Env {
  const demo = s.settings.demo || practice;
  const w = watch.state();
  const infant = s.children.some((c) => Date.now() - new Date(c.dob).getTime() < 365 * 86400_000);
  const tel = (() => { try { return smsNative?.status() ?? null; } catch { return null; } })();
  // airplane mode only DELAYS automatic SMS: the texts wait on the phone and go out when the radio is back
  const canAutoSms = Boolean(tel && (tel.smsCapable ?? tel.canSendSms) && !demo);
  return {
    airplane: tel?.airplaneMode, cellular: tel?.cellular ?? (tel ? 'unknown' : undefined), wifiInternet: Boolean(tel?.wifi && tel?.internet),
    platform: Platform.OS === 'android' ? 'android' : 'ios', network: networkKind(), signalBars: netState?.isConnected ? 3 : 0, battery, backend: Boolean(s.settings.backendUrl || backendBase()),
    demo, fastDemo: demo && (practice || s.settings.fastDemo), demoPhone: practice ? '' : s.settings.demoPhone, canAutoSms, canAutoCall: false, bleRelay: s.settings.relay && relayRunning(),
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
  // The incident starts NOW with whatever position is already known. GPS, permissions, the server and the AI can only
  // improve it afterwards; none of them can delay it.
  activeTiming = new SosTimingTracker(Date.now());
  const timing = activeTiming;
  const fix = opts.fix ?? cachedFix();
  if (fix) timing.mark('location');
  const r = agent.createIncident({ id: uid('inc_'), at: Date.now(), source, silent: opts.silent, kind: opts.kind, env: envNow(s, source === 'drill'), contacts: s.contacts, profile: { name: s.profile.name || 'MOTHER001 user', medical: medicalLine(s.medical) }, fix });
  timing.mark('stateCreated');
  if (source === 'duress-pin') update(() => ({ duressLock: true }), { now: true });
  apply(r);
  lastTimingReport = timing.report();
  // the position for the first text: what the phone already knows (milliseconds), then a fresh GPS fix
  const id = r.incident.id;
  const add = (f: Fix | null) => { const now = getState().incident; if (f && now?.id === id && ['countdown', 'active'].includes(now.phase)) { timing.mark('location'); dispatch({ type: 'LOCATION', fix: f }, 'sensor'); } };
  if (!opts.fix) void (async () => { if (!fix) add(await lastKnownFix()); add(await currentFix(8000)); })();
  return id;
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
  if (sig !== lastLogged) { lastLogged = sig; log.trace('mother-sos', sig); }
  const done = ['resolved', 'cancelled', 'dismissed'].includes(inc.phase);
  // Android: a foreground service keeps the countdown, location, recording and texts running with the screen off
  if (done) guardRelease('sos'); else guardHold('sos', { silent: inc.silent, countdownUntil: inc.phase === 'countdown' ? inc.countdownEndsAt : null });
  update((s) => ({ incident: inc, history: done ? [inc, ...s.history.filter((h) => h.id !== inc.id)].slice(0, 50) : s.history, duressLock: done && inc.phase === 'resolved' ? false : s.duressLock }), { now: true });
  if (done) setTimeout(() => { if (getState().incident?.id === inc.id) update(() => ({ incident: null })); }, 2500);
  for (const e of r.effects) runEffect(e, inc).catch((err) => log.warn('mother-sos', `effect failed ${e.kind}`, err));
  ensureTicker(inc);
  scheduleSync(inc);
  listeners.forEach((fn) => fn(inc));
  const visible = `${inc.id}|${inc.phase}|${inc.silent}|${inc.displayCancelled}|${inc.timeline.length}`;
  if (visible !== lastVisible) { lastVisible = visible; pushStatusToWatch(inc); }
}

/* ───────── server mirror (optional): latest state every ≤ 5 s, contact answers every 15 s ───────── */
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let lastPoll = 0;
function scheduleSync(inc: agent.Incident) {
  if (!backendBase() || !inc.activatedAt || syncTimer) return; // countdowns / check-ins stay on the phone
  syncTimer = setTimeout(() => {
    syncTimer = null;
    const cur = getState().incident ?? getState().history.find((h) => h.id === inc.id);
    if (cur) log.trace('mother-sync', `queue ${cur.id} ${cur.phase}`); // ids + phase only, no personal data
    if (cur) queueIncident(cur, { battery, network: networkKind() }).catch((e) => log.warn('mother-sync', 'queue failed', e));
  }, 5000);
}
async function pollContacts(inc: agent.Incident) {
  if (inc.phase !== 'active' || Date.now() - lastPoll < 15_000) return;
  lastPoll = Date.now();
  for (const ev of await pollResponses(inc.id)) dispatch(ev, 'contact');
}

/** Realtime saw a contact answer: fetch answers now instead of waiting for the 15 s poll (the poll stays the source). */
export function pollContactsNow() { const cur = getState().incident; if (cur) { lastPoll = 0; pollContacts(cur).catch(() => {}); } }

function ensureTicker(inc: agent.Incident) {
  const live = ['countdown', 'checkin', 'active'].includes(inc.phase);
  if (live && !ticker) ticker = setInterval(() => { dispatch({ type: 'TICK' }, 'system'); const cur = getState().incident; if (cur) pollContacts(cur).catch(() => {}); }, 1000);
  if (!live && ticker) { clearInterval(ticker); ticker = null; }
}

/* ───────── effects ───────── */
const result = (stepId: string, ok: boolean, note: string, state?: agent.StepState, channel?: agent.Channel, smsFix?: Fix | null) => dispatch({ type: 'TOOL_RESULT', stepId, ok, note, state, channel, ...(smsFix !== undefined ? { smsFix } : {}) }, 'system');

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

/** She tapped the row of a step that needs her (call 112, WhatsApp, the SMS composer): run it now. */
export function runTapped(stepId: string) {
  const inc = getState().incident;
  const step = inc?.plan.steps.find((x) => x.id === stepId);
  if (inc && step) runStep(step, inc, true).catch((err) => log.warn('mother-sos', 'tapped step failed', err));
}

async function runStep(step: agent.PlanStep, inc: agent.Incident, tapped = false) {
  const a = step.args as Record<string, string | boolean | number | null>;
  switch (step.tool) {
    case 'share_location': {
      const fix = await currentFix(4000);
      if (fix) dispatch({ type: 'LOCATION', fix }, 'sensor');
      stopLoc?.();
      stopLoc = await watchFixes(Number(a.intervalMs) || 5000, (f) => dispatch({ type: 'LOCATION', fix: f }, 'sensor'));
      if (!fix) return result(step.id, false, 'No position yet: turn on Location and allow it for MOTHER:001', 'failed');
      return result(step.id, true, `${fix.demo ? 'Simulated position' : `±${fix.acc ?? '?'} m${fix.src === 'last' ? ' (last known)' : ''}`} · every ${Math.round((Number(a.intervalMs) || 5000) / 1000)} s`);
    }
    case 'record_audio': return startRecording(step.id, inc.id);
    case 'open_sms_composer': {
      if (a.simulated) return result(step.id, true, 'Practice: no text is sent', 'simulated', 'sms');
      // On Android with live SmsManager available, send directly without requiring a tap on the composer.
      if (Platform.OS === 'android' && smsNative && !inc.demo) {
        try {
          if (smsNative.status().canSendSms) {
            return await sendSms({ ...step, args: { ...step.args, all: true } }, inc);
          }
        } catch { /* fall through to composer */ }
      }
      if (!(await SMS.isAvailableAsync())) {
        queueSms(String(a.to), smsBody(inc), inc.id);
        return result(step.id, false, 'SMS is not available on this device (simulator / no SIM) — queued', 'queued', 'sms');
      }
      const r = await SMS.sendSMSAsync([String(a.to)], smsBody(inc));
      // iOS reports only what happened in the composer. "sent" = she tapped Send (Messages queued it); it is
      // NOT a delivery receipt. Anything else stays a manual step so the sheet keeps the Send button.
      if (r.result === 'sent') return result(step.id, true, 'You tapped Send in Messages — delivery is not confirmed by iOS', 'done', 'sms');
      if (r.result === 'cancelled') return result(step.id, false, 'Composer closed without sending — tap to send again', 'manual', 'sms');
      return result(step.id, true, `Composer opened — ${Platform.OS === 'ios' ? 'iOS' : 'Android'} did not report whether it was sent`, 'manual', 'sms');
    }
    case 'open_whatsapp': {
      if (a.simulated) return result(step.id, true, 'Practice: WhatsApp is not opened', 'simulated', 'data');
      if (Platform.OS === 'android' && !tapped) return result(step.id, true, 'Tap to open the chat. WhatsApp does not let another app press Send.', 'manual', 'data');
      const url = `whatsapp://send?phone=${String(a.to).replace(/[^\d]/g, '')}&text=${encodeURIComponent(smsBody(inc))}`;
      if (await Linking.canOpenURL(url)) { await Linking.openURL(url); return result(step.id, true, 'Opened WhatsApp — tap send', 'manual', 'data'); }
      return result(step.id, false, 'WhatsApp is not installed', 'skipped');
    }
    case 'call': {
      if (a.simulated) return result(step.id, true, `Practice: ${a.label} is not called`, 'simulated', 'call');
      const os = Platform.OS === 'ios' ? 'iOS' : 'Android';
      // No mobile network (airplane mode): the texts cannot go, so the phone's dialler is opened at once with the
      // emergency number filled in; she presses Call (Android connects emergency calls in airplane mode, but never lets
      // an app place them). Not for a silent SOS, which must not show anything, and only while the app is in front.
      if (Platform.OS === 'android' && !tapped && a.emergencyDialler && !inc.silent && RNAppState.currentState === 'active') {
        try {
          await Linking.openURL(`tel:${String(a.to).replace(/[^\d+]/g, '')}`);
          return result(step.id, true, `No mobile network: the dialler was opened with ${a.label}. Press Call; Android connects emergency calls in airplane mode.`, 'manual', 'call');
        } catch { /* fall through to the tap */ }
      }
      // Android: opening the dialler by itself would cover the SOS screen and still not place the call
      if (Platform.OS === 'android' && !tapped) return result(step.id, true, a.emergencyDialler ? `Tap to open the dialler with ${a.label}. Android's emergency dialler works in airplane mode; you press Call.` : `Tap to call ${a.label}. Android does not let an app call it by itself.`, 'manual', 'call');
      const url = `tel:${String(a.to).replace(/[^\d+]/g, '')}`;
      try {
        await Linking.openURL(url);
        return result(step.id, true, `Call screen opened for ${a.label === a.to ? a.to : `${a.to} (instead of ${a.label})`} — ${os} asks you to confirm`, 'manual', 'call');
      } catch { return result(step.id, false, 'This device cannot place calls', 'failed', 'call'); }
    }
    case 'notify_backend': {
      if (!backendBase()) return result(step.id, false, 'No server configured', 'skipped');
      await queueIncident(inc, { battery, network: networkKind() });
      const waiting = getState().outbox.some((x) => x.key === `inc:${inc.id}`);
      return waiting
        ? result(step.id, false, 'Server not reachable — saved on the phone, retrying with backoff', 'queued', 'data')
        : result(step.id, true, `Server has the SOS${getState().trackLinks[inc.id]?.some((l) => isPublicUrl(l.url)) ? ' · live-tracking links ready' : ''}`, 'done', 'data');
    }
    case 'notify_watch': {
      const r = await watch.send(statusMessage(inc));
      return result(step.id, r === 'sent' || r === 'queued', r === 'sent' ? 'Apple Watch shows the steps' : r === 'queued' ? 'Apple Watch will update when it connects' : 'No Apple Watch app', r === 'sent' ? 'done' : r === 'queued' ? 'queued' : 'skipped', 'watch');
    }
    case 'speak_prompt': playPrompt(String(a.prompt) as 'help-called', String(a.lang)); return result(step.id, true, 'Voice prompt played');
    case 'show_compass_to_help_point': {
      const fix = inc.trail.at(-1) ?? (await currentFix(2000));
      if (!fix) return result(step.id, false, 'No position yet, so no direction', 'failed');
      const pick = (h: NearHelp) => h.places.find((p) => p.kind === 'hospital' || p.kind === 'police');
      const p = pick(savedHelp(fix)) ?? pick(await nearbyHelp(fix));
      return result(step.id, Boolean(p), p ? `Nearest help: ${p.name}, ${formatDistance(p.dist)} ${compassPoint(bearing(fix, p))}` : 'No hospital or police station saved for this area, and no internet to look one up', p ? 'done' : 'failed');
    }
    case 'siren': {
      const ok = await startSiren();
      lastTimingReport = activeTiming?.report() ?? lastTimingReport;
      return result(step.id, ok, ok ? 'Siren playing' : 'Siren failed to start', ok ? 'done' : 'failed');
    }
    case 'relay_ble': {
      // "queued", never "sent": nothing is known to reach anyone until a relay phone uploads it
      const r = await relaySos({ id: inc.id, kind: inc.kind, silent: inc.silent, fix: inc.trail.at(-1) ?? null, battery });
      return result(step.id, r.ok, r.note, r.ok ? 'queued' : 'skipped');
    }
    case 'send_sms': return sendSms(step, inc);
  }
}

const smsDetail = (r: SmsContactResult) => (r.status === 'delivered' ? `delivered to ${r.name}` : r.status === 'sent_to_carrier' ? `sent to ${r.name}` : r.status === 'queued' ? `sending to ${r.name}` : r.status === 'simulated' ? `simulated for ${r.name}` : `${r.name}: ${r.detail}`);
/** Honest state of one SMS step from its per-contact rows. "Sent" = the phone's network took it; only a delivery report is "delivered". */
export function smsStepState(rows: SmsContactResult[]): { ok: boolean; state: agent.StepState; note: string } {
  const note = rows.map(smsDetail).join(' · ') || 'No valid phone number';
  const has = (...st: SmsContactResult['status'][]) => rows.some((r) => st.includes(r.status));
  if (!rows.length || has('failed', 'skipped')) return { ok: false, state: 'failed', note }; // retried for the failed ones only
  if (has('queued')) return { ok: true, state: 'running', note };
  if (has('simulated')) return { ok: true, state: 'simulated', note };
  return { ok: true, state: 'done', note: rows.every((r) => r.status === 'delivered') ? note : `${note} (no delivery report yet)` };
}

/** Wait a moment for the first position; a text without a place is worth less, but it is never held back longer. */
async function fixForSms(id: string, ms: number): Promise<Fix | null> {
  const cur = () => { const i = getState().incident; return i?.id === id ? i.trail.at(-1) ?? null : null; };
  const until = Date.now() + ms;
  while (!cur() && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
  return cur();
}

/** Android: text her trusted contacts from this phone, in the background. Safe to call again: only people who were not
 *  reached yet are texted, so a retry or a restart never sends the same alert twice. */
async function sendSms(step: agent.PlanStep, inc: agent.Incident) {
  const s = getState();
  const a = step.args as { all?: boolean; to?: string; text?: string; update?: boolean; reminder?: boolean };
  const list = s.contacts.map((c) => ({ id: c.id, name: c.name, phone: c.phone }));
  const { valid, invalid } = selectEmergencyContacts(a.all || inc.demo ? list : list.filter((c) => c.phone === a.to), 10);
  const keyOf = (phone: string) => `${inc.id}:${step.id}:${phone}`;
  activeTiming?.mark('smsInitiated');
  if (inc.demo) {
    putSmsRows(valid.map((c) => ({ key: keyOf(c.phone), name: c.name, phone: c.phone, status: 'simulated' as const, detail: 'Practice: nothing is sent', attempts: 1, updatedAt: Date.now() })));
    return result(step.id, true, `Practice: would text ${valid.length} contact(s)`, 'simulated');
  }
  if (!smsNative) return result(step.id, false, 'This phone cannot send SMS by itself; use the message button', 'skipped');
  if (!valid.length) return result(step.id, false, invalid.length ? 'No trusted contact has a valid phone number' : 'No trusted contact saved', 'skipped', 'sms');
  const before = new Map(lastSmsResults.map((r) => [r.key, r] as const));
  const todo = valid.filter((c) => { const r = before.get(keyOf(c.phone)); return !r || r.status === 'failed' || r.status === 'skipped' || (r.status === 'queued' && (r.detail === WAITING_FOR_NETWORK || Date.now() - r.updatedAt > 90_000)); });
  const tel = (() => { try { return smsNative.status(); } catch { return null; } })();
  if (todo.length && tel && !tel.canSendSms && (tel.smsCapable ?? false)) {
    // airplane mode / no mobile network: keep them queued on the phone — never "sent" — and send on the network's return
    putSmsRows(todo.map((c) => ({ key: keyOf(c.phone), name: c.name, phone: c.phone, status: 'queued' as const, detail: WAITING_FOR_NETWORK, attempts: before.get(keyOf(c.phone))?.attempts ?? 0, updatedAt: Date.now() })));
    watchForNetwork(inc.id, step.id);
    return result(step.id, false, `${tel.airplaneMode ? 'Airplane mode is on' : 'No mobile network'} — ${todo.length} SMS queued, sent automatically when the network is back`, 'queued', 'sms');
  }
  let fix: Fix | null | undefined;
  if (todo.length) {
    fix = a.text ? undefined : inc.trail.at(-1) ?? (await fixForSms(inc.id, 2500));
    const cur = getState().incident;
    if (fix && cur?.id === inc.id) fix = cur.trail.at(-1) ?? fix;
    const track = s.trackLinks[inc.id]?.[0]?.url;
    const msg = a.text ?? buildPhase2SosSms(fix ? { lat: fix.lat, lng: fix.lng, accuracyM: fix.acc ?? null, timestamp: fix.t, stale: fix.src === 'last' || Date.now() - (fix.t ?? 0) > 120_000 } : null,
      { name: s.profile.name, medical: inc.kind === 'medical', trackUrl: track && isPublicUrl(track) ? track : undefined, kind: a.update ? 'update' : a.reminder ? 'reminder' : 'first' })
      // Cab Safety: an SOS during a ride she recorded carries the vehicle (first text only) and links the ride to it
      + (!a.text && !a.update && !a.reminder ? linkRideToSos(inc.id) : '');
    const res = await smsNative.sendBatch(inc.id, msg, todo.map((c) => ({ name: c.name, phone: c.phone, key: keyOf(c.phone) })), true);
    // the phone can report "sent" before this list arrives; the older "queued" must not overwrite it
    const newer = (key: string, at: number) => lastSmsResults.some((x) => x.key === key && (x.status === 'sent_to_carrier' || x.status === 'delivered' || x.status === 'failed') && x.updatedAt >= at);
    putSmsRows(res.filter((r) => !(r.status === 'queued' && newer(r.key, r.at))).map((r) => ({ key: r.key, name: r.name, phone: r.phone, status: r.status, detail: r.detail, attempts: (before.get(r.key)?.attempts ?? 0) + 1, updatedAt: r.at })));
  }
  activeTiming?.mark('contactsUpdated');
  lastTimingReport = activeTiming?.report() ?? lastTimingReport;
  const st = smsStepState(lastSmsResults.filter((r) => r.key.startsWith(`${inc.id}:${step.id}:`)));
  const bad = invalid.length ? ` · ${invalid.map((i) => `${i.contact.name}: invalid phone number`).join(' · ')}` : '';
  return result(step.id, st.ok, st.note + bad, st.state, 'sms', fix);
}

const WAITING_FOR_NETWORK = 'Waiting for the mobile network (queued on this phone)';
let netWatch: ReturnType<typeof setInterval> | null = null;
/** While texts wait for the radio, look every 5 s (cheap, no permission): the moment SMS can go, send them. */
function watchForNetwork(incidentId: string, stepId: string) {
  if (netWatch) return;
  netWatch = setInterval(() => {
    const inc = getState().incident;
    if (!inc || inc.id !== incidentId || inc.phase !== 'active') { clearInterval(netWatch!); netWatch = null; return; }
    let ok = false;
    try { ok = Boolean(smsNative?.status().canSendSms); } catch { /* */ }
    if (!ok) return;
    clearInterval(netWatch!); netWatch = null;
    log.trace('mother-sos', 'mobile network back: sending queued SMS');
    const step = inc.plan.steps.find((x) => x.id === stepId);
    if (step) runStep(step, inc).catch((e) => log.warn('mother-sos', 'queued SMS send failed', e));
  }, 5_000);
}

function queueSms(to: string, body: string, incidentId: string) {
  update((s) => ({ smsQueue: [...s.smsQueue, { id: uid('sms_'), to, body, tries: 0, status: 'queued', incidentId }] }), { now: true });
}

/* ───────── evidence recording: 15 s chunks, SHA-256 + AES-GCM, kept in the vault ───────── */
async function startRecording(stepId: string, incidentId: string) {
  const perm = await getRecordingPermissionsAsync().catch(() => null);
  if (perm && !perm.granted) return result(stepId, false, 'Microphone permission is off, so no audio evidence (turn it on in Settings)', 'skipped');
  try {
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: true });
    await clips?.stop();
    const rec = ownRecorder();
    const loop = await startClips({ prepare: () => rec.prepareToRecordAsync(), record: () => rec.record(), stop: () => rec.stop(), isRecording: () => rec.isRecording }, {
      everyMs: 15_000,
      save: () => saveChunk(incidentId),
      onClip: (n) => {
        const ev = evidenceStatus(incidentId);
        if (getState().incident?.phase === 'active') result(stepId, true, `${n} clip${n === 1 ? '' : 's'} encrypted on this phone${ev.on ? ` · ${ev.sent} received by the support team` : ''}`);
      },
      onProblem: (e) => log.warn('mother-sos', 'audio clip', e),
    });
    clips = loop;
    const now = getState().incident; // the PIN may have ended the SOS while the microphone was starting
    if (!now || now.id !== incidentId || now.phase !== 'active') { void stopClips(); return; }
    return result(stepId, true, 'Recording · first clip in 15 s');
  } catch (e) {
    return result(stepId, false, (log.warn('mother-sos', 'microphone', e), 'Microphone not available on this phone right now'), 'failed');
  }
}

async function saveChunk(incidentId: string) {
  const uri = recorder?.uri;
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
    const id = uid('v_');
    update((s) => ({ vault: [{ id, kind: 'recording', title: `SOS audio ${new Date().toLocaleTimeString('en-IN')}`, createdAt: Date.now(), sha256: sha, enc: { v: 1, iv, ct: '' }, file: out.uri, lat: fix?.lat, lng: fix?.lng, incidentId }, ...s.vault] }), { now: true });
    if (!getState().incident?.demo) void uploadEvidenceChunk({ id, incidentId, at: Date.now(), sha256: sha }).catch((e) => log.warn('mother-evidence', 'upload failed', e));
  } catch (e) { log.warn('mother-sos', 'chunk save failed', e); }
}

let evKey: Uint8Array | null = null;
export async function deviceKeyForEvidence(): Promise<Uint8Array> {
  if (evKey) return evKey;
  const SecureStore = await import('expo-secure-store');
  let k = await SecureStore.getItemAsync('mother.evidenceKey');
  if (!k) { k = C.b64.from(C.randomBytes(32)); await SecureStore.setItemAsync('mother.evidenceKey', k, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }); }
  evKey = C.b64.to(k);
  return evKey;
}

function stopAll() {
  stopLoc?.(); stopLoc = null;
  void stopClips().catch((e) => log.warn('mother-sos', 'recorder stop', e)); // saves the clip in progress, then the microphone is off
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
    backendUrl: s.settings.backendUrl || backendBase() || null, deviceToken: watchDeviceToken, hrBaseline: s.profile.hrBaseline, pregnancyWeek: pregnancyWeek(s.medical.dueDate), nextReminder: null,
    journey: watchJourney ? { ...watchJourney, dest: s.settings.watch.complicationDetail ? watchJourney.dest : null } : null,
  });
}
/** The Safe Map's running journey, mirrored on the watch (time left, arrival, status). null when none. */
export type WatchJourney = { dest: string | null; eta: string; leftMin: number; status: 'on_route' | 'asking' | 'rerouting'; protected: boolean };
let watchJourney: WatchJourney | null = null;
export function setWatchJourney(j: WatchJourney | null) {
  const same = JSON.stringify(j) === JSON.stringify(watchJourney);
  watchJourney = j;
  if (!same) pushWatchContext();
}
/** The watch posts its fallback SOS with the phone's device credential (it then counts as the same device). */
let watchDeviceToken: string | null = null;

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
    { key: 'contacts', ok: s.contacts.length >= 1, w: 3, label: 'Trusted contact', te: 'నమ్మకమైన కాంటాక్ట్', hi: 'भरोसेमंद संपर्क' },
    { key: 'contacts2', ok: s.contacts.length >= 2, w: 1, label: 'Second contact', te: 'రెండో కాంటాక్ట్', hi: 'दूसरा संपर्क' },
    { key: 'pins', ok: Boolean(s.pins.real && s.pins.duress), w: 3, label: 'Normal + SOS PIN', te: 'సాధారణ + SOS PIN', hi: 'सामान्य + SOS PIN' },
    { key: 'medical', ok: Boolean(s.medical.blood), w: 1, label: 'Medical ID', te: 'మెడికల్ ID', hi: 'मेडिकल ID' },
    { key: 'name', ok: Boolean(s.profile.name), w: 1, label: 'Your name', te: 'మీ పేరు', hi: 'आपका नाम' },
    { key: 'drill', ok: s.history.some((h) => h.source === 'drill'), w: 1, label: 'Practice drill', te: 'ప్రాక్టీస్ డ్రిల్', hi: 'अभ्यास ड्रिल' },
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
  if (backendBase()) { try { watchDeviceToken = await deviceToken(); } catch { /* Keychain not ready */ } }
  if (getState().settings.relay) void startRelay().catch((e) => log.warn('relay', 'start failed', e)); // she switched it on earlier
  Network.addNetworkStateListener((n) => {
    const before = networkKind();
    netState = n;
    const after = networkKind();
    if (before !== after) dispatch({ type: 'ENV', env: { network: after, signalBars: n.isConnected ? 3 : 0 } }, 'system');
    if (after !== 'none') (before !== after ? flushNow() : flush()).catch(() => {}).then(() => (before !== after ? flushEvidenceNow() : undefined)).catch(() => {});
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
  lastSmsResults = getState().smsLog ?? [];
  smsNative?.onStatus((ev) => {
    if (ev.key.startsWith('ride_')) return; // Cab Safety texts (src/ride/rides.ts) are tracked on the ride
    const old = lastSmsResults.find((r) => r.key === ev.key);
    if (old?.status === 'delivered' && ev.status !== 'delivered') return; // receipts can arrive out of order
    putSmsRows([{ key: ev.key, name: ev.name || old?.name || '', phone: ev.phone, status: ev.status, detail: ev.detail, attempts: old?.attempts ?? 1, updatedAt: ev.at }]);
    const [incidentId, stepId] = ev.key.split(':');
    log.trace('mother-sms', `${incidentId} ${stepId} ${ev.status}`); // no name, number or text
    const cur = getState().incident;
    if (!cur || cur.id !== incidentId || !cur.steps[stepId]) return;
    const st = smsStepState(lastSmsResults.filter((r) => r.key.startsWith(`${incidentId}:${stepId}:`)));
    if (cur.steps[stepId].state !== st.state || cur.steps[stepId].note !== st.note) result(stepId, st.ok, st.note, st.state, 'sms');
  });
  pushWatchContext();
  const inc = getState().incident;
  if (inc && ['countdown', 'checkin', 'active'].includes(inc.phase)) dispatch({ type: 'RESUME' }, 'system');
  RNAppState.addEventListener('change', (st) => { if (st === 'active') { for (const m of watch.drain()) handleWatchMessage(m); flush().catch(() => {}); flushEvidence().catch(() => {}); } });
  flush().catch(() => {});
  setEvidenceKeySource(deviceKeyForEvidence);
  flushEvidence().catch(() => {});
}

/** Battery ≤ 5 %: tell contacts where she was (iOS: a notification to tap, or the server when configured). */
async function lastGasp() {
  const s = getState();
  if (!s.contacts.length) return;
  const fix = await currentFix(3000);
  // an active SOS is already mirrored to the server by the outbox
  const cur = getState().incident;
  if (cur && cur.phase === 'active') queueIncident(cur, { battery, network: networkKind() }).catch(() => {});
  if (!fix) return; // no position: there is nothing useful to send
  const body = buildSosSms({ name: s.profile.name, fix, battery, demo: s.settings.demo }).replace(/^(\[DEMO\] )?SOS/, '$1Battery 5%');
  await Notifications.scheduleNotificationAsync({ content: { title: 'MOTHER:001 · battery 5%', body: 'Tap to send your last location to your trusted contacts.', data: { lastGasp: body } }, trigger: null });
}

export function haversineM(a: Fix, b: Fix) { return haversine(a, b); }
