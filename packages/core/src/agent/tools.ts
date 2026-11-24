// Typed tool interfaces. Two families:
//   • SOS tools (send_sms, call, …) are run by the platform runner when the deterministic planner says so.
//   • Assistant tools (Sakhi) are PROPOSALS with validated JSON. start_sos is only a proposal: the UI asks
//     the user, unless the urgent-danger RULES matched (then the normal 10 s countdown runs).

export type AssistantTool = 'start_sos' | 'find_help_point' | 'check_scheme_eligibility' | 'draft_complaint' | 'check_scam' | 'open_page';
export interface ToolCall { tool: AssistantTool; args: Record<string, unknown> }

type Schema = Record<string, { type: 'string' | 'boolean' | 'number'; enum?: readonly string[]; required?: boolean; max?: number }>;
export const TOOL_SCHEMAS: Record<AssistantTool, Schema> = {
  start_sos: { reason: { type: 'string', required: true, max: 200 }, confirm: { type: 'boolean' } },
  find_help_point: { type: { type: 'string', enum: ['police', 'phc', 'osc', 'hospital', 'shelter', 'any'] as const }, staffed24x7: { type: 'boolean' } },
  check_scheme_eligibility: { scheme: { type: 'string', max: 40 } },
  draft_complaint: { kind: { type: 'string', enum: ['police', 'posh', 'dv', 'cyber', 'ncw'] as const, required: true } },
  check_scam: { text: { type: 'string', required: true, max: 4000 } },
  open_page: { page: { type: 'string', enum: ['safety-plan', 'vault', 'schemes', 'map', 'mother', 'scam', 'complaint', 'legal', 'helplines'] as const, required: true } },
};

/** Validate a tool call produced by a model or the rules. Unknown tools and extra/invalid args are rejected. */
export function validateToolCall(call: unknown): { ok: true; call: ToolCall } | { ok: false; error: string } {
  if (!call || typeof call !== 'object') return { ok: false, error: 'not an object' };
  const c = call as { tool?: unknown; args?: unknown };
  if (typeof c.tool !== 'string' || !(c.tool in TOOL_SCHEMAS)) return { ok: false, error: `unknown tool ${String(c.tool)}` };
  const schema = TOOL_SCHEMAS[c.tool as AssistantTool];
  const args = (c.args && typeof c.args === 'object' ? c.args : {}) as Record<string, unknown>;
  for (const k of Object.keys(args)) if (!(k in schema)) return { ok: false, error: `unexpected argument ${k}` };
  for (const [k, s] of Object.entries(schema)) {
    const v = args[k];
    if (v === undefined) { if (s.required) return { ok: false, error: `missing ${k}` }; continue; }
    if (typeof v !== s.type) return { ok: false, error: `${k} must be ${s.type}` };
    if (s.enum && !s.enum.includes(v as string)) return { ok: false, error: `${k} not allowed` };
    if (s.max && typeof v === 'string' && v.length > s.max) return { ok: false, error: `${k} too long` };
  }
  return { ok: true, call: { tool: c.tool as AssistantTool, args } };
}

/** Whether the UI must ask before acting on this proposal. */
export const needsConfirmation = (call: ToolCall): boolean => call.tool === 'start_sos' ? call.args.confirm !== false : call.tool === 'draft_complaint';
