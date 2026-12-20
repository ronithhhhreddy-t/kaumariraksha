// Raksha coordinator: the SOS state machine. A pure reducer — reduce(incident, event) → { incident, effects }.
// The platform runner (phone, watch, web) performs the effects (send SMS, call, record…) and reports back
// with TOOL_RESULT events. Nothing here touches a platform API, so every path is unit tested:
// triggers, countdown, check-ins, cancel, duress fake-cancel, ladder timing, retry queue, re-planning,
// resume after restart, and the rule that the LLM can never start, cancel or steer an SOS.
import type { AgentEvent, CheckIn, Effect, Env, Event, Incident, IncidentKind, Origin, PlanStep, StepStatus, TimelineEntry, TriggerSource } from './types.ts';
import { AUTOMATIC_SOURCES, STOPS_LADDER, type ContactResponse } from './types.ts';
import { buildPlan, routeNumber } from './planner.ts';
import { acknowledge, intervalMs, startLadder, targetAt, tickLadder, type LadderContact } from '../ladder.ts';
import { haversine, type Fix } from '../geo.ts';

export const COUNTDOWN_MS = 10_000;
/** She called out (help words, code word, scream) or told Sakhi: five seconds, then help is told. */
export const VOICE_COUNTDOWN_MS = 5_000;
const SPOKEN: ReadonlySet<TriggerSource> = new Set(['voice', 'codeword', 'sound', 'assistant', 'power-button']);
export const countdownMs = (source: TriggerSource): number => (SPOKEN.has(source) ? VOICE_COUNTDOWN_MS : COUNTDOWN_MS);
export const CHECKIN_MS = 30_000;
export const MAX_TIMELINE = 400;

export interface Reduced { incident: Incident; effects: Effect[]; rejected?: string }

const clock = (t: number) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
};

function log(inc: Incident, t: number, text: string, kind: TimelineEntry['kind'] = 'info', origin: Origin = 'system'): Incident {
  return { ...inc, timeline: [...inc.timeline, { t, text, kind, origin }].slice(-MAX_TIMELINE) };
}

/** Human line for the timeline, e.g. "21:42:05 SMS to Amma — delivered". */
/** Plain-language name of a plan step for timelines (phone, watch, server), never the internal tool name. */
export function stepLabel(tool: string, target?: string): string {
  const to = target ? ` ${target}` : '';
  switch (tool) {
    case 'share_location': return 'Live location';
    case 'record_audio': return 'Audio evidence';
    case 'notify_backend': return 'MOTHER:001 server alert';
    case 'send_sms': return `SMS to${to || ' contact'}`;
    case 'open_sms_composer': return `Message to${to || ' contact'}`;
    case 'open_whatsapp': return `WhatsApp to${to || ' contact'}`;
    case 'call': return `Call${to}`;
    case 'relay_ble': return 'Bluetooth relay';
    case 'show_compass_to_help_point': return 'Compass to nearest help';
    case 'speak_prompt': return 'Voice announcement';
    case 'notify_watch': return 'Apple Watch';
    case 'siren': return 'Siren';
    default: return tool.replace(/_/g, ' ');
  }
}
/** Honest state word: an opened composer is "opened, tap Send" (not "sent"); a demo step is "simulated, nothing sent". */
function stateWord(tool: string, state: string): string {
  if (state === 'simulated') return 'simulated (demo, nothing sent)';
  if (state === 'done' && (tool === 'open_sms_composer' || tool === 'open_whatsapp')) return 'opened, tap Send';
  if (state === 'manual') return 'needs your tap';
  if (state === 'queued') return 'waiting for signal';
  return state === 'done' ? 'done' : state;
}
export const timelineLine = (e: TimelineEntry): string => `${clock(e.t)} ${e.text}`;

export interface NewIncidentInput {
  id: string;
  at: number;
  source: TriggerSource;
  silent?: boolean;
  kind?: IncidentKind;
  env: Env;
  contacts: LadderContact[];
  profile: { name: string; medical?: string };
  fix?: Fix | null;
}

/** Create an incident in the right first phase: countdown for automatic triggers, active for presses. */
export function createIncident(i: NewIncidentInput): Reduced {
  const auto = AUTOMATIC_SOURCES.has(i.source);
  const silent = Boolean(i.silent || i.source === 'duress-pin' || i.source === 'silent-button' || i.source === 'watch-silent' || i.source === 'codeword');
  const kind: IncidentKind = i.kind || (i.source === 'danger-sign' ? 'medical' : 'safety');
  const base: Incident = {
    id: i.id, phase: auto ? 'countdown' : 'active', kind, source: i.source, silent, duress: i.source === 'duress-pin', displayCancelled: false,
    startedAt: i.at, activatedAt: auto ? null : i.at, endedAt: null, countdownEndsAt: auto ? i.at + countdownMs(i.source) : null, checkin: null,
    env: i.env, plan: { steps: [], locationIntervalMs: 5000, notes: [] }, steps: {}, ladder: null, contacts: i.contacts,
    trail: i.fix ? [i.fix] : [], timeline: [], summary: null, summaryBy: null, profile: i.profile, demo: i.env.demo,
  };
  let inc = log(base, i.at, `SOS triggered by ${i.source}${silent ? ' (silent)' : ''}${kind === 'medical' ? ' · medical' : ''}${i.env.demo ? ' · demo mode' : ''}`, 'warn', 'user');
  if (auto) {
    inc = log(inc, i.at, `Automatic trigger — ${countdownMs(i.source) / 1000} s countdown, cancel needs the normal PIN`, 'info');
    return { incident: inc, effects: [{ kind: 'haptic', pattern: 'countdown' }, { kind: 'persist' }] };
  }
  return activate(inc, i.at);
}

/** Create an "Are you okay?" check-in (fall, DV sounds, heart rate alone). No SOS yet. */
export function createCheckin(i: NewIncidentInput & { question: string; onTimeout: CheckIn['onTimeout']; reason: string; seconds?: number }): Reduced {
  const r = createIncident({ ...i, source: i.source });
  const inc: Incident = { ...r.incident, phase: 'checkin', activatedAt: null, countdownEndsAt: null, steps: {}, plan: { steps: [], locationIntervalMs: 5000, notes: [] }, ladder: null,
    checkin: { question: i.question, endsAt: i.at + (i.seconds ?? 30) * 1000, onTimeout: i.onTimeout, reason: i.reason },
    timeline: [{ t: i.at, text: `Check-in: “${i.question}” (${i.reason})`, kind: 'info', origin: 'sensor' }] };
  return { incident: inc, effects: [{ kind: 'haptic', pattern: 'checkin' }, { kind: 'speak', prompt: 'are-you-ok' }, { kind: 'persist' }] };
}

/** Countdown finished or manual trigger: build the plan and run every step. */
function activate(inc0: Incident, at: number): Reduced {
  let inc: Incident = { ...inc0, phase: 'active', activatedAt: at, countdownEndsAt: null, checkin: null, ladder: inc0.contacts.length ? startLadder(at) : null };
  const plan = buildPlan(inc, inc.env);
  inc = { ...inc, plan };
  inc = log(inc, at, `Plan: ${plan.steps.map((s) => s.reason).join(' · ')}`, 'plan');
  for (const n of plan.notes) inc = log(inc, at, n, 'warn');
  const effects: Effect[] = [{ kind: 'location-interval', ms: plan.locationIntervalMs }];
  if (!inc.silent) effects.push({ kind: 'haptic', pattern: 'started' });
  const steps: Record<string, StepStatus> = {};
  for (const s of plan.steps) {
    steps[s.id] = { id: s.id, tool: s.tool, state: 'running', note: '', attempts: 1, nextRetryAt: null, target: String(s.args.name ?? s.args.label ?? ''), at };
    effects.push({ kind: 'run', step: s });
  }
  effects.push({ kind: 'persist' });
  return { incident: { ...inc, steps }, effects };
}

const LLM_ALLOWED = new Set<AgentEvent['type']>(['LLM_TEXT']);

export const RESPONSE_TEXT: Record<ContactResponse, string> = {
  acknowledged: "I'm on it", on_my_way: 'I am on my way', contacting_services: 'I am contacting emergency services',
  cannot_help: 'I cannot help right now', need_info: 'I need more information',
};

/** The reducer. Every event is stamped with a time and an origin. */
export function reduce(inc: Incident, ev: Event): Reduced {
  const at = ev.at;
  // Safety rule: the language model may write text, never decide actions.
  if (ev.origin === 'llm' && !LLM_ALLOWED.has(ev.type)) {
    return { incident: log(inc, at, `Rejected: the assistant tried "${ev.type}" — only you, your sensors or your contacts can start or stop an SOS`, 'bad', 'llm'), effects: [], rejected: 'llm-not-allowed' };
  }
  if (inc.phase === 'resolved' || inc.phase === 'cancelled' || inc.phase === 'dismissed') {
    if (ev.type === 'LLM_TEXT' || ev.type === 'TOOL_RESULT') { /* late results are still logged below */ } else return { incident: inc, effects: [] };
  }

  switch (ev.type) {
    case 'TICK': return onTick(inc, at);
    case 'CANCEL': return onCancel(inc, ev.pin, at);
    case 'CHECKIN_REPLY': return onCheckinReply(inc, ev.answer, at);
    case 'TOOL_RESULT': return onToolResult(inc, ev, at);
    case 'ENV': return onEnv(inc, ev.env, at);
    case 'LOCATION': {
      const trail = [...inc.trail, ev.fix].slice(-720);
      return { incident: { ...inc, trail }, effects: [] };
    }
    case 'ACK': {
      const response = ev.response ?? 'acknowledged';
      const said = RESPONSE_TEXT[response];
      if (!STOPS_LADDER.has(response)) {
        if (response === 'cannot_help' && inc.ladder && !inc.ladder.ackBy) {
          // move on now instead of waiting for the 2-minute step; the next TICK escalates
          const ladder = { ...inc.ladder, lastStepAt: at - intervalMs(inc.env.fastDemo) };
          return { incident: log({ ...inc, ladder }, at, `${ev.by}: “${said}” — alerting the next person now`, 'warn', ev.origin), effects: [{ kind: 'persist' }] };
        }
        return { incident: log(inc, at, `${ev.by}: “${said}” — escalation continues`, 'warn', ev.origin), effects: [{ kind: 'persist' }] };
      }
      if (!inc.ladder) return { incident: log(inc, at, `${ev.by}: “${said}”`, 'ok', ev.origin), effects: [{ kind: 'persist' }] };
      const ladder = acknowledge(inc.ladder, ev.by, at);
      return { incident: log({ ...inc, ladder }, at, `${ev.by}: “${said}” — escalation stopped`, 'ok', ev.origin), effects: [{ kind: 'persist' }] };
    }
    case 'RESOLVE': {
      const done = log({ ...inc, phase: 'resolved', endedAt: at }, at, `Resolved by ${ev.by}`, 'ok', ev.origin);
      return { incident: { ...done, summary: done.summary || templateSummary(done) , summaryBy: done.summaryBy || 'template' }, effects: [{ kind: 'stop-all' }, { kind: 'persist' }] };
    }
    case 'RESUME': return onResume(inc, at);
    case 'LLM_TEXT': {
      if (ev.field !== 'summary') return { incident: inc, effects: [] };
      return { incident: log({ ...inc, summary: ev.text.slice(0, 1200), summaryBy: 'llm' }, at, 'Summary reworded on the device (you review it before sharing)', 'info', 'llm'), effects: [{ kind: 'persist' }] };
    }
    case 'TRIGGER': {
      // Already running: a second trigger (e.g. the watch) joins the same incident — never a duplicate.
      let next = log(inc, at, `Also triggered by ${ev.source}`, 'info', ev.origin);
      if (inc.phase === 'countdown' || inc.phase === 'checkin') {
        if (!AUTOMATIC_SOURCES.has(ev.source)) return activate(log(next, at, 'Confirmed by a manual trigger', 'warn', ev.origin), at);
      }
      if (ev.silent && !next.silent) next = { ...next, silent: true };
      return { incident: next, effects: [{ kind: 'persist' }] };
    }
    case 'CHECKIN_START': return { incident: inc, effects: [] };
    default: return { incident: inc, effects: [] };
  }
}

function onTick(inc: Incident, at: number): Reduced {
  if (inc.phase === 'countdown' && inc.countdownEndsAt != null && at >= inc.countdownEndsAt) {
    return activate(log(inc, at, 'Countdown finished — SOS started', 'warn', 'system'), at);
  }
  if (inc.phase === 'checkin' && inc.checkin && at >= inc.checkin.endsAt) {
    const c = inc.checkin;
    if (c.onTimeout === 'medical-sos') return activate(log({ ...inc, kind: 'medical' }, at, 'No answer to the check-in — medical SOS started', 'bad'), at);
    if (c.onTimeout === 'countdown') {
      const next = log({ ...inc, phase: 'countdown', checkin: null, countdownEndsAt: at + COUNTDOWN_MS }, at, 'No answer — 10 s countdown', 'warn');
      return { incident: next, effects: [{ kind: 'haptic', pattern: 'countdown' }, { kind: 'persist' }] };
    }
    return { incident: log({ ...inc, phase: 'dismissed', checkin: null, endedAt: at }, at, 'No answer — no SOS (heart rate alone never starts one). Your contacts can be told from the Shield tab.', 'info'), effects: [{ kind: 'persist' }] };
  }
  if (inc.phase !== 'active') return { incident: inc, effects: [] };

  const effects: Effect[] = [];
  let next = inc;
  // escalation ladder
  if (next.ladder) {
    const before = next.ladder.index;
    const ladder = tickLadder(next.ladder, next.contacts, at, intervalMs(next.env.fastDemo));
    if (ladder !== next.ladder) {
      next = { ...next, ladder };
      const target = targetAt(ladder.index, next.contacts, next.kind === 'medical' ? (next.env.pregnantOrInfant ? '102' : '108') : '112');
      next = log(next, at, `No answer — escalating from step ${before + 1} to ${target.name}`, 'warn');
      const routed = routeNumber(target.phone, next.env);
      const id = `ladder-${ladder.index}`;
      const step: PlanStep = target.kind === 'emergency'
        ? { id, tool: 'call', args: { to: routed.number, label: target.phone, simulated: routed.simulated }, needsTap: !next.env.canAutoCall, retryMs: 20_000, when: 'signal', reason: `Escalate to ${target.phone}${routed.note ? ` · ${routed.note}` : ''}` }
        : { id, tool: next.env.canAutoSms ? 'send_sms' : next.silent ? 'notify_backend' : 'open_sms_composer', args: { to: routed.number, name: target.name, simulated: routed.simulated, reminder: true }, needsTap: !next.env.canAutoSms && !next.silent, retryMs: 30_000, when: 'signal', reason: `Escalate: SMS to ${target.name}` };
      if (!(next.silent && step.tool === 'call')) {
        next = { ...next, plan: { ...next.plan, steps: [...next.plan.steps, step] }, steps: { ...next.steps, [id]: { id, tool: step.tool, state: 'running', note: '', attempts: 1, nextRetryAt: null, target: target.name, at } } };
        effects.push({ kind: 'run', step });
      }
    }
  }
  // where she is now, for the people who were texted (a better first position, or she has moved)
  const why = locationUpdateDue(next, at);
  if (why) {
    const n = (next.smsLoc?.updates ?? 0) + 1;
    const id = `loc-update-${n}`;
    const step: PlanStep = { id, tool: 'send_sms', args: { all: true, name: 'trusted contacts', update: true }, when: 'signal', reason: why };
    next = log({ ...next, smsLoc: { ...next.smsLoc!, at, updates: n }, plan: { ...next.plan, steps: [...next.plan.steps, step] },
      steps: { ...next.steps, [id]: { id, tool: 'send_sms', state: 'running', note: '', attempts: 1, nextRetryAt: null, target: 'trusted contacts (new location)', at } } }, at, why, 'plan');
    effects.push({ kind: 'run', step });
  }
  // retry queue: failed / queued steps whose retry time has come
  const stepById = new Map(next.plan.steps.map((s) => [s.id, s] as const));
  for (const st of Object.values(next.steps)) {
    if ((st.state === 'queued' || st.state === 'failed') && st.nextRetryAt != null && at >= st.nextRetryAt) {
      const step = stepById.get(st.id);
      if (!step) continue;
      // the relay only exists to reach the server: once the server has the SOS, stop re-broadcasting it
      if (st.tool === 'relay_ble' && next.steps.backend?.state === 'done') {
        next = { ...next, steps: { ...next.steps, [st.id]: { ...st, state: 'skipped', note: 'Server has the SOS, relay no longer needed', nextRetryAt: null, at } } };
        continue;
      }
      next = { ...next, steps: { ...next.steps, [st.id]: { ...st, state: 'running', attempts: st.attempts + 1, nextRetryAt: null, at } } };
      effects.push({ kind: 'run', step });
    }
  }
  if (effects.length) effects.push({ kind: 'persist' });
  return { incident: next, effects };
}

/** Android stops an app at about 30 texts in 30 minutes and shows a system question, so follow-ups are budgeted. */
export const maxLocationUpdates = (contacts: number): number => (contacts > 0 ? Math.min(8, Math.floor(18 / contacts)) : 0);
const UPDATE_MOVED_M = 200;
const UPDATE_MOVED_MS = 120_000;
const UPDATE_EVERY_MS = 300_000;

/** Should the trusted contacts get a new position by SMS now? Returns the reason, or null. Pure. */
export function locationUpdateDue(inc: Incident, at: number): string | null {
  const sent = inc.smsLoc;
  if (inc.phase !== 'active' || !inc.env.canAutoSms || inc.demo || !sent || sent.updates >= maxLocationUpdates(inc.contacts.length)) return null;
  const fix = inc.trail.at(-1);
  if (!fix || fix.src === 'last' || at - (fix.t ?? 0) > 60_000) return null; // only a position that is really current
  const since = at - sent.at;
  const acc = fix.acc ?? 9999;
  if (acc > 300) return null;
  const weak = !sent.fix || sent.fix.src === 'last' || (sent.fix.acc ?? 9999) > 200;
  if (weak && acc <= 100 && since >= 5_000) return sent.fix ? 'Better location found — sent to your trusted contacts' : 'Location found — sent to your trusted contacts';
  if (!sent.fix) return null;
  if (since >= UPDATE_MOVED_MS && haversine(sent.fix, fix) >= UPDATE_MOVED_M) return 'You moved — new location sent to your trusted contacts';
  if (since >= UPDATE_EVERY_MS) return 'Location update sent to your trusted contacts';
  return null;
}

function onCancel(inc: Incident, pin: 'real' | 'duress', at: number): Reduced {
  if (pin === 'duress') {
    // Fake cancel: the screen shows "SOS cancelled", everything continues silently.
    let next = log({ ...inc, duress: true, silent: true, displayCancelled: true }, at, 'SOS PIN used to "cancel" — shown as cancelled, SOS continues silently', 'bad', 'user');
    if (inc.phase === 'countdown' || inc.phase === 'checkin') return activate(next, at);
    // Re-plan silently: drop visible / audible steps that have not run yet.
    const plan = buildPlan(next, next.env);
    next = { ...next, plan };
    return { incident: next, effects: [{ kind: 'persist' }] };
  }
  const wasActive = inc.phase === 'active';
  let next = log({ ...inc, phase: 'cancelled', endedAt: at, countdownEndsAt: null, checkin: null }, at, wasActive ? 'Cancelled with the normal PIN' : 'Countdown cancelled — nothing was sent', 'ok', 'user');
  next = { ...next, summary: templateSummary(next), summaryBy: 'template' };
  const effects: Effect[] = [{ kind: 'stop-all' }, { kind: 'haptic', pattern: 'cancelled' }, { kind: 'persist' }];
  if (wasActive && inc.contacts.length) {
    const first = inc.contacts[0];
    const routed = routeNumber(first.phone, inc.env);
    // everyone who was texted is told, not only contact 1
    if (inc.env.canAutoSms) effects.unshift({ kind: 'run', step: { id: 'safe-msg', tool: 'send_sms', args: { all: true, to: routed.number, name: first.name, simulated: routed.simulated, text: `${inc.profile.name}: I am safe now, the SOS was cancelled.` }, reason: 'Tell your trusted contacts the SOS was cancelled' } });
  }
  return { incident: next, effects };
}

function onCheckinReply(inc: Incident, answer: 'ok' | 'help', at: number): Reduced {
  if (inc.phase === 'checkin') {
    if (answer === 'ok') return { incident: log({ ...inc, phase: 'dismissed', checkin: null, endedAt: at }, at, '“I\'m OK” — no SOS', 'ok', 'user'), effects: [{ kind: 'persist' }] };
    return activate(log(inc, at, '“Need help” — SOS started', 'bad', 'user'), at);
  }
  // During an active SOS: silent tap replies are recorded for responders.
  return { incident: log(inc, at, `Silent reply: ${answer === 'ok' ? 'yes / OK' : 'no / need help'}`, answer === 'ok' ? 'ok' : 'bad', 'user'), effects: [{ kind: 'persist' }] };
}

function onToolResult(inc: Incident, ev: Extract<Event, { type: 'TOOL_RESULT' }>, at: number): Reduced {
  const st = inc.steps[ev.stepId];
  if (!st) return { incident: inc, effects: [] };
  const step = inc.plan.steps.find((s) => s.id === ev.stepId);
  const state = ev.state || (ev.ok ? 'done' : 'failed');
  const retryMs = step?.retryMs;
  const nextRetryAt = (state === 'failed' || state === 'queued') && retryMs ? at + retryMs : null;
  const env = ev.channel ? { ...inc.env, channelHistory: { ...inc.env.channelHistory, [ev.channel]: ev.ok ? 'ok' : 'fail' } } : inc.env;
  const label = stepLabel(st.tool, st.target);
  const text = `${label} — ${stateWord(st.tool, state)}${ev.note ? `: ${ev.note}` : ''}${nextRetryAt ? `, retrying in ${Math.round(retryMs! / 1000)} s` : ''}`;
  const kind: TimelineEntry['kind'] = state === 'done' || state === 'simulated' ? 'ok' : state === 'manual' ? 'info' : 'warn';
  const smsLoc = ev.smsFix !== undefined ? { at, fix: ev.smsFix, updates: inc.smsLoc?.updates ?? 0 } : inc.smsLoc;
  const next = log({ ...inc, env, smsLoc, steps: { ...inc.steps, [ev.stepId]: { ...st, state, note: ev.note || '', nextRetryAt, at } } }, at, text, kind, 'system');
  return { incident: next, effects: [{ kind: 'persist' }] };
}

/** Network / battery changed: re-plan. Finished steps stay finished; new steps run; queued steps retry now. */
function onEnv(inc: Incident, patch: Partial<Env>, at: number): Reduced {
  const env = { ...inc.env, ...patch };
  let next: Incident = { ...inc, env };
  if (inc.phase !== 'active') return { incident: next, effects: [] };
  const plan = buildPlan(next, env);
  const effects: Effect[] = [];
  const changes: string[] = [];
  if (plan.locationIntervalMs !== inc.plan.locationIntervalMs) {
    effects.push({ kind: 'location-interval', ms: plan.locationIntervalMs });
    changes.push(`location every ${plan.locationIntervalMs / 1000} s`);
  }
  const steps = { ...next.steps };
  for (const s of plan.steps) {
    const cur = steps[s.id];
    if (!cur) {
      steps[s.id] = { id: s.id, tool: s.tool, state: 'running', note: '', attempts: 1, nextRetryAt: null, target: String(s.args.name ?? s.args.label ?? ''), at };
      effects.push({ kind: 'run', step: s });
      changes.push(`added ${s.tool.replace(/_/g, ' ')}`);
    } else if ((cur.state === 'queued' || cur.state === 'failed') && (patch.network && patch.network !== 'none')) {
      steps[s.id] = { ...cur, state: 'running', attempts: cur.attempts + 1, nextRetryAt: null, at };
      effects.push({ kind: 'run', step: s });
      changes.push(`retry ${s.tool.replace(/_/g, ' ')} now`);
    }
  }
  const what = [patch.network ? `network ${patch.network}` : '', patch.battery != null ? `battery ${Math.round(patch.battery * 100)}%` : '', patch.signalBars != null ? `${patch.signalBars} bars` : ''].filter(Boolean).join(', ');
  next = { ...next, plan: { ...plan, steps: mergeSteps(inc.plan.steps, plan.steps) }, steps };
  if (changes.length) {
    next = log(next, at, `Re-planned (${what}): ${changes.join(', ')}`, 'plan');
    effects.push({ kind: 'persist' });
  }
  return { incident: next, effects };
}

const mergeSteps = (old: PlanStep[], fresh: PlanStep[]): PlanStep[] => {
  const ids = new Set(fresh.map((s) => s.id));
  return [...fresh, ...old.filter((s) => !ids.has(s.id))];
};

/** After an app kill / reboot: re-run anything that was running or queued, keep the rest. */
function onResume(inc: Incident, at: number): Reduced {
  if (inc.phase === 'countdown' && inc.countdownEndsAt != null && at >= inc.countdownEndsAt) return activate(log(inc, at, 'Resumed after restart — countdown had finished', 'warn'), at);
  if (inc.phase !== 'active') return { incident: inc, effects: [] };
  let next = log(inc, at, 'Resumed after the app restarted — continuing the SOS', 'warn');
  const effects: Effect[] = [{ kind: 'location-interval', ms: inc.plan.locationIntervalMs }];
  const steps = { ...next.steps };
  for (const s of inc.plan.steps) {
    const st = steps[s.id];
    if (!st || st.state === 'running' || st.state === 'queued' || st.state === 'failed' || s.tool === 'share_location' || s.tool === 'record_audio') {
      steps[s.id] = { ...(st || { id: s.id, tool: s.tool, note: '', target: '' }), state: 'running', attempts: (st?.attempts || 0) + 1, nextRetryAt: null, at } as StepStatus;
      effects.push({ kind: 'run', step: s });
    }
  }
  next = { ...next, steps };
  effects.push({ kind: 'persist' });
  return { incident: next, effects };
}

/** Responder summary from the template (Who / Where / When / What / Route / Last check-in / Shared with). */
export function templateSummary(inc: Incident): string {
  const fix = inc.trail.at(-1);
  const shared = inc.ladder ? inc.contacts.slice(0, inc.ladder.index + 1).map((c) => c.name) : [];
  const detected = inc.timeline.filter((e) => e.origin === 'sensor').map((e) => e.text).slice(-2).join('; ');
  const lastOk = [...inc.timeline].reverse().find((e) => /I'm OK|check-in/i.test(e.text) && e.kind === 'ok');
  return [
    `Who: ${inc.profile.name}${inc.profile.medical ? ` (${inc.profile.medical})` : ''}`,
    `Where: ${fix ? `${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)}${fix.acc != null ? ` ±${Math.round(fix.acc)} m` : ''}${fix.demo ? ' (simulated)' : ''}` : 'unknown'}`,
    `When: ${new Date(inc.startedAt).toLocaleString('en-IN')}`,
    `What was detected: ${inc.kind === 'medical' ? 'medical SOS' : 'SOS'} via ${inc.source}${detected ? `; ${detected}` : ''}`,
    `Route: ${inc.trail.length > 1 ? `${inc.trail.length} location fixes recorded` : 'unknown'}`,
    `Last check-in: ${lastOk ? new Date(lastOk.t).toLocaleTimeString('en-IN') : 'unknown'}`,
    `Shared with: ${shared.join(', ') || 'unknown'}${inc.ladder?.ackBy ? ` · acknowledged by ${inc.ladder.ackBy}` : ''}`,
  ].join('\n');
}

/** Convenience: stamp and reduce in one call. */
export const dispatch = (inc: Incident, e: AgentEvent, at: number, origin: Origin = 'user'): Reduced => reduce(inc, { ...e, at, origin } as Event);
