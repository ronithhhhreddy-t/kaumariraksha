// Types for the SOS agent ("Raksha coordinator"). Everything here is plain JSON so an incident can be
// persisted after every step and resumed after an app kill or reboot.
import type { Fix } from '../geo.ts';
import type { LadderContact, LadderState } from '../ladder.ts';

export type Network = 'none' | '2g' | '3g' | '4g' | '5g' | 'wifi' | 'unknown';
export type Platform = 'ios' | 'android' | 'web' | 'watch';
export type IncidentKind = 'safety' | 'medical';

/** Who produced an event. The LLM may only ever produce LLM_TEXT events. */
export type Origin = 'user' | 'sensor' | 'system' | 'contact' | 'watch' | 'backend' | 'llm';

export type TriggerSource =
  /** taps: the SOS button tapped 5 times quickly. power-button: the phone's side button pressed 5 times */
  | 'taps' | 'power-button'
  | 'hold' | 'button' | 'silent-button' | 'voice' | 'codeword' | 'sound' | 'shake' | 'fall'
  | 'arrival-timer' | 'checkin-missed' | 'wearable' | 'watch' | 'watch-silent' | 'tile' | 'widget'
  | 'shortcut' | 'siri' | 'duress-pin' | 'typed' | 'drill' | 'danger-sign'
  /** Sakhi proposed it and the urgency rules agreed (countdown) / she confirmed it (starts now) */
  | 'assistant' | 'assistant-confirmed';

/** Triggers that come from a detector, not a deliberate press: they always get a countdown (countdownMs). */
export const AUTOMATIC_SOURCES: ReadonlySet<TriggerSource> = new Set(['voice', 'codeword', 'sound', 'shake', 'fall', 'arrival-timer', 'checkin-missed', 'assistant', 'power-button']);
/** Deliberate presses that start immediately. */
export const MANUAL_SOURCES: ReadonlySet<TriggerSource> = new Set(['hold', 'taps', 'button', 'silent-button', 'wearable', 'watch', 'watch-silent', 'tile', 'widget', 'shortcut', 'siri', 'duress-pin', 'typed', 'drill', 'danger-sign', 'assistant-confirmed']);

export interface Env {
  platform: Platform;
  network: Network;
  /** 0..4 bars, null when unknown */
  signalBars: number | null;
  /** 0..1, null when unknown */
  battery: number | null;
  charging?: boolean;
  /** accuracy of the latest fix in metres */
  locAccuracy?: number | null;
  /** optional Supabase backend configured */
  backend: boolean;
  demo: boolean;
  fastDemo: boolean;
  /** test number that replaces every real number in demo mode ('' = simulate) */
  demoPhone: string;
  /** Android with SEND_SMS granted: the app can send SMS by itself */
  canAutoSms: boolean;
  /** Android with CALL_PHONE granted */
  canAutoCall: boolean;
  /** what the phone reported at the moment of the SOS (Android); airplane mode is never read as "no way to reach anyone" */
  airplane?: boolean;
  cellular?: 'in_service' | 'emergency_only' | 'no_service' | 'no_sim' | 'off' | 'unknown';
  /** a validated internet connection over Wi-Fi (works in airplane mode when Wi-Fi is on) */
  wifiInternet?: boolean;
  /** nearby MOTHER:001 phones can relay over Bluetooth (Android) */
  bleRelay: boolean;
  watchReachable: boolean;
  /** user settings */
  callTarget: 'contact1' | '112';
  siren: boolean;
  lang: 'en' | 'te' | 'hi';
  pregnantOrInfant?: boolean;
  /** what worked before in this incident or earlier ones */
  channelHistory?: Partial<Record<Channel, 'ok' | 'fail'>>;
}

export type Channel = 'sms' | 'data' | 'call' | 'ble' | 'watch';

export type ContactResponse = 'acknowledged' | 'on_my_way' | 'contacting_services' | 'cannot_help' | 'need_info';
/** Responses that stop the escalation ladder. */
export const STOPS_LADDER: ReadonlySet<ContactResponse> = new Set(['acknowledged', 'on_my_way', 'contacting_services']);

export type ToolName =
  | 'send_sms' | 'open_sms_composer' | 'open_whatsapp' | 'call' | 'share_location' | 'record_audio'
  | 'notify_backend' | 'relay_ble' | 'show_compass_to_help_point' | 'speak_prompt' | 'notify_watch' | 'siren';

export interface PlanStep {
  /** stable id, so a re-plan keeps finished steps */
  id: string;
  tool: ToolName;
  args: Record<string, unknown>;
  reason: string;
  /** retry interval when the step fails or is queued */
  retryMs?: number;
  /** precondition the runner checks before running */
  when?: 'now' | 'signal' | 'online';
  /** a user tap is needed (iOS composer / tel: link) */
  needsTap?: boolean;
}

export interface Plan { steps: PlanStep[]; locationIntervalMs: number; notes: string[] }

export type StepState = 'pending' | 'running' | 'done' | 'failed' | 'queued' | 'manual' | 'simulated' | 'skipped';
export interface StepStatus { id: string; tool: ToolName; state: StepState; note: string; attempts: number; nextRetryAt: number | null; target?: string; at: number }

export interface TimelineEntry { t: number; text: string; kind: 'info' | 'ok' | 'warn' | 'bad' | 'plan'; origin: Origin }

export type Phase = 'countdown' | 'checkin' | 'active' | 'resolved' | 'cancelled' | 'dismissed';

export interface CheckIn { question: string; endsAt: number; onTimeout: 'medical-sos' | 'countdown' | 'none'; reason: string }

export interface Incident {
  id: string;
  phase: Phase;
  kind: IncidentKind;
  source: TriggerSource;
  silent: boolean;
  /** the SOS PIN was used to "cancel": the screen says cancelled, the SOS continues */
  duress: boolean;
  displayCancelled: boolean;
  startedAt: number;
  activatedAt: number | null;
  endedAt: number | null;
  countdownEndsAt: number | null;
  checkin: CheckIn | null;
  env: Env;
  plan: Plan;
  steps: Record<string, StepStatus>;
  ladder: LadderState | null;
  contacts: LadderContact[];
  trail: Fix[];
  timeline: TimelineEntry[];
  summary: string | null;
  summaryBy: 'template' | 'llm' | null;
  /** person-level data the planner needs (name, medical line) */
  profile: { name: string; medical?: string };
  demo: boolean;
  /** last position that really went out by SMS (fix null = the text said "location unavailable") and how many follow-ups */
  smsLoc?: { at: number; fix: Fix | null; updates: number } | null;
}

export type AgentEvent =
  | { type: 'TRIGGER'; source: TriggerSource; silent?: boolean; kind?: IncidentKind; reason?: string }
  | { type: 'CHECKIN_START'; question: string; onTimeout: CheckIn['onTimeout']; reason: string; seconds?: number; kind?: IncidentKind; source?: TriggerSource }
  | { type: 'CHECKIN_REPLY'; answer: 'ok' | 'help' }
  | { type: 'CANCEL'; pin: 'real' | 'duress' }
  | { type: 'TICK' }
  | { type: 'TOOL_RESULT'; stepId: string; ok: boolean; state?: StepState; note?: string; channel?: Channel; /** send_sms only: the position that was in the text (null = none) */ smsFix?: Fix | null }
  | { type: 'ENV'; env: Partial<Env> }
  | { type: 'LOCATION'; fix: Fix }
  /** A contact answered. No response (v3) = "I'm on it". Only on_my_way / contacting_services stop the ladder;
   *  cannot_help moves the ladder to the next person now; need_info is logged for her to see. */
  | { type: 'ACK'; by: string; response?: ContactResponse }
  | { type: 'RESOLVE'; by: string }
  | { type: 'RESUME' }
  | { type: 'LLM_TEXT'; field: 'summary'; text: string };

export interface Stamped { at: number; origin: Origin }
export type Event = AgentEvent & Stamped;

/** A side effect the platform runner must perform, then report back with TOOL_RESULT. */
export type Effect =
  | { kind: 'run'; step: PlanStep }
  | { kind: 'stop-all' }
  | { kind: 'location-interval'; ms: number }
  | { kind: 'haptic'; pattern: 'countdown' | 'checkin' | 'started' | 'cancelled' | 'step' }
  | { kind: 'speak'; prompt: 'are-you-ok' | 'help-called' | 'sending-location' }
  | { kind: 'persist' };
