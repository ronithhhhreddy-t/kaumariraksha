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
