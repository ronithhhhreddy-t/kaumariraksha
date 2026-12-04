// The only door from Sakhi (the assistant) to the SOS coordinator.
//
// Sakhi may PROPOSE an SOS ("request_sos"). This gate decides whether that proposal may start one, and it
// does not trust anything the assistant says about urgency: it re-runs the on-device urgency rules on the
// user's own words itself. An SOS is allowed only when
//   (a) she confirmed it herself (a tap or a spoken "yes" — an event with origin 'user', at most 60 s old), or
//   (b) the urgency rules, run here on her message, say "danger now".
// (a) starts the SOS at once ('assistant-confirmed' is a manual source); (b) starts the normal 10 s
// countdown that she can cancel ('assistant' is an automatic source). The assistant can never cancel,
// resolve or steer an SOS: the reducer still rejects every event from origin 'llm' except LLM_TEXT.
import { detectUrgency } from '../sakhi/urgency.ts';
import type { IncidentKind, Origin, TriggerSource } from './types.ts';

export interface AssistantSosRequest {
  /** who produced the request — always the assistant */
  origin: Origin;
  kind: IncidentKind;
  silent: boolean;
  reason: string;
  /** her own message that led to the proposal (the gate re-checks it) */
  userText: string;
  /** her confirmation, if any: must come from the UI (origin 'user') */
  confirmation?: { origin: Origin; at: number } | null;
  now: number;
  codeWord?: string;
}
export type GateResult =
  | { allow: true; source: Extract<TriggerSource, 'assistant' | 'assistant-confirmed'>; silent: boolean; kind: IncidentKind; why: string }
  | { allow: false; why: string };

export const CONFIRM_WINDOW_MS = 60_000;

export function gateAssistantSos(req: AssistantSosRequest): GateResult {
  const kind: IncidentKind = req.kind === 'medical' ? 'medical' : 'safety';
  const confirmed = req.confirmation && req.confirmation.origin === 'user' && req.now - req.confirmation.at >= 0 && req.now - req.confirmation.at <= CONFIRM_WINDOW_MS;
  if (confirmed) return { allow: true, source: 'assistant-confirmed', silent: Boolean(req.silent), kind, why: 'she confirmed' };
  const u = detectUrgency(req.userText, { codeWord: req.codeWord });
  if (u.level === 'now') return { allow: true, source: 'assistant', silent: Boolean(req.silent) || u.silentHint, kind: u.kind === 'medical' ? 'medical' : kind, why: `urgency rules: ${u.reasons.slice(0, 2).join(', ')}` };
  return { allow: false, why: req.confirmation ? 'confirmation was not from her or is too old' : 'needs her confirmation (the rules did not find danger right now)' };
}
