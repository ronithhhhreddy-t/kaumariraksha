// Sakhi's tools. The pattern comes from the ARRC "Build your own J" kit (credited in docs/CREDITS.md): the
// assistant can only use a FIXED list of actions, every proposal is validated against a schema, nothing it
// hears or reads is ever run as a command, it proposes at most one action per turn, and it only says
// "done" after the app reports the result.
//
// Who runs what:
//   brain        — read-only tools the on-device brain runs itself (search, danger signs, scam, schemes, status)
//   app          — the app runs them after her tap (share location, timers, fake call, open a screen, vault)
//   coordinator  — request_sos only. The SOS coordinator (packages/core/agent) decides; the assistant can
//                  never cancel an SOS — there is no cancel tool.
import type { Lang } from './lang.ts';
import { FEATURE_IDS, isFeatureAvailable } from './app-guide.ts';

export type SakhiTool =
  | 'search_knowledge' | 'request_sos' | 'share_live_location' | 'start_check_in' | 'start_walk_with_me' | 'start_fake_call'
  | 'find_help_point' | 'find_places' | 'call_helpline' | 'check_danger_signs' | 'check_scheme_eligibility' | 'check_scam' | 'draft_complaint'
  | 'build_safety_plan' | 'open_screen' | 'save_note_to_vault' | 'get_my_status' | 'call_trusted_contact';

type Field = { type: 'string' | 'number' | 'boolean' | 'string[]'; enum?: readonly string[]; required?: boolean; max?: number; min?: number };
export interface ToolSpec { name: SakhiTool; description: string; params: Record<string, Field>; executor: 'brain' | 'app' | 'coordinator'; confirm: boolean; label: Record<Lang, string> }

const HELP_TYPES = ['police', 'osc', 'phc', 'hospital', 'shelter', 'any'] as const;
const HELPLINE_IDS = ['112', '181', '1098', '1930', '108', '102', '14416', '15100', '1091'] as const;
// open_screen takes a FEATURE ID from the app guide, never a route: the app maps the id through its own
// navigation registry, so a model or a message cannot make Sakhi open an arbitrary route.
const SCREENS = FEATURE_IDS;

export const TOOLS: Record<SakhiTool, ToolSpec> = {
  search_knowledge: { name: 'search_knowledge', executor: 'brain', confirm: false, description: 'Search the on-device library of laws, schemes, helplines, health danger signs and app help. Returns chunks with citation ids.',
    params: { query: { type: 'string', required: true, max: 500 }, lang: { type: 'string', enum: ['en', 'te', 'hi'] } }, label: { en: 'Search', te: 'వెతకండి', hi: 'खोजें' } },
  request_sos: { name: 'request_sos', executor: 'coordinator', confirm: true, description: 'Ask the SOS coordinator to start an SOS. Shown as a card; the coordinator accepts it only with her tap or the on-device urgency rules. Never cancels.',
    params: { kind: { type: 'string', enum: ['safety', 'medical'], required: true }, silent: { type: 'boolean' }, reason: { type: 'string', required: true, max: 200 } }, label: { en: 'Send SOS now', te: 'ఇప్పుడే SOS పంపండి', hi: 'अभी SOS भेजें' } },
  share_live_location: { name: 'share_live_location', executor: 'app', confirm: true, description: 'Share a live-location link with trusted contacts for some minutes.',
    params: { minutes: { type: 'number', min: 5, max: 240 } }, label: { en: 'Share my live location', te: 'నా లైవ్ లొకేషన్ పంపండి', hi: 'मेरी लाइव लोकेशन भेजें' } },
  start_check_in: { name: 'start_check_in', executor: 'app', confirm: true, description: 'Start a check-in timer; contacts are alerted if she does not tap "I am safe".',
    params: { minutes: { type: 'number', required: true, min: 1, max: 240 }, note: { type: 'string', max: 120 } }, label: { en: 'Start check-in timer', te: 'చెక్-ఇన్ టైమర్ మొదలుపెట్టండి', hi: 'चेक-इन टाइमर शुरू करें' } },
  start_walk_with_me: { name: 'start_walk_with_me', executor: 'app', confirm: true, description: 'Start Walk With Me to a destination.',
    params: { destination: { type: 'string', max: 120 } }, label: { en: 'Start Walk With Me', te: 'వాక్ విత్ మీ మొదలుపెట్టండి', hi: 'वॉक विद मी शुरू करें' } },
  start_fake_call: { name: 'start_fake_call', executor: 'app', confirm: true, description: 'Ring the phone with a fake incoming call.',
    params: { after_seconds: { type: 'number', min: 0, max: 600 }, caller_name: { type: 'string', max: 40 } }, label: { en: 'Fake call', te: 'నకిలీ కాల్', hi: 'फ़ेक कॉल' } },
  find_help_point: { name: 'find_help_point', executor: 'app', confirm: false, description: 'Show the nearest verified help point (police, One Stop Centre, 24×7 PHC, shelter) on the map, offline.',
    params: { type: { type: 'string', enum: HELP_TYPES, required: true } }, label: { en: 'Show nearest help', te: 'దగ్గరి సహాయం చూపండి', hi: 'पास की मदद दिखाएँ' } },
  find_places: { name: 'find_places', executor: 'app', confirm: false, description: 'Open the Safe Map and search real places of one kind near her (cafes, restaurants, cinemas, parks, pharmacies, transit, shops) through the map provider, with distance, directions and the safety check. No ratings or showtimes are invented.',
    params: { category: { type: 'string', enum: ['cafe', 'restaurant', 'cinema', 'park', 'pharmacy', 'transit', 'store'], required: true } }, label: { en: 'Show places on the map', te: 'మ్యాప్‌లో ప్రదేశాలు చూపండి', hi: 'मैप पर जगहें दिखाएँ' } },
  call_helpline: { name: 'call_helpline', executor: 'app', confirm: true, description: 'Open the dialler for a verified helpline (demo mode: test number).',
    params: { id: { type: 'string', enum: HELPLINE_IDS, required: true } }, label: { en: 'Call', te: 'కాల్ చేయండి', hi: 'कॉल करें' } },
  check_danger_signs: { name: 'check_danger_signs', executor: 'brain', confirm: false, description: 'Match symptoms to the MCP-card danger signs. Never a diagnosis.',
    params: { text: { type: 'string', required: true, max: 1000 }, who: { type: 'string', enum: ['mother', 'baby'] } }, label: { en: 'Check danger signs', te: 'ప్రమాద సంకేతాలు చూడండి', hi: 'ख़तरे के संकेत देखें' } },
  check_scheme_eligibility: { name: 'check_scheme_eligibility', executor: 'brain', confirm: false, description: 'Ask the eligibility questions one at a time and run the scheme rule engine.',
    params: { scheme_id: { type: 'string', max: 40 } }, label: { en: 'Check my schemes', te: 'నా పథకాలు చూడండి', hi: 'मेरी योजनाएँ देखें' } },
  check_scam: { name: 'check_scam', executor: 'brain', confirm: false, description: 'Check a message or call script for scam patterns; label, red flags and 1930.',
    params: { text: { type: 'string', required: true, max: 4000 } }, label: { en: 'Check this message', te: 'ఈ మెసేజ్ చెక్ చేయండి', hi: 'यह मैसेज जाँचें' } },
  draft_complaint: { name: 'draft_complaint', executor: 'app', confirm: true, description: 'Open the complaint drafter prefilled; she reviews before submitting anywhere.',
    params: { type: { type: 'string', enum: ['police', 'dv_pwdva', 'posh', 'cyber', 'nalsa'], required: true }, facts: { type: 'string', max: 2000 } }, label: { en: 'Draft a complaint', te: 'ఫిర్యాదు రాయండి', hi: 'शिकायत लिखें' } },
  build_safety_plan: { name: 'build_safety_plan', executor: 'app', confirm: true, description: 'Guided domestic-violence safety plan, saved PIN-locked in the vault.',
    params: { situation: { type: 'string', max: 400 } }, label: { en: 'Make a safety plan', te: 'భద్రతా ప్రణాళిక చేయండి', hi: 'सुरक्षा योजना बनाएँ' } },
  open_screen: { name: 'open_screen', executor: 'app', confirm: false, description: 'Open a registered screen of the app by feature id. Opening never starts, sends, submits or unlocks anything; PIN screens still ask for the PIN.',
    params: { feature: { type: 'string', enum: SCREENS, required: true } }, label: { en: 'Open', te: 'తెరవండి', hi: 'खोलें' } },
  save_note_to_vault: { name: 'save_note_to_vault', executor: 'app', confirm: true, description: 'Save a note in the vault with time, place and a hash.',
    params: { text: { type: 'string', required: true, max: 4000 } }, label: { en: 'Save to vault', te: 'వాల్ట్‌లో దాచండి', hi: 'वॉल्ट में सहेजें' } },
  call_trusted_contact: { name: 'call_trusted_contact', executor: 'app', confirm: true, description: 'Call one of her own trusted contacts (crisis support). Demo mode: test number.',
    params: { index: { type: 'number', min: 0, max: 9 } }, label: { en: 'Call my trusted contact', te: 'నా నమ్మకమైన వ్యక్తికి కాల్', hi: 'मेरे भरोसेमंद व्यक्ति को कॉल' } },
  get_my_status: { name: 'get_my_status', executor: 'brain', confirm: false, description: 'Readiness score, contacts and active trip, from data the app already has.',
    params: {}, label: { en: 'My safety status', te: 'నా భద్రత స్థితి', hi: 'मेरी सुरक्षा स्थिति' } },
};

export interface ToolProposal { tool: SakhiTool; args: Record<string, unknown>; label: string; confirm: boolean; executor: ToolSpec['executor'] }

/** Validate a proposal (from the rules, the brain, or any future model). Unknown tools and bad args are rejected. */
export function validateProposal(p: { tool?: unknown; args?: unknown }): { ok: true } | { ok: false; error: string } {
  if (typeof p.tool !== 'string' || !(p.tool in TOOLS)) return { ok: false, error: `unknown tool ${String(p.tool)}` };
  const spec = TOOLS[p.tool as SakhiTool];
  const args = (p.args && typeof p.args === 'object' ? p.args : {}) as Record<string, unknown>;
  for (const key of Object.keys(args)) if (!(key in spec.params)) return { ok: false, error: `unexpected argument ${key}` };
  for (const [key, f] of Object.entries(spec.params)) {
    const v = args[key];
    if (v === undefined) { if (f.required) return { ok: false, error: `missing ${key}` }; continue; }
    if (f.type === 'string[]') { if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) return { ok: false, error: `${key} must be a list of strings` }; continue; }
    if (typeof v !== f.type) return { ok: false, error: `${key} must be ${f.type}` };
    if (f.enum && !f.enum.includes(v as string)) return { ok: false, error: `${key} not allowed` };
    if (typeof v === 'string' && f.max && v.length > f.max) return { ok: false, error: `${key} too long` };
    if (typeof v === 'number' && ((f.min != null && v < f.min) || (f.max != null && v > f.max))) return { ok: false, error: `${key} out of range` };
  }
  // the app may have fewer screens than the guide's catalogue (configureAppGuide): never offer one it lacks
  if (p.tool === 'open_screen' && !isFeatureAvailable(String(args.feature))) return { ok: false, error: 'screen not in this app' };
  return { ok: true };
}

export function propose(tool: SakhiTool, args: Record<string, unknown>, lang: Lang, label?: string): ToolProposal | null {
  if (!validateProposal({ tool, args }).ok) return null;
  const spec = TOOLS[tool];
  return { tool, args, label: label ?? spec.label[lang], confirm: spec.confirm, executor: spec.executor };
}

/* ───────── execution policy (v6): what each tool may touch, how long it may take, whether it may retry ─────────
   The gate below runs before the app executes a proposal. Retries are only for read-only tools: anything that
   shares data, calls, navigates into an action or touches an emergency runs once, after her confirmation. */
export type ToolEffect = 'read' | 'navigate' | 'share' | 'call' | 'store' | 'emergency';
export type ToolNeed = 'location' | 'network' | 'contacts' | 'account';
export interface ToolPolicy { effect: ToolEffect; timeoutMs: number; retries: number; needs: ToolNeed[]; output: string; source: string }
const P = (effect: ToolEffect, output: string, source: string, needs: ToolNeed[] = [], timeoutMs = 3000): ToolPolicy => ({ effect, timeoutMs, retries: effect === 'read' ? 1 : 0, needs, output, source });

export const TOOL_POLICY: Record<SakhiTool, ToolPolicy> = {
  search_knowledge: P('read', 'chunks with citation ids', 'on-device library (each chunk carries its own source and check date)'),
  check_danger_signs: P('read', 'matched danger signs + helpline, never a diagnosis', 'MCP card (MoHFW / MWCD)'),
  check_scheme_eligibility: P('read', 'eligibility questions and rule result', 'scheme rules with official links'),
  check_scam: P('read', 'label, red flags, 1930', 'on-device scam rules + classifier'),
  get_my_status: P('read', 'readiness items from app data', 'this phone'),
  find_help_point: P('navigate', 'Safe Map with verified help points', 'help-point pack (verified flag per point)', ['location']),
  find_places: P('navigate', 'Safe Map search results', 'map provider (Apple MapKit / Google / server proxy)', ['location', 'network'], 9000),
  open_screen: P('navigate', 'a registered screen', 'app menu registry'),
  draft_complaint: P('navigate', 'prefilled draft she reviews', 'app'),
  build_safety_plan: P('store', 'PIN-locked plan in the vault', 'app'),
  save_note_to_vault: P('store', 'vault note with time and hash', 'app'),
  start_check_in: P('share', 'running check-in timer', 'app'),
  start_walk_with_me: P('share', 'protected journey', 'app'),
  share_live_location: P('share', 'live-location link to her contacts', 'app + server', ['location', 'contacts']),
  start_fake_call: P('navigate', 'fake incoming call screen', 'app'),
  call_helpline: P('call', 'dialler opened (demo: test number)', 'verified helpline list'),
  call_trusted_contact: P('call', 'dialler opened (demo: test number)', 'her own contacts', ['contacts']),
  request_sos: P('emergency', 'coordinator decision', 'SOS coordinator'),
};

export type GateResult = { allow: true; policy: ToolPolicy } | { allow: false; reason: 'invalid' | 'needs_confirmation' | 'coordinator_only' | 'offline' | 'missing_permission'; detail: string };
/** Decide whether the app may run a proposal now. `granted` lists the needs the app knows are met. */
export function gateTool(p: { tool?: unknown; args?: unknown }, ctx: { confirmedByUser: boolean; online: boolean; granted: ReadonlySet<ToolNeed>; viaCoordinator?: boolean }): GateResult {
  const v = validateProposal(p);
  if (!v.ok) return { allow: false, reason: 'invalid', detail: v.error };
  const tool = p.tool as SakhiTool;
  const spec = TOOLS[tool];
  const policy = TOOL_POLICY[tool];
  // only the SOS coordinator starts an SOS; the assistant can only hand it a request
  if (policy.effect === 'emergency' && !ctx.viaCoordinator) return { allow: false, reason: 'coordinator_only', detail: 'request_sos goes through the SOS coordinator gate' };
  if (spec.confirm && !ctx.confirmedByUser) return { allow: false, reason: 'needs_confirmation', detail: `${tool} needs her tap or spoken yes` };
  if (policy.needs.includes('network') && !ctx.online) return { allow: false, reason: 'offline', detail: `${tool} needs the internet` };
  // a screen she is sent to asks for its own permission in context; only actions are refused up front
  const missing = policy.effect === 'navigate' ? [] : policy.needs.filter((n) => n !== 'network' && !ctx.granted.has(n));
  if (missing.length) return { allow: false, reason: 'missing_permission', detail: missing.join(', ') };
  return { allow: true, policy };
}

/** Run a READ-ONLY tool with its timeout and retry budget. Side-effect tools are never retried here. */
export async function runReadTool<T>(tool: SakhiTool, fn: () => Promise<T>, now: () => number = Date.now): Promise<{ ok: true; value: T; attempts: number; ms: number } | { ok: false; error: 'timeout' | 'failed' | 'not_read_only'; attempts: number; ms: number }> {
  const pol = TOOL_POLICY[tool];
  const t0 = now();
  if (pol.effect !== 'read' && pol.effect !== 'navigate') return { ok: false, error: 'not_read_only', attempts: 0, ms: 0 };
  let last: 'timeout' | 'failed' = 'failed';
  for (let attempt = 1; attempt <= 1 + pol.retries; attempt++) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const value = await Promise.race([fn(), new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), pol.timeoutMs); })]);
      return { ok: true, value, attempts: attempt, ms: now() - t0 };
    } catch (e) { last = (e as Error)?.message === 'timeout' ? 'timeout' : 'failed'; }
    finally { clearTimeout(timer); }
  }
  return { ok: false, error: last, attempts: 1 + pol.retries, ms: now() - t0 };
}

/** A tool-call log line safe to keep: tool, outcome and timing only — never her words, arguments or results. */
export const toolLogLine = (tool: string, outcome: string, ms = 0) => `tool=${/^[a-z_]{3,40}$/.test(tool) ? tool : 'invalid'} outcome=${outcome.replace(/[^a-z_]/g, '').slice(0, 30)} ms=${Math.max(0, Math.round(ms))}`;

/** The tool names in the v6 product brief → what runs them in this app. 'not_connected' tools are NOT offered:
 *  no provider is connected (owner decision, docs/NAV_HOME_REDESIGN_V2.md), so Sakhi says so instead of guessing. */
export const REQUESTED_TOOLS: Record<string, { via: SakhiTool | 'map_screen' | 'journey_monitor' | 'not_connected'; note: string }> = {
  search_places: { via: 'find_places', note: 'map provider search' },
  get_place_details: { via: 'map_screen', note: 'place card on the Safe Map (provider data only)' },
  get_place_reviews: { via: 'not_connected', note: 'no review provider; ratings are never invented' },
  get_local_safety_information: { via: 'map_screen', note: 'zone alerts from verified reports (core zones.ts)' },
  get_traffic_information: { via: 'map_screen', note: 'live traffic only where the route provider returns it; labelled otherwise' },
  calculate_route: { via: 'map_screen', note: 'Apple MapKit (iOS) / Google Navigation (Android) directions' },
  compare_routes: { via: 'map_screen', note: 'route cards on the Directions sheet' },
  compare_transport: { via: 'not_connected', note: 'no cab or fare provider is connected' },
  create_protected_journey: { via: 'start_walk_with_me', note: 'Walk With Me' },
  share_journey: { via: 'share_live_location', note: 'live-location link, after her confirmation' },
  monitor_journey: { via: 'journey_monitor', note: 'core journey.ts runs during a journey she started' },
  detect_route_deviation: { via: 'journey_monitor', note: 'core journey.ts; asks her first, never starts SOS itself' },
  request_safety_confirmation: { via: 'start_check_in', note: 'check-in timer' },
  find_emergency_assistance: { via: 'find_help_point', note: 'verified help points, offline' },
  get_verified_schemes: { via: 'check_scheme_eligibility', note: 'scheme rules (screen removed in v5: points to helplines)' },
  search_local_knowledge: { via: 'search_knowledge', note: 'on-device library' },
  start_sos: { via: 'request_sos', note: 'SOS coordinator gate only' },
};
