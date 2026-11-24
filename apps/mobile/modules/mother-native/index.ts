// JS side of the local native module. Every function has a safe fallback so the app also runs where the
// native code is missing (Expo Go, web): the feature then reports itself as unavailable instead of faking it.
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
  addListener(event: string, fn: (e: never) => void): EventSubscription;
};

const N = requireOptionalNativeModule<Native>('MotherNative');
export const nativeAvailable = Boolean(N);

export const pbkdf2Native = N ? (pw: string, saltB64: string, it: number, len: number) => N.pbkdf2(pw, saltB64, it, len) : null;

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
