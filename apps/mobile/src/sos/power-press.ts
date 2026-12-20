// Power button pressed 5 times → the coordinator's 5-second countdown (her PIN stops it). Android never hands the power
// button to an app, but each press turns the screen on or off, and GuardService hears that. Off until she switches it
// on, because many phones have their own 5-press emergency call, which an app can neither see nor stop.
import { AppState } from 'react-native';
import { agent } from '@mother/core';
import { guardNative } from '../../modules/mother-native';
import { getState, subscribe } from '../state/store';
import { guardHold, guardRelease } from './guard';
import { trigger } from './engine';
import { log } from '../platform/log';

export function initPowerPress() {
  if (!guardNative) return () => {};
  const native = guardNative;
  let sub: { remove(): void } | null = null;
  const pressed = agent.pressCounter();
  const onScreen = () => {
    if (!pressed(Date.now())) return;
    const p = getState().incident?.phase;
    if (p === 'countdown' || p === 'active' || p === 'checkin') return;
    log.trace('power', 'five presses');
    trigger('power-button', { origin: 'sensor' }).catch((e) => log.warn('power', 'trigger failed', e));
  };
  const follow = () => {
    const want = Boolean(getState().settings.triggers.power) && getState().onboarding.done;
    // Android only lets the background service start while the app is on screen
    if (want && !sub && AppState.currentState === 'active') { guardHold('power'); sub = native.onScreen(onScreen); }
    else if (!want && sub) { sub.remove(); sub = null; guardRelease('power'); }
  };
  const a = subscribe(follow);
  const b = AppState.addEventListener('change', (st) => { if (st === 'active') follow(); });
  follow();
  return () => { a(); b.remove(); sub?.remove(); sub = null; guardRelease('power'); };
}
