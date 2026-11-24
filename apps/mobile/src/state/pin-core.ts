import { verifyPin as coreVerify, crypto as C, type PinResult } from '@mother/core';
import { getState, update } from './store';

export type { PinResult };

/** Checks against the stored normal + SOS PIN records with the persisted throttle. */
export async function verifyPin(pin: string): Promise<PinResult> {
  const s = getState();
  const { result, guard } = await coreVerify(pin, s.pins, s.pinGuard, Date.now());
  update(() => ({ pinGuard: guard }), { now: true });
  return result;
}

export const makePinRecordFor = (pin: string) => C.makePinRecord(pin);
export const lockedSeconds = () => Math.ceil(Math.max(0, getState().pinGuard.until - Date.now()) / 1000);
