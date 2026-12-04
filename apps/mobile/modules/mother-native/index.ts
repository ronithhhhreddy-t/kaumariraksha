// JS side of the local native module. Every function has a safe fallback so the app also runs where the
// native code is missing (Expo Go, web): the feature then reports itself as unavailable instead of faking it.
import { Platform } from 'react-native';
import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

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
  startDictation(locale: string, silenceSeconds: number): Promise<{ running: boolean; onDevice: boolean; locale: string }>;
  stopDictation(): Promise<boolean>;
  dictationOnDevice(locale: string): boolean;
  mapSearch(query: string, lat: number, lng: number, radiusM: number, limit: number): Promise<Record<string, unknown>>;
  mapPOIs(lat: number, lng: number, radiusM: number, categories: string[], limit: number): Promise<Record<string, unknown>>;
  mapDirections(request: Record<string, unknown>): Promise<Record<string, unknown>>;
  addListener(event: string, fn: (e: never) => void): EventSubscription;
};

const N = requireOptionalNativeModule<Native>('MotherNative');
export const nativeAvailable = Boolean(N);

// Android has its own tiny module (android/…/MotherNativeAndroidModule.kt) with only the PBKDF2 speed-up.
const NA = Platform.OS === 'android' ? requireOptionalNativeModule<Pick<Native, 'pbkdf2'>>('MotherNativeAndroid') : null;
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
  | { type: 'text'; text: string; final: boolean; onDevice: boolean }
  | { type: 'level'; level: number }
  | { type: 'state'; running: boolean; reason?: string; text?: string; onDevice?: boolean; locale?: string };

/** Talk to Sakhi: on-device speech recognition (needs the native build; unavailable in Expo Go / web). */
export const dictation = {
  available: Boolean(N?.startDictation),
  start: async (locale: string, silenceSeconds = 1.4) => {
    if (!N?.startDictation) throw new Error(Platform.OS === 'android' ? 'Talking to Sakhi is not available on Android yet. Type your question; Sakhi can still read answers aloud.' : 'Voice input needs the MOTHER:001 build (not Expo Go).');
    const perm = await N.requestListeningPermissions();
    if (!perm.microphone || !perm.speech) throw new Error('Allow the microphone and speech recognition in Settings to talk to Sakhi.');
    return N.startDictation(locale, silenceSeconds);
  },
  stop: async () => (N?.stopDictation ? N.stopDictation() : true),
  onDevice: (locale: string) => (N?.dictationOnDevice ? N.dictationOnDevice(locale) : false),
  onEvent: (fn: (e: DictationEvent) => void) => N?.addListener('onDictation', fn as (e: never) => void),
};

/** Apple MapKit on the iPhone: place search, points of interest and directions answered by Apple Maps on the device
 *  (no key). null where the native build is missing (Android, Expo Go, web): callers then use the server provider. */
export const mapkit = N?.mapDirections ? {
  search: (query: string, lat: number, lng: number, radiusM = 5000, limit = 20) => N.mapSearch(query, lat, lng, radiusM, limit),
  pois: (lat: number, lng: number, radiusM: number, categories: string[], limit = 25) => N.mapPOIs(lat, lng, radiusM, categories, limit),
  directions: (request: Record<string, unknown>) => N.mapDirections(request),
} : null;
