// Cab Safety: photo → on-device text reading → plate she confirms → encrypted record → SMS to trusted contacts.
// The vehicle photo is encrypted with the evidence key before it touches app storage (same as SOS audio).
// Nothing here claims the cab or driver is tracked: contacts get what she recorded and where she boarded.
import { File, Paths } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import { crypto as C, plateCandidates, rideMessage, rideStatus, selectEmergencyContacts, vehicleFromText, type PlateCandidate, type VehicleGuess } from '@mother/core';
import { getState, update, uid } from '../state/store';
import { photoColour, readText, smsNative } from '../../modules/mother-native';
import { deviceKeyForEvidence } from '../sos/engine';
import { log } from '../platform/log';
import type { Ride, RideShare } from './types';

export const activeRide = (): Ride | null => (getState().rides ?? []).find((r) => r.status === 'active' || (r.status === 'sos' && !r.endedAt)) ?? null;
const put = (id: string, fn: (r: Ride) => Ride) => update((s) => ({ rides: (s.rides ?? []).map((r) => (r.id === id ? fn(r) : r)) }), { now: true });

/** Read plate candidates from a photo. The screen always shows the result for her to confirm or correct. */
export interface PhotoRead { candidates: PlateCandidate[]; text: string; ms?: number; error?: string; vehicle?: VehicleGuess; colour?: { name: string; confidence: number } | null }
/** Everything the phone can read from the cab photo, on the device: plate (OCR), make / model (badge text), colour. */
export async function readPlate(uri: string): Promise<PhotoRead> {
  if (!readText) return { candidates: [], text: '', error: 'Text reading needs the full app build.' };
  const [o, col] = await Promise.all([
    readText(uri).catch((e) => ({ ok: false as const, error: String(e) })),
    photoColour ? photoColour(uri).catch(() => null) : Promise.resolve(null),
  ]);
  const colour = col?.ok && col.name ? { name: col.name, confidence: col.confidence ?? 0 } : null;
  if (!o.ok) return { candidates: [], text: '', error: o.error, colour };
  return { candidates: plateCandidates(o.text, o.confidence || 0.8), text: o.text, ms: o.ms, vehicle: vehicleFromText(o.text), colour };
}

/** Encrypt the photo into the vault; the camera's plain copy is deleted. */
export async function storeVehiclePhoto(uri: string, rideId: string, fix: Ride['boarding']): Promise<string | null> {
  try {
    const src = new File(uri);
    const bytes = src.bytesSync();
    const sha = C.sha256Hex(bytes);
    const { iv, ct } = C.encryptBytes(await deviceKeyForEvidence(), bytes);
    const out = new File(Paths.document, `ride_${rideId}.enc`);
    out.write(ct);
    try { src.delete(); } catch { /* the picker's cache copy may be read-only */ }
    const id = uid('v_');
    update((s) => ({ vault: [{ id, kind: 'photo', title: `Cab photo ${new Date().toLocaleTimeString('en-IN')}`, createdAt: Date.now(), sha256: sha, enc: { v: 1, iv, ct: '' }, file: out.uri, lat: fix?.lat, lng: fix?.lng }, ...s.vault] }), { now: true });
    return id;
  } catch (e) { log.warn('ride', 'photo store failed', e); return null; }
}

export function startRide(r: Omit<Ride, 'id' | 'status' | 'incidentId' | 'shares' | 'endedAt' | 'overdueWarnedAt'>): Ride {
  const ride: Ride = { ...r, id: uid('ride_'), status: 'active', incidentId: null, shares: [], endedAt: null, overdueWarnedAt: null };
  update((s) => ({ rides: [ride, ...(s.rides ?? [])].slice(0, 100) }), { now: true });
  if (ride.expectedArrivalAt) void scheduleOverdue(ride);
  return ride;
}

/** Text the ride to her trusted contacts. Each row shows what the phone network reported, nothing more. */
export async function shareRide(rideId: string): Promise<RideShare[]> {
  const s = getState();
  const ride = (s.rides ?? []).find((r) => r.id === rideId);
  if (!ride) return [];
  const to = selectEmergencyContacts(s.contacts, 5).valid;
  if (!to.length) return [];
  const msg = (s.settings.demo ? '[DEMO] ' : '') + rideMessage({ ...ride, boarding: ride.boarding }, s.profile.name);
  if (!smsNative || s.settings.demo) {
    // demo build and phones without the native SMS module never text real people: the rows say so
    const rows = to.map((c) => ({ key: `${rideId}:${c.phone}`, name: c.name, phone: c.phone, status: 'not_sent' as const, detail: s.settings.demo ? 'Demo mode: not sent' : 'SMS not available on this phone', at: Date.now() }));
    put(rideId, (r) => ({ ...r, shares: rows }));
    return rows;
  }
  const res = await smsNative.sendBatch(rideId, msg, to.map((c) => ({ name: c.name, phone: c.phone, key: `${rideId}:${c.phone}` })), true);
  const rows = res.map((x) => ({ key: x.key, name: x.name, phone: x.phone, status: x.status, detail: x.detail, at: x.at }));
  put(rideId, (r) => ({ ...r, shares: rows }));
  return rows;
}

let sub: { remove(): void } | null = null;
/** Keep share rows in step with the phone's Sent / Delivered reports. */
export function watchRideSms() {
  if (sub || !smsNative) return;
  sub = smsNative.onStatus((e) => {
    const rideId = e.key.split(':')[0];
    if (!rideId.startsWith('ride_')) return;
    put(rideId, (r) => ({ ...r, shares: r.shares.map((x) => (x.key === e.key ? { ...x, status: e.status, detail: e.detail, at: e.at } : x)) }));
  });
}

export function endRide(rideId: string, how: 'arrived' | 'cancelled') {
  put(rideId, (r) => ({ ...r, status: r.status === 'sos' ? 'sos' : how, endedAt: Date.now() }));
  void Notifications.cancelScheduledNotificationAsync(`ride-overdue-${rideId}`).catch(() => {});
}

/** Called when an SOS starts during a ride: the ride is linked to the incident and the vehicle goes into the SOS text. */
export function linkRideToSos(incidentId: string): string {
  const r = activeRide();
  if (!r) return '';
  put(r.id, (x) => ({ ...x, status: 'sos', incidentId }));
  return ` Cab: ${r.plate}${r.model ? ` ${r.model}` : ''}${r.colour ? ` ${r.colour}` : ''}.`;
}

/** Missed-arrival warning: a local notification at expected arrival + 10 min that asks her if she is OK. It does not
 *  start an SOS by itself; tapping it opens the ride screen where she can mark arrived or press SOS. */
async function scheduleOverdue(r: Ride) {
  if (!r.expectedArrivalAt) return;
  const at = r.expectedArrivalAt + 10 * 60_000;
  if (at <= Date.now()) return;
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: `ride-overdue-${r.id}`,
      content: { title: 'Have you reached?', body: `Your ride ${r.plate} was expected by now. Tap to mark arrived, or get help.`, data: { url: '/(tabs)/map/ride' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
    });
  } catch (e) { log.warn('ride', 'overdue reminder', e); }
}

export const rideState = (r: Ride, now = Date.now()) => rideStatus(r, now);
