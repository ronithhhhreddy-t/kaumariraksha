// Offline SOS relay on this phone. OFF by default; she switches it on (Protect → SOS → Bluetooth relay).
// The native radio (RelayRadio.swift / .kt) only moves bytes; RelayNode (@mother/core) does framing, NACKs,
// signature / expiry / hop / replay / rate checks and store-and-forward; the server inbox (relay-inbox Edge
// Function) is the only place a packet is opened. Honest limits: it helps only when another phone with
// MOTHER:001 and relay ON is in Bluetooth range (~10–50 m) and its OS lets the app run; it never reaches 112.
import * as SecureStore from 'expo-secure-store';
import { PermissionsAndroid, Platform } from 'react-native';
import { RelayNode, crypto as C, relay, type RelayRadioPort } from '@mother/core';
import { relayRadio } from '../../modules/mother-native';
import { backendBase, backendHeaders, callFunction, extra } from '../platform/backend';
import { deviceToken } from '../platform/sync';
import { getState, setSettings } from '../state/store';

const KEY = 'mother.relay.ed25519.v1';
let node: RelayNode | null = null;
let subs: { remove(): void }[] = [];
let timer: ReturnType<typeof setInterval> | null = null;
let keyRegistered = false;

export const relayAvailable = () => Boolean(relayRadio);
// iOS reports running before Core Bluetooth answers, so the radio only counts once Bluetooth itself is on.
export const relayRunning = () => { const st = relayRadio?.state(); return Boolean(node && st?.running && st.central === 'on'); };
export const relayBluetooth = () => relayRadio?.state().central ?? 'unknown';
export const relayKeyRegistered = () => keyRegistered;
export const relayStats = () => node?.stats ?? null;
const inboxKey = () => extra.relayInboxPublicKey || '';

async function signingKeys(): Promise<{ secret: string; public: string }> {
  const raw = await SecureStore.getItemAsync(KEY);
  if (raw) return JSON.parse(raw);
  const k = relay.makeSigningKeys();
  await SecureStore.setItemAsync(KEY, JSON.stringify(k), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return k;
}

async function androidPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 31) return true;
  const P = PermissionsAndroid.PERMISSIONS;
  const r = await PermissionsAndroid.requestMultiple([P.BLUETOOTH_SCAN, P.BLUETOOTH_ADVERTISE, P.BLUETOOTH_CONNECT]);
  return Object.values(r).every((v) => v === PermissionsAndroid.RESULTS.GRANTED);
}

/** While online: tell the server this phone's relay signing key (proved by the device credential). Without it the
 *  server refuses her relayed SOS as "unknown device" — so the switch says whether this has happened. */
export async function registerRelayKey(): Promise<boolean> {
  const base = backendBase();
  if (!base) return false;
  const k = await signingKeys();
  const res = await fetch(`${base}/rest/v1/rpc/register_relay_key`, {
    method: 'POST', headers: backendHeaders(),
    body: JSON.stringify({ p_device_token: await deviceToken(), p_public_key: k.public, p_platform: Platform.OS === 'android' ? 'android' : 'ios', p_demo: getState().settings.demo }),
  }).catch(() => null);
  keyRegistered = Boolean(res?.ok) || keyRegistered;
  return Boolean(res?.ok);
}

/** Post one carried packet to the server inbox. 400/403 = refused for good (expired, forged): stop carrying it. */
async function upload(p: relay.RelayPacket): Promise<boolean> {
  const r = await callFunction<{ ok: boolean }>('relay-inbox', p, 8000);
  return Boolean(r && (r.ok || r.status === 400 || r.status === 403));
}

export async function startRelay(): Promise<{ ok: boolean; reason?: string }> {
  const radio = relayRadio;
  if (!radio) return { ok: false, reason: 'needs the native app build' };
  if (!(await androidPermissions())) { setSettings({ relay: false }); return { ok: false, reason: 'Bluetooth permission was not given' }; }
  if (!node) {
    const port: RelayRadioPort = {
      connect: (peer) => radio.connect(peer),
      write: (peer, f) => radio.write(peer, C.b64.from(f)),
      notify: (peer, f) => radio.notify(peer, C.b64.from(f)),
    };
    const n = new RelayNode(port, { upload });
    node = n;
    subs = [radio.onPeer((p) => n.onPeer(p.id)), radio.onFrame((f) => void n.onFrame(f.from, C.b64.to(f.data)))];
    timer = setInterval(() => { if (backendBase()) void n.upload(); }, 30_000);
  }
  let st = await radio.start();
  for (let i = 0; i < 15 && st.running && (st.central ?? 'unknown') === 'unknown'; i++) { await new Promise((r) => setTimeout(r, 200)); st = radio.state(); }
  if (st.central === 'unsupported' || st.central === 'denied') {
    await stopRelay();
    setSettings({ relay: false }); // also covers the auto-start at launch
    return { ok: false, reason: st.central === 'denied' ? 'Bluetooth permission was not given' : 'This device has no Bluetooth for the relay' };
  }
  if (st.running) void registerRelayKey();
  return st.running ? { ok: true } : { ok: false, reason: st.error ?? `Bluetooth is ${st.central ?? 'off'}` };
}

export async function stopRelay() {
  subs.forEach((s) => s.remove());
  subs = [];
  if (timer) clearInterval(timer);
  timer = null;
  node = null;
  await relayRadio?.stop();
}

/** The SOS planner's relay_ble step: seal her SOS for the server inbox and hand it to the relay. Never "sent". */
export async function relaySos(inc: { id: string; kind: 'safety' | 'medical'; silent: boolean; fix: { lat: number; lng: number; acc?: number | null } | null; battery: number | null }): Promise<{ ok: boolean; note: string }> {
  if (!node || !relayRunning()) return { ok: false, note: 'Bluetooth relay is off' };
  const inboxPublic = inboxKey();
  if (!inboxPublic) return { ok: false, note: 'This build has no relay inbox key' };
  const [k, token] = [await signingKeys(), await deviceToken()];
  const packet = relay.sealSosPacket(
    { incidentId: inc.id, kind: inc.kind, silent: inc.silent, lat: inc.fix?.lat ?? null, lng: inc.fix?.lng ?? null, acc: inc.fix?.acc ?? null, t: Date.now(), battery: inc.battery },
    { originId: token.split('.')[0], signSecret: k.secret, inboxPublic, now: Date.now() });
  node.originate(packet);
  return { ok: true, note: keyRegistered
    ? 'Sealed SOS handed to the Bluetooth relay — it helps only if a nearby MOTHER:001 phone with relay on carries it to the internet'
    : 'Sealed SOS handed to the Bluetooth relay, but this phone never registered its relay key online, so the server may refuse it' };
}
