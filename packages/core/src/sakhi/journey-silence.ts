// Scenario E (v7): a journey is active and her location updates stop. This module explains the most likely
// reason from the signals the app actually has, and returns the next step allowed by HER configured policy.
// It never concludes that she was attacked: a phone going quiet is ambiguous (tunnel, dead battery, app
// killed by the OS, permission revoked, phone switched off). It never turns on a camera or microphone.
export interface SilenceSignals {
  now: number; lastFixAt: number | null; lastFixAccuracyM?: number | null;
  /** last time the server heard ANY heartbeat from the phone (location or ping) */
  lastHeartbeatAt: number | null;
  lastBatteryPct?: number | null; lastNetwork?: 'none' | 'cell' | 'wifi' | 'unknown';
  locationPermission?: 'always' | 'when_in_use' | 'denied' | 'unknown';
  /** the OS told us the app was terminated / force-stopped (Android) or the watch reports the phone unreachable */
  appTerminated?: boolean;
  watchHeartbeatAt?: number | null; relaySeenAt?: number | null;
  /** she is in a known low-signal stretch (ghat road, tunnel) from the route */
  knownDeadZone?: boolean;
}
export interface SilencePolicy { /** quiet this long → ask her (watch / notification) */ askAfterMs: number; /** quiet this long with no answer → follow her escalation choice */ escalateAfterMs: number; escalation: 'notify_contacts' | 'start_countdown' | 'none' }
export const DEFAULT_SILENCE_POLICY: SilencePolicy = { askAfterMs: 5 * 60_000, escalateAfterMs: 15 * 60_000, escalation: 'notify_contacts' };

export type SilenceCause = 'not_silent' | 'poor_gps' | 'likely_no_signal' | 'likely_battery' | 'permission_lost' | 'app_stopped' | 'alive_via_watch_or_relay' | 'unexplained';
export type SilenceStep = 'none' | 'wait' | 'ask_her' | 'notify_contacts' | 'start_countdown';
export interface SilenceAssessment { cause: SilenceCause; quietMs: number; step: SilenceStep; explain: string }

export function assessSilence(s: SilenceSignals, policy: SilencePolicy = DEFAULT_SILENCE_POLICY): SilenceAssessment {
  const quietMs = s.lastFixAt == null ? Infinity : s.now - s.lastFixAt;
  if (quietMs < 2 * 60_000) return { cause: 'not_silent', quietMs, step: 'none', explain: 'Location is updating.' };
  const alive = [s.watchHeartbeatAt, s.relaySeenAt, s.lastHeartbeatAt].some((t) => t != null && s.now - t < 2 * 60_000);
  let cause: SilenceCause = 'unexplained';
  if (s.locationPermission === 'denied' || s.locationPermission === 'when_in_use') cause = 'permission_lost';
  else if (alive) cause = s.lastHeartbeatAt != null && s.now - s.lastHeartbeatAt < 2 * 60_000 ? 'poor_gps' : 'alive_via_watch_or_relay';
  else if (s.appTerminated) cause = 'app_stopped';
  else if (s.lastBatteryPct != null && s.lastBatteryPct <= 5) cause = 'likely_battery';
  else if (s.knownDeadZone || s.lastNetwork === 'none') cause = 'likely_no_signal';
  const explain: Record<SilenceCause, string> = {
    not_silent: '', poor_gps: 'The phone is online but cannot get a good GPS fix (indoors, tunnel).',
    likely_no_signal: 'The phone probably has no network here; updates will arrive when it reconnects.',
    likely_battery: 'The battery was almost empty; the phone may have switched off.',
    permission_lost: 'Location permission was changed, so the app cannot read her position in the background.',
    app_stopped: 'The app was closed by the system or by someone; it cannot send updates until opened again.',
    alive_via_watch_or_relay: 'Her watch or a nearby phone (Bluetooth relay) still reports in.',
    unexplained: 'No updates and no other signal. This does not mean something happened.',
  };
  let step: SilenceStep = 'wait';
  if (cause === 'poor_gps' || cause === 'alive_via_watch_or_relay') step = quietMs >= policy.askAfterMs ? 'ask_her' : 'wait';
  else if (quietMs >= policy.escalateAfterMs) step = policy.escalation === 'none' ? 'ask_her' : policy.escalation;
  else if (quietMs >= policy.askAfterMs) step = 'ask_her';
  // a known dead zone is given the full escalation window before anyone is told
  if (cause === 'likely_no_signal' && s.knownDeadZone && quietMs < policy.escalateAfterMs * 2 && step !== 'wait') step = 'ask_her';
  return { cause, quietMs, step, explain: explain[cause] };
}
