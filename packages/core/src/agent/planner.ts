// The planner: given the incident and the phone's situation (network, signal, battery, platform…), build a
// visible, ordered plan of tool calls with a reason for each. Deterministic and pure — the LLM never
// chooses tools. Example output for "no data, weak signal" on Android:
//   SMS contact 1 now, retry every 30 s · call 112 when signal ≥ 2 bars · location every 60 s · BLE relay on
import type { Env, Incident, Plan, PlanStep } from './types.ts';
import { targetAt } from '../ladder.ts';

export const EMERGENCY_NUMBERS = new Set(['112', '100', '101', '102', '108', '181', '1098', '1930', '14416', '15100', '1091']);

/** Demo mode: every real number becomes the test number, emergency numbers are never dialled. */
export function routeNumber(number: string, env: Pick<Env, 'demo' | 'demoPhone'>): { number: string | null; simulated: boolean; note: string } {
  if (!env.demo) return { number, simulated: false, note: '' };
  if (env.demoPhone) return { number: env.demoPhone, simulated: false, note: `Demo: sent to your test number instead of ${number}` };
  return { number: null, simulated: true, note: EMERGENCY_NUMBERS.has(number) ? `Demo: ${number} is never dialled — simulated` : `Demo: simulated (no test number set)` };
}

export function locationInterval(env: Env): number {
  if (env.battery != null && env.battery < 0.15 && !env.charging) return 60_000;
  if (env.network === 'none' || env.network === '2g' || (env.signalBars != null && env.signalBars <= 1)) return 30_000;
  return 5_000;
}

const poorData = (env: Env) => env.network === 'none' || env.network === '2g' || env.network === 'unknown';
const noSignal = (env: Env) => env.network === 'none' && (env.signalBars ?? 0) === 0;

export function emergencyNumberFor(inc: Pick<Incident, 'kind'>, env: Env): string {
  if (inc.kind === 'medical') return env.pregnantOrInfant ? '102' : '108';
  return '112';
}

export function buildPlan(inc: Pick<Incident, 'kind' | 'silent' | 'contacts' | 'ladder'>, env: Env): Plan {
  const steps: PlanStep[] = [];
  const notes: string[] = [];
  const locMs = locationInterval(env);
  const first = inc.contacts.length ? targetAt(inc.ladder?.index ?? 0, inc.contacts) : null;
  const emergency = emergencyNumberFor(inc, env);
  // No mobile network (airplane mode, no SIM, no coverage): ordinary calls and SMS cannot leave the phone. Texts stay
  // queued and go out by themselves the moment the network returns; Wi-Fi internet, if any, carries the server alert.
  const cellDown = env.airplane === true || env.cellular === 'off' || env.cellular === 'no_service' || env.cellular === 'no_sim' || env.cellular === 'emergency_only';
  if (env.cellular || env.airplane != null) {
    notes.push(`Network at SOS: ${env.airplane ? 'airplane mode ON' : `mobile ${String(env.cellular ?? 'unknown').replace('_', ' ')}`} · ${env.wifiInternet ? 'Wi-Fi internet available' : 'no Wi-Fi internet'}`);
  }
  if (cellDown) notes.push(`${env.airplane ? 'Airplane mode' : 'No mobile network'}: SMS are queued (not sent) and go out automatically when the mobile network is back.${env.wifiInternet ? ' The server alert goes over Wi-Fi now.' : ''} Ordinary calls cannot connect; Android's own dialler can still call ${emergency}.`);

  // 1. location — always first, never blocked by GPS (last known / network fix is used and labelled)
  steps.push({ id: 'location', tool: 'share_location', args: { intervalMs: locMs }, when: 'now',
    reason: locMs === 60_000 ? 'Battery below 15% — location every 60 s to save power' : locMs === 30_000 ? 'Poor or no data — location every 30 s' : 'Good network — live location every 5 s' });

  // 2. evidence
  if (env.battery != null && env.battery <= 0.05 && !env.charging) {
    notes.push('Battery at 5% or less: recording skipped so the last location can still be sent');
  } else {
    steps.push({ id: 'record', tool: 'record_audio', args: { chunkMs: 5000, upload: env.backend && !poorData(env) }, when: 'now',
      reason: env.backend && !poorData(env) ? 'Encrypted audio evidence in 15-second clips; sent to the support team only if you allowed it' : 'Encrypted audio evidence kept in the vault until the network is better' });
  }

  // 3. backend (live-tracking link, server-side SMS and escalation that survive a dead phone)
  const dataFirst = env.channelHistory?.sms === 'fail' && env.channelHistory?.data !== 'fail';
  if (env.backend && env.network !== 'none') {
    steps.push({ id: 'backend', tool: 'notify_backend', args: { lite: env.network === '2g', timeoutMs: 9000 }, retryMs: 30_000, when: 'online',
      reason: env.network === '2g' ? '2G: text-only payload under 1 KB, 9 s timeout, then SMS' : 'The support team sees the SOS and your live location' });
  }

  // 4. SMS. When the phone may send by itself (Android), every trusted contact is texted at once and the ladder
  //    only reminds people one by one; otherwise one composer opens for contact 1.
  if (first) {
    const routed = routeNumber(first.phone, env);
    if (env.canAutoSms) {
      const who = inc.contacts.length > 1 ? `${inc.contacts.length} trusted contacts` : first.name;
      steps.push({ id: 'sms-0', tool: 'send_sms', args: { all: true, to: routed.number, name: who, simulated: routed.simulated, segments: 2 }, retryMs: 30_000, when: 'signal',
        reason: noSignal(env) ? `No signal — SMS to ${who} queued, retry every 30 s and on network change` : `SMS to ${who} now (works without data), retry every 30 s` });
    } else if (!inc.silent) {
      steps.push({ id: 'sms-0', tool: 'open_sms_composer', args: { to: routed.number, name: first.name, simulated: routed.simulated }, needsTap: true, when: 'now',
        reason: env.platform === 'ios' ? 'iOS cannot send SMS by itself — one tap sends the prefilled SMS' : 'One tap sends the prefilled SMS' });
      if (env.network !== 'none' && !poorData(env)) {
        steps.push({ id: 'whatsapp', tool: 'open_whatsapp', args: { to: routed.number, name: first.name, simulated: routed.simulated }, needsTap: true, when: 'online', reason: 'WhatsApp link as a second channel' });
      }
    } else {
      notes.push(env.backend ? 'Silent SOS on this phone: the server sends the SMS (no composer is shown)' : 'Silent SOS on iOS without a server: SMS cannot be sent silently — the watch and the SOS status keep it ready to send');
    }
  } else {
    notes.push('No trusted contact saved — only the emergency number is used');
  }
  if (dataFirst) notes.push('SMS failed earlier — data / server first');

  // 5. call (never in silent mode: a ringing call would expose her)
  if (!inc.silent) {
    const callNumber = inc.kind === 'medical' ? emergency : env.callTarget === 'contact1' && first ? first.phone : emergency;
    const routed = routeNumber(callNumber, env);
    const needSignal = env.signalBars != null && env.signalBars < 2;
    // no mobile network and the call is to the emergency number: it can still go through Android's emergency dialler
    const viaDialler = cellDown && callNumber === emergency;
    steps.push({ id: 'call', tool: 'call', args: { to: routed.number, label: callNumber, simulated: routed.simulated, ...(viaDialler ? { emergencyDialler: true } : {}) }, retryMs: 20_000, when: viaDialler ? 'now' : 'signal',
      needsTap: !env.canAutoCall,
      reason: `${inc.kind === 'medical' ? `Medical: ${callNumber} first${callNumber === '102' ? ' (JSSK: pregnancy / infant transport)' : ''}` : `Call ${callNumber === emergency ? emergency : 'contact 1'}`}${needSignal ? ' when signal reaches 2 bars' : ''}${routed.note ? ` · ${routed.note}` : ''}` });
    // airplane mode / no network: a call to a contact cannot connect, but the phone's emergency dialler can reach 112
    if (cellDown && callNumber !== emergency) {
      const r2 = routeNumber(emergency, env);
      steps.push({ id: 'call-emergency', tool: 'call', args: { to: r2.number, label: emergency, simulated: r2.simulated, emergencyDialler: true }, when: 'now', needsTap: true,
        reason: `No mobile network: tap to open the emergency dialler for ${emergency} (Android connects emergency calls even in airplane mode)${r2.note ? ` · ${r2.note}` : ''}` });
    }
  }

  // 6. zero-signal layers
  if (noSignal(env) && env.bleRelay) steps.push({ id: 'ble', tool: 'relay_ble', args: { ttl: 3 }, retryMs: 60_000, when: 'now', reason: 'No signal at all — signed SOS packet to nearby MOTHER:001 phones over Bluetooth' });
  if (poorData(env) && !inc.silent) steps.push({ id: 'compass', tool: 'show_compass_to_help_point', args: { staffed: true }, when: 'now', reason: 'Offline compass to the nearest staffed help point' });
  if (env.siren && !inc.silent && noSignal(env)) steps.push({ id: 'siren', tool: 'siren', args: {}, when: 'now', reason: 'Siren on (your setting) because nothing can be sent right now' });

  // 7. watch + voice
  if (env.watchReachable) steps.push({ id: 'watch', tool: 'notify_watch', args: {}, when: 'now', reason: 'Apple Watch shows each step and can cancel / call' });
  if (!inc.silent) steps.push({ id: 'voice', tool: 'speak_prompt', args: { prompt: 'help-called', lang: env.lang }, when: 'now', reason: 'Pre-recorded voice: "Help is being called"' });

  if (dataFirst) steps.sort((a, b) => (a.tool === 'notify_backend' ? -1 : b.tool === 'notify_backend' ? 1 : 0));
  return { steps, locationIntervalMs: locMs, notes };
}

/** One-line description of a plan for the status sheet header. */
export function describePlan(p: Plan): string {
  return p.steps.map((s) => s.reason.split(' — ')[0]).slice(0, 4).join(' · ');
}
