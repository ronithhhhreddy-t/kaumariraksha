// On-device state, encrypted at rest. One JSON document, AES-256-GCM with a random 32-byte device key kept
// in the iOS Keychain (expo-secure-store, "this device only"). Nothing here leaves the phone unless the user
// shares it (SOS, a trip she starts, or a missed check-in) — DPDP Act 2023: data export and erase-all below.
// React components read it with useStore(selector); writes go through update() and are saved debounced.
import { useSyncExternalStore, useRef } from 'react';
import * as SecureStore from 'expo-secure-store';
import { File, Paths } from 'expo-file-system';
import * as ExpoCrypto from 'expo-crypto';
import { crypto as C, agent, sync, type PinGuard, type ArrivalTimer, type nearby, type SmsContactResult } from '@mother/core';
import type { LadderContact } from '@mother/core';
import { log } from '../platform/log';
import { TEST_BUILD } from '../platform/test-build';

C.setRandomSource((n) => ExpoCrypto.getRandomBytes(n));

export type Lang = 'en' | 'te' | 'hi';
export interface Contact extends LadderContact { id: string; relation?: string; whatsapp?: boolean; liveLocation?: boolean; order: number }
export interface Child { id: string; name: string; dob: string; qrToken: string; photo?: string | null }
export interface VaultItem { id: string; kind: 'note' | 'photo' | 'recording' | 'document'; title: string; createdAt: number; sha256: string; enc: C.EncryptedBlob | null; file?: string; lat?: number; lng?: number; incidentId?: string; sentAt?: number; cloud?: { id: string; state: 'uploading' | 'done' | 'failed'; done: number; total: number; error?: string } }
export interface Medical { blood: string; conditions: string; allergies: string; medicines: string; access: string; pregnant: boolean; dueDate: string; children: number; doctor: string; pmjay: string }
export interface Settings {
  lang: Lang;
  /** Sakhi: the language the microphone listens in (one at a time on Android); unset = the app language */
  sakhiMicLang?: Lang;
  theme: 'auto' | 'light' | 'dark';
  textScale: 'normal' | 'large' | 'xlarge';
  reduceMotion: boolean;
  demo: boolean;
  fastDemo: boolean;
  demoPhone: string;
  useDemoLocation: boolean;
  disguise: 'none' | 'calc' | 'notely' | 'skycast' | 'ruchi' | 'raaga' | 'paylite';
  codeWord: string;
  triggers: { hold: boolean; voice: boolean; codeWord: boolean; shake: boolean; safeMode: boolean; wearable: boolean; widget: boolean; arrival: boolean; fall: boolean; power?: boolean };
  sensitivity: 'low' | 'normal' | 'high';
  festivalMode: boolean;
  callTarget: 'contact1' | '112';
  siren: boolean;
  hapticOnly: boolean;
  biometrics: boolean;
  backendUrl: string;
  /** Android: listen for help words and "Sakhi" while the screen is off (src/sos/listening.ts). She turns it on. */
  screenOffListening: boolean;
  /** Send each encrypted audio clip of an SOS to the support team while it runs (src/platform/evidence-upload.ts). */
  shareEvidence: boolean;
  /** who is on the fake call */
  fakeCaller: 'amma' | 'nanna';
  /** Offline SOS relay over Bluetooth (src/sos/relay.ts). Off by default. */
  relay: boolean;
  watch: { directCalling: boolean; complicationDetail: boolean; sessionLimitH: number; kws: boolean };
  /** menu: ids of the last features she opened from the drawer (on this phone only, newest first, max 4) */
  navRecents: string[];
  /** Safe Map: places she opened or saved (this phone only, newest first, max 8). Real search results only. */
  mapRecents: MapRecent[];
}
export interface MapRecent { id: string; name: string; address: string; lat: number; lng: number; source: string; saved?: boolean }
/** Sakhi on this phone. Conversations are kept only if she turns "Save conversations" on (default on, can be
 *  turned off), always inside the encrypted state file. Nothing is synced anywhere. */
export interface SakhiState {
  save: boolean;
  /** remember facts she mentions (pregnant, children) across conversations */
  remember: boolean;
  /** read replies aloud */
  speak: boolean;
  /** device voice identifier per language ('' = system default) */
  voice: { en: string; te: string; hi: string };
  rate: number;
  log: { id: string; role: 'user' | 'sakhi'; text: string; at: number; via?: 'voice' | 'text'; reply?: unknown }[];
  session: unknown | null;
  /** she has seen the one-screen privacy note */
  introSeen: boolean;
}
export interface Profile { name: string; ageGroup: string; phone: string; sosLang: Lang; home: { lat: number; lng: number; label: string } | null; work: { lat: number; lng: number; label: string } | null; birthYear: string; hrBaseline: number | null }
export interface AppState {
  version: 3;
  onboarding: { done: boolean; step: number; path: 'quick' | 'full' | null; skipped: string[] };
  profile: Profile;
  medical: Medical;
  settings: Settings;
  contacts: Contact[];
  asha: { name: string; phone: string; share: boolean };
  children: Child[];
  vaccineGiven: Record<string, number>;
  pins: { real: C.PinRecord | null; duress: C.PinRecord | null; recoveryHash: string | null };
  pinGuard: PinGuard;
  /** a duress session is running: the real app stays unreachable until resolved */
  duressLock: boolean;
  incident: agent.Incident | null;
  history: agent.Incident[];
  vault: VaultItem[];
  /** Nearby alerts: the last REAL records downloaded (live bulletins + approved route reports), kept for offline. */
  nearbyCache: { fetchedAt: number | null; records: nearby.AlertRecord[] };
  arrival: ArrivalTimer | null;
  manasu: { at: number; score: number; crisis: boolean }[];
  reports: { id: string; lat: number; lng: number; category: string; severity: number; createdAt: number; note?: string; when?: 'now' | 'earlier' }[];
  smsQueue: { id: string; to: string; body: string; tries: number; status: 'queued' | 'sent' | 'failed'; incidentId: string }[];
  /** what happened to each SOS text, per contact (newest last) */
  smsLog: SmsContactResult[];
  /** vault ids of SOS audio clips that still have to reach the support team (src/platform/evidence-upload.ts) */
  evidenceQueue: string[];
  /** real hospitals, police stations and pharmacies around the last place she looked (src/map/near-help.ts) */
  helpCache: import('../map/near-help').HelpCache | null;
  recent: string[];
  sakhi: SakhiState;
  /** v4 offline-first sync: incidents waiting for the server (never dropped), tracking links the server returned
   *  once per incident, and the contact answers already fed to the coordinator */
  /** v4.2 mobile features: vehicle / trip log (no live cab feed exists), scheme applications she tracks herself
   *  (statuses are what SHE reports), and which notifications she has read */
  trips: { id: string; kind: 'cab' | 'auto' | 'walk' | 'bus'; plate: string; vehicle: string; to: string; startedAt: number; endedAt: number | null; sharedWith: string[] }[];
  applications: { id: string; schemeId: string; status: 'draft' | 'documents_ready' | 'submitted' | 'approved_reported' | 'rejected_reported'; docs: Record<string, boolean>; ref: string; updatedAt: number }[];
  notificationsRead: string[];
  outbox: sync.Outbox;
  trackLinks: Record<string, { name: string; url: string }[]>;
  ackSeen: Record<string, string[]>;
  /** Tracker Scan: tags she marked as her own (never reported as following her) */
  trackerIgnore?: string[];
  /** Hidden Camera Check: what each live scan was pointed at, and whether it raised a red flag (her own field record) */
  glintLog?: { at: number; object: string; flagged: boolean; best: number }[];
  /** Cab Safety: rides she recorded (vehicle photo stays encrypted in the vault; see src/ride/) */
  rides?: import('../ride/types').Ride[];
  /** Maternal care: one pregnancy profile (estimates, never confirmed facts) and her own visit / dose records */
  pregnancy?: import('../care/types').PregnancyProfile | null;
  /** Child care: extra details per child id (birth details, language, reminder choices, dose records) */
  childCare?: Record<string, import('../care/types').ChildCare>;
  /** reminders scheduled on this phone (ids → when), so the same reminder is never scheduled twice */
  careReminders?: Record<string, number>;
}

export const DEFAULT_STATE: AppState = {
  version: 3,
  onboarding: { done: false, step: 0, path: null, skipped: [] },
  profile: { name: '', ageGroup: '', phone: '', sosLang: 'te', home: null, work: null, birthYear: '', hrBaseline: null },
  medical: { blood: '', conditions: '', allergies: '', medicines: '', access: '', pregnant: false, dueDate: '', children: 0, doctor: '', pmjay: '' },
  settings: {
    lang: 'en', theme: 'auto', textScale: 'normal', reduceMotion: false,
    demo: TEST_BUILD, fastDemo: TEST_BUILD, demoPhone: '', useDemoLocation: TEST_BUILD,
    disguise: 'none', codeWord: 'Amma, perugu teesukuravali',
    triggers: { hold: true, voice: true, codeWord: true, shake: false, safeMode: false, wearable: true, widget: true, arrival: true, fall: true },
    sensitivity: 'normal', festivalMode: false, callTarget: '112', siren: false, hapticOnly: false, biometrics: false, backendUrl: '', relay: false, screenOffListening: false, shareEvidence: false, fakeCaller: 'amma',
    watch: { directCalling: false, complicationDetail: false, sessionLimitH: 2, kws: false },
    navRecents: [],
    mapRecents: [],
  },
  contacts: [],
  asha: { name: '', phone: '', share: false },
  children: [],
  vaccineGiven: {},
  pins: { real: null, duress: null, recoveryHash: null },
  pinGuard: { fails: 0, until: 0 },
  duressLock: false,
  incident: null,
  history: [],
  vault: [],
  nearbyCache: { fetchedAt: null, records: [] },
  arrival: null,
  manasu: [],
  reports: [],
  smsQueue: [],
  smsLog: [],
  evidenceQueue: [],
  helpCache: null,
  recent: [],
  sakhi: { save: true, remember: true, speak: true, voice: { en: '', te: '', hi: '' }, rate: 0.95, log: [], session: null, introSeen: false },
  trips: [],
  applications: [],
  notificationsRead: [],
  outbox: [],
  trackLinks: {},
  ackSeen: {},
};

let state: AppState = DEFAULT_STATE;
let loaded = false;
const subs = new Set<() => void>();
let key: Uint8Array | null = null;
const file = () => new File(Paths.document, 'mother-state.enc');

async function deviceKey(): Promise<Uint8Array> {
  if (key) return key;
  let k = await SecureStore.getItemAsync('mother.deviceKey');
  if (!k) {
    k = C.b64.from(C.randomBytes(32));
    await SecureStore.setItemAsync('mother.deviceKey', k, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  }
  key = C.b64.to(k);
  return key;
}

function merge<T>(base: T, saved: Partial<T> | undefined): T {
  if (!saved || typeof saved !== 'object' || Array.isArray(base)) return (saved as T) ?? base;
  const out = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(saved)) {
    const b = (base as Record<string, unknown>)[k];
    out[k] = b && typeof b === 'object' && !Array.isArray(b) && v && typeof v === 'object' && !Array.isArray(v) ? merge(b, v as never) : v;
  }
  return out as T;
}

/** Installs from before demo mode was removed: the saved switch must not keep a real phone in simulation. */
function leaveDemo(s: AppState): AppState {
  if (TEST_BUILD) return s;
  return { ...s, settings: { ...s.settings, demo: false, fastDemo: false, useDemoLocation: false, demoPhone: '' }, incident: s.incident?.demo ? null : s.incident };
}

export async function loadState(): Promise<AppState> {
  if (loaded) return state;
  try {
    const f = file();
    if (f.exists) {
      const blob = JSON.parse(f.textSync()) as C.EncryptedBlob;
      state = leaveDemo(merge(DEFAULT_STATE, C.decryptJSON<AppState>(await deviceKey(), blob)));
    }
  } catch (e) {
    log.warn('store', 'state load failed, starting fresh', e);
    state = DEFAULT_STATE;
  }
  loaded = true;
  subs.forEach((fn) => fn());
  return state;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
async function saveNow() {
  const k = await deviceKey();
  const f = file();
  f.write(JSON.stringify(C.encryptJSON(k, state)));
}
/** Save soon (debounced); `now` for SOS steps, which must survive an app kill. */
export function save(now = false) {
  if (saveTimer) clearTimeout(saveTimer);
  if (now) { saveNow().catch(() => {}); return; }
  saveTimer = setTimeout(() => { saveNow().catch(() => {}); }, 400);
}

export const getState = () => state;
export function update(fn: (s: AppState) => AppState | Partial<AppState>, opts: { now?: boolean } = {}) {
  const next = fn(state);
  state = { ...state, ...next } as AppState;
  subs.forEach((f) => f());
  save(opts.now);
}
export const setSettings = (p: Partial<Settings>) => update((s) => ({ settings: { ...s.settings, ...p } }));

export function subscribe(fn: () => void) { subs.add(fn); return () => { subs.delete(fn); }; }
export function useStore<T>(sel: (s: AppState) => T): T {
  // useSyncExternalStore needs the SAME value back while the store hasn't changed. Selectors that derive a new
  // object (e.g. readinessScore) would otherwise loop forever ("getSnapshot should be cached"). Cache per state.
  const cache = useRef<{ s: AppState | null; v: T }>({ s: null, v: undefined as T });
  const get = () => {
    if (cache.current.s !== state) cache.current = { s: state, v: sel(state) };
    return cache.current.v;
  };
  return useSyncExternalStore(subscribe, get, get);
}
export const isLoaded = () => loaded;

/** DPDP: export everything as a JSON object (the user chooses where to send it). */
export const exportData = () => ({ exportedAt: new Date().toISOString(), app: 'MOTHER:001', version: '3.0.0', data: { ...state, pins: '(hash records not exported)', pinGuard: undefined } });

/** DPDP: erase everything on this phone, including the device key. */
export async function eraseAll() {
  state = DEFAULT_STATE;
  try { file().delete(); } catch { /* no file yet */ }
  await SecureStore.deleteItemAsync('mother.deviceKey');
  await SecureStore.deleteItemAsync('mother.deviceToken');
  key = null;
  subs.forEach((f) => f());
}

export const uid = (p = '') => p + C.token(9);
