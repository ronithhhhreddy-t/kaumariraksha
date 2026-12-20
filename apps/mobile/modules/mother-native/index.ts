// JS side of the local native module. Every function has a safe fallback so the app also runs where the
// native code is missing (Expo Go, web): the feature then reports itself as unavailable instead of faking it.
import { Platform } from 'react-native';
import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

export type BleState = 'on' | 'off' | 'denied' | 'unsupported' | 'resetting' | 'unknown';
export interface BleAdvertRaw { id: string; name?: string | null; rssi: number; serviceUuids?: string[]; serviceData?: Record<string, string>; manufacturer?: { id: number; hex: string }[] }
export interface AndroidPrivacyReport {
  screenLock: boolean;
  accessibilityServices: { package: string; label: string }[];
  deviceAdmins: { package: string; label: string }[];
  usbDebugging: boolean;
  developerOptions: boolean;
  unknownSourcesForThisApp: boolean;
}
export interface SoundFrame { scream: number; speaker: number; label: string; loudness: number; classes: Record<string, number>; keyword: string | null; keywordConf: number; t: number }
export interface Transcript { text: string; final: boolean; alts: string[]; onDevice: boolean }
export interface WatchState { supported: boolean; activated?: boolean; paired?: boolean; installed?: boolean; reachable?: boolean }
export type WatchMessage = Record<string, unknown> & { type?: string; id?: string };

type Native = {
  pbkdf2(password: string, saltB64: string, iterations: number, length: number): Promise<string>;
  watchState(): WatchState;
  watchDrain(): WatchMessage[];
  watchSend(message: Record<string, unknown>): Promise<'sent' | 'queued' | 'unsupported' | 'no-watch-app'>;
  watchUpdateContext(context: Record<string, unknown>): boolean;
  requestListeningPermissions(): Promise<{ microphone: boolean; speech: boolean }>;
  startListening(options: { speechLocale?: string; speech?: boolean }): Promise<{ running: boolean; kws?: boolean; speech?: boolean; onDevice?: boolean }>;
  stopListening(): Promise<boolean>;
  listenerInfo(): { kwsModel: boolean; builtinClassifier: boolean; speechLocales: string[]; onDevice: Record<string, boolean> };
  startDictation(locale: string, silenceSeconds: number, grammar?: string | null): Promise<{ running: boolean; onDevice: boolean; locale: string }>;
  stopDictation(): Promise<boolean>;
  dictationOnDevice(locale: string): boolean;
  mapSearch(query: string, lat: number, lng: number, radiusM: number, limit: number): Promise<Record<string, unknown>>;
  mapPOIs(lat: number, lng: number, radiusM: number, categories: string[], limit: number): Promise<Record<string, unknown>>;
  mapDirections(request: Record<string, unknown>): Promise<Record<string, unknown>>;
  startBleScan(): Promise<{ running: boolean; state?: BleState }>;
  stopBleScan(): Promise<boolean>;
  relayStart(): Promise<RelayRadioState>;
  relayStop(): Promise<boolean>;
  relayState(): RelayRadioState;
  relayConnect(peer: string): Promise<{ ok: boolean; maxFrame: number; error?: string }>;
  relayWrite(peer: string, frameB64: string): Promise<{ ok: boolean; error?: string }>;
  relayNotify(peer: string, frameB64: string): Promise<boolean>;
  readText(uri: string): Promise<OcrRaw>;
  addListener(event: string, fn: (e: never) => void): EventSubscription;
};
export type OcrRaw = { ok: true; text: string; engine: string; confidence: number; langHints?: string[]; ms?: number } | { ok: false; error: string };
export type RelayRadioState = { running: boolean; central?: BleState; peripheral?: BleState; error?: string };

const N = requireOptionalNativeModule<Native>('MotherNative');
export const nativeAvailable = Boolean(N);

// Android has its own module (android/…/MotherNativeAndroidModule.kt): PBKDF2, Tracker Scan, Privacy Check,
// Relay radio, ML Kit OCR, native SmsManager, offline voice SOS, power-button helper & WorkManager care reminders.
export interface SmsNativeStatus {
  permissionGranted: boolean; airplaneMode: boolean; hasSim: boolean; simState: number; serviceState: number; canSendSms: boolean;
  /** can text by itself once the radio is back (airplane mode only delays it) */
  smsCapable?: boolean;
  cellular?: 'in_service' | 'emergency_only' | 'no_service' | 'no_sim' | 'off';
  wifi?: boolean; cellularData?: boolean; internet?: boolean; emergencyDialler?: boolean;
}
export interface SmsNativeEvent { key: string; name: string; phone: string; status: 'queued' | 'sent_to_carrier' | 'delivered' | 'failed' | 'skipped'; detail: string; at: number }
export interface GuardState { running: boolean; error: string | null; microphone: boolean; screenOn: boolean; batteryUnrestricted: boolean; fullScreen: boolean; notifications: boolean }
export type PackState = 'installed' | 'downloading' | 'available' | 'unsupported' | 'unknown';
export interface SpeechSupport { onDeviceService: boolean; anyService: boolean; known: boolean; languages: Record<string, PackState>; error?: string }
export interface TtsVoice { name: string; locale: string; quality: number; network: boolean; installed: boolean }
export interface VoiceSosInfo { engine: string; available: boolean; onDeviceRecognitionAvailable: boolean; microphoneGranted: boolean; supportedLocales: string[]; pluggableBackends: string[] }
/** engine 'vosk-te': the bundled offline Telugu model. Its `text` is the help-word grammar's transcript and `free` the
 *  free-form transcript of the same audio (final results only); decide with core understandTeluguPair, never on partials. */
export interface VoiceSosTranscript { text: string; alts: string[]; final: boolean; locale: string; onDevice: boolean; at: number; engine?: 'vosk-te'; free?: string; conf?: number }
export type TeluguOfflineStatus = { bundled: boolean; ready: boolean; loading: boolean; error: string | null; model: string; licence: string; unpackedBytes: number; ok?: boolean };
export interface VoiceSosState { running: boolean; listening: boolean; error?: string; locale: string; onDevice: boolean }
export interface PowerButtonInfo { directAppInterceptionSupported: boolean; reason: string; nativeSettingsAvailable: boolean; recommendedAction: string }
export interface DeviceSensorInfo { hasIrBlaster: boolean; irBlasterReceiveSupported: boolean; irNote: string; hasTorch: boolean; torchOn: boolean }
type NativeAndroid = Pick<Native, 'pbkdf2' | 'startBleScan' | 'stopBleScan' | 'addListener' | 'relayStart' | 'relayStop' | 'relayState' | 'relayConnect' | 'relayWrite' | 'relayNotify' | 'readText' | 'startDictation' | 'stopDictation' | 'dictationOnDevice' | 'requestListeningPermissions'> & {
  bleState(): BleState;
  privacyChecks(): AndroidPrivacyReport;
  smsStatus(): SmsNativeStatus;
  guardStart(title: string, text: string, holdCpu: boolean): Promise<GuardState>; guardStop(): Promise<boolean>; guardState(): GuardState;
  guardAlert(title: string, text: string): Promise<boolean>; guardClearAlert(): Promise<boolean>; ring(on: boolean): Promise<boolean>; openSystemSetting(which: string): boolean;
  speechSupport(): Promise<SpeechSupport>; downloadSpeechPack(locale: string): boolean;
  ttsVoices(lang: string): Promise<TtsVoice[]>; ttsSpeak(id: string, text: string, locale: string, voice: string, rate: number, pitch: number): Promise<boolean>; ttsStop(): Promise<boolean>; callAudio(mode: 'off' | 'earpiece' | 'speaker'): Promise<string>;
  sendSosSmsBatch(incidentId: string, message: string, contacts: { name: string; phone: string; key?: string }[], retryFailed: boolean): Promise<SmsNativeEvent[]>;
  clearSmsIncident(incidentId: string): boolean;
  voiceSosInfo(): VoiceSosInfo;
  startVoiceSos(locale: string, grammar: string | null): Promise<{ running: boolean; locale?: string; onDevice?: boolean; error?: string; engine?: string }>;
  teluguOfflineStatus(): TeluguOfflineStatus; prepareTeluguOffline(): Promise<TeluguOfflineStatus>;
  stopVoiceSos(): Promise<boolean>;
  powerButtonStatus(): PowerButtonInfo;
  openEmergencySosSettings(): { opened: boolean; action?: string; error?: string };
  sensorCapabilities(): DeviceSensorInfo;
  setTorch(on: boolean): { ok: boolean; torchOn: boolean; error?: string };
  openAssistantSettings(): { opened: boolean; action?: string; error?: string };
  scheduleCareReminders(reminders: { id: string; title: string; body: string; at: number }[]): Promise<{ scheduled: number; skippedPast: number; engine: string }>;
  cancelCareReminders(): Promise<boolean>;
  cancelCareReminderIds?(ids: string[]): Promise<number>;
};
const NA = Platform.OS === 'android' ? requireOptionalNativeModule<NativeAndroid>('MotherNativeAndroid') : null;
const P = N ?? NA;
export const pbkdf2Native = P ? (pw: string, saltB64: string, it: number, len: number) => P.pbkdf2(pw, saltB64, it, len) : null;

export const watch = {
  state: (): WatchState => (N ? N.watchState() : { supported: false }),
  drain: (): WatchMessage[] => (N ? N.watchDrain() : []),
  send: async (m: Record<string, unknown>) => (N ? N.watchSend(m) : 'unsupported'),
  updateContext: (c: Record<string, unknown>) => (N ? N.watchUpdateContext(c) : false),
  onMessage: (fn: (m: WatchMessage) => void) => N?.addListener('onWatchMessage', fn as (e: never) => void),
  onState: (fn: (s: WatchState) => void) => N?.addListener('onWatchState', fn as (e: never) => void),
};

export const listener = {
  available: nativeAvailable,
  info: () => (N ? N.listenerInfo() : { kwsModel: false, builtinClassifier: false, speechLocales: [], onDevice: {} }),
  requestPermissions: async () => (N ? N.requestListeningPermissions() : { microphone: false, speech: false }),
  start: async (o: { speechLocale?: string; speech?: boolean } = {}) => (N ? N.startListening(o) : { running: false }),
  stop: async () => (N ? N.stopListening() : true),
  onFrame: (fn: (f: SoundFrame) => void) => N?.addListener('onSoundFrame', fn as (e: never) => void),
  onTranscript: (fn: (t: Transcript) => void) => N?.addListener('onTranscript', fn as (e: never) => void),
  onState: (fn: (s: { running: boolean; error?: string }) => void) => N?.addListener('onListenerState', fn as (e: never) => void),
};

export type DictationEvent =
  | { type: 'text'; text: string; final: boolean; onDevice: boolean; engine?: 'vosk-te'; conf?: number }
  | { type: 'level'; level: number }
  | { type: 'state'; running: boolean; reason?: string; text?: string; onDevice?: boolean; locale?: string; engine?: 'vosk-te' };

/** Talk to Sakhi / Voice Rights Q&A: on-device speech recognition on BOTH iOS and Android (unavailable in Expo Go / web). */
const D = N?.startDictation ? N : NA?.startDictation ? NA : null;
export const dictation = {
  available: Boolean(D?.startDictation),
  /** grammar (Android, Telugu offline only): a phrase list for the bundled Vosk model, which is poor at free speech */
  start: async (locale: string, silenceSeconds = 1.4, grammar?: string[]) => {
    if (!D?.startDictation) throw new Error('Voice input needs the MOTHER:001 native build (not Expo Go or web).');
    if (Platform.OS === 'android') {
      const { requestRecordingPermissionsAsync } = await import('expo-audio');
      const res = await requestRecordingPermissionsAsync();
      if (!res.granted) throw new Error('Allow the microphone permission in Settings to talk to Sakhi.');
    } else {
      const perm = await D.requestListeningPermissions();
      if (!perm.microphone || !perm.speech) throw new Error('Allow the microphone and speech recognition in Settings to talk to Sakhi.');
    }
    return Platform.OS === 'android' ? D.startDictation(locale, silenceSeconds, grammar ? JSON.stringify(grammar) : null) : D.startDictation(locale, silenceSeconds);
  },
  stop: async () => (D?.stopDictation ? D.stopDictation() : true),
  onDevice: (locale: string) => (D?.dictationOnDevice ? D.dictationOnDevice(locale) : false),
  onEvent: (fn: (e: DictationEvent) => void) => D?.addListener('onDictation', fn as (e: never) => void),
};

/** Apple MapKit on the iPhone: place search, points of interest and directions answered by Apple Maps on the device
 *  (no key). null where the native build is missing (Android, Expo Go, web): callers then use the server provider. */
export const mapkit = N?.mapDirections ? {
  search: (query: string, lat: number, lng: number, radiusM = 5000, limit = 20) => N.mapSearch(query, lat, lng, radiusM, limit),
  pois: (lat: number, lng: number, radiusM: number, categories: string[], limit = 25) => N.mapPOIs(lat, lng, radiusM, categories, limit),
  directions: (request: Record<string, unknown>) => N.mapDirections(request),
} : null;

/** Tracker Scan: a plain Bluetooth LE scan. The native side reports advertisements in one-second batches;
 *  packages/core/src/tracker.ts decides what is a tracker. null where there is no native build (Expo Go, web). */
const B = N?.startBleScan ? N : NA?.startBleScan ? NA : null;
export const ble = B ? {
  start: () => B.startBleScan(),
  stop: () => B.stopBleScan(),
  onAdverts: (fn: (a: BleAdvertRaw[]) => void) => B.addListener('onBleScan', ((e: { adverts: BleAdvertRaw[] }) => fn(e.adverts)) as (e: never) => void),
  onState: (fn: (s: { running: boolean; state: BleState; error?: string }) => void) => B.addListener('onBleState', fn as (e: never) => void),
} : null;

/** Offline SOS relay radio (RelayRadio.swift / RelayRadio.kt): moves opaque frames between nearby MOTHER:001
 *  phones. All checks live in @mother/core (RelayNode). null without a native build or on an old binary. */
const R = N?.relayStart ? N : NA?.relayStart ? NA : null;
export const relayRadio = R ? {
  start: () => R.relayStart(),
  stop: () => R.relayStop(),
  state: () => R.relayState(),
  connect: (peer: string) => R.relayConnect(peer),
  write: (peer: string, frameB64: string) => R.relayWrite(peer, frameB64),
  notify: (peer: string, frameB64: string) => R.relayNotify(peer, frameB64),
  onPeer: (fn: (p: { id: string; rssi: number }) => void) => R.addListener('onRelayPeer', fn as (e: never) => void),
  onFrame: (fn: (f: { from: string; data: string; via: 'write' | 'notify' }) => void) => R.addListener('onRelayFrame', fn as (e: never) => void),
  onState: (fn: (s: RelayRadioState) => void) => R.addListener('onRelayState', fn as (e: never) => void),
} : null;

/** Phone Privacy Check (Android only): accessibility services, device admins, USB debugging, screen lock. */
export const androidPrivacyChecks = NA?.privacyChecks ? () => NA.privacyChecks() : null;

/** On-device OCR (Apple Vision / ML Kit). null where the native code is missing (Expo Go, web). */
export const readText = P ? (uri: string): Promise<OcrRaw> => P.readText(uri) : null;
/** Main colour of a photo's centre (Android, Cab Safety). An estimate she confirms. */
export const photoColour = Platform.OS === 'android' && (P as unknown as { photoColour?: unknown })?.photoColour ? (uri: string): Promise<{ ok: boolean; name?: string; confidence?: number; error?: string }> => (P as unknown as { photoColour(u: string): Promise<{ ok: boolean; name?: string; confidence?: number; error?: string }> }).photoColour(uri) : null;

/** R1.3: Android native SmsManager with honest Sent/Delivered callbacks. null on iOS/Expo Go/web. */
export const smsNative = NA?.sendSosSmsBatch ? {
  status: () => NA.smsStatus(),
  sendBatch: (incidentId: string, message: string, contacts: { name: string; phone: string; key?: string }[], retryFailed = false) =>
    NA.sendSosSmsBatch(incidentId, message, contacts, retryFailed),
  clearIncident: (incidentId: string) => NA.clearSmsIncident(incidentId),
  onStatus: (fn: (e: SmsNativeEvent) => void) => NA.addListener('onSmsStatus', fn as (e: never) => void),
} : null;

/** R1.1 / R1.2: Android offline voice SOS (SpeechRecognizer EXTRA_PREFER_OFFLINE). null on iOS/Expo Go/web. */
export const voiceSosNative = NA?.startVoiceSos ? {
  info: () => NA.voiceSosInfo(),
  /** Telugu uses the bundled offline model when a grammar is passed (see startHelpWords in src/sos/listening.ts). */
  start: (locale: string, grammar?: string[]) => NA.startVoiceSos(locale, grammar ? JSON.stringify(grammar) : null),
  stop: () => NA.stopVoiceSos(),
  teluguOffline: () => (NA.teluguOfflineStatus ? NA.teluguOfflineStatus() : null),
  prepareTelugu: () => (NA.prepareTeluguOffline ? NA.prepareTeluguOffline() : Promise.resolve(null)),
  onTranscript: (fn: (e: VoiceSosTranscript) => void) => NA.addListener('onVoiceSosTranscript', fn as (e: never) => void),
  onState: (fn: (e: VoiceSosState) => void) => NA.addListener('onVoiceSosState', fn as (e: never) => void),
} : null;

/** Android: foreground service + wake lock + lock-screen countdown (GuardService.kt). null elsewhere. */
export const guardNative = NA?.guardStart ? {
  start: (title: string, text: string, holdCpu: boolean) => NA.guardStart(title, text, holdCpu),
  stop: () => NA.guardStop(),
  state: () => NA.guardState(),
  alert: (title: string, text: string) => NA.guardAlert(title, text),
  clearAlert: () => NA.guardClearAlert(),
  ring: (on: boolean) => NA.ring(on),
  openSetting: (which: 'battery' | 'full-screen' | 'app' | 'location' | 'tts' | 'tts-install') => NA.openSystemSetting(which),
  onScreen: (fn: (e: { on: boolean }) => void) => NA.addListener('onGuardScreen', fn as (e: never) => void),
} : null;

/** Android: which languages the phone can recognise without internet, and starting a download. */
export const speechPacks = NA?.speechSupport ? { support: () => NA.speechSupport(), download: (locale: string) => NA.downloadSpeechPack(locale) } : null;

/** Android: the phone's own text to speech with a real "finished" event and call audio routing (CallVoice.kt). */
export const ttsNative = NA?.ttsSpeak ? {
  voices: (lang: string) => NA.ttsVoices(lang),
  speak: (id: string, text: string, locale: string, voice: string, rate: number, pitch: number) => NA.ttsSpeak(id, text, locale, voice, rate, pitch),
  stop: () => NA.ttsStop(),
  route: (mode: 'off' | 'earpiece' | 'speaker') => NA.callAudio(mode),
  onEvent: (fn: (e: { id: string; type: 'start' | 'done' | 'error' | 'stopped' }) => void) => NA.addListener('onTts', fn as (e: never) => void),
} : null;

/** R1.5: Compliant 5-power-button Emergency SOS settings helper. */
export const powerButtonHelper = NA?.powerButtonStatus ? {
  status: () => NA.powerButtonStatus(),
  openSettings: () => NA.openEmergencySosSettings(),
} : {
  status: (): PowerButtonInfo => ({
    directAppInterceptionSupported: false,
    reason: Platform.OS === 'ios'
      ? 'iOS handles Side Button emergency presses natively via Emergency SOS (5x side button) and Action Button / Apple Watch shortcuts.'
      : 'Not available outside native Android build.',
    nativeSettingsAvailable: false,
    recommendedAction: Platform.OS === 'ios'
      ? 'Enable Emergency SOS in Settings > Emergency SOS or bind a Shortcut to the Action Button / Apple Watch.'
      : 'Use the long-press SOS button inside the app.',
  }),
  openSettings: () => ({ opened: false, error: 'Not supported on this platform' }),
};

/** R2.2: Android WorkManager offline reminder scheduler (survives reboot & app updates). */
export const careReminderScheduler = NA?.scheduleCareReminders ? {
  schedule: (reminders: { id: string; title: string; body: string; at: number }[]) => NA.scheduleCareReminders(reminders),
  cancelAll: () => NA.cancelCareReminders(),
  cancel: (ids: string[]) => (NA.cancelCareReminderIds ? NA.cancelCareReminderIds(ids) : Promise.resolve(0)),
} : null;

/** Hardware helpers: honest IR blaster capability check, native torch toggle, and Android Default Assistant settings. */
export const deviceTools = {
  capabilities: (): DeviceSensorInfo => (NA?.sensorCapabilities ? NA.sensorCapabilities() : {
    hasIrBlaster: false,
    irBlasterReceiveSupported: false,
    irNote: Platform.OS === 'ios'
      ? 'iPhones do not include an IR blaster. Use the camera IR-dot check, torch glint, and magnetic sweep.'
      : 'Hardware capability check requires the native Android build.',
    hasTorch: false,
    torchOn: false,
  }),
  setTorch: (on: boolean) => (NA?.setTorch ? NA.setTorch(on) : { ok: false, torchOn: false, error: 'Use your phone Quick Settings / Control Centre to turn on the torch.' }),
  openAssistantSettings: () => (NA?.openAssistantSettings ? NA.openAssistantSettings() : { opened: false, error: 'Available on Android native build only.' }),
  available: Boolean(NA?.sensorCapabilities),
};
