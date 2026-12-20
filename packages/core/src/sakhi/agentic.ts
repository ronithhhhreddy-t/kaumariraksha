// Sakhi agentic layer (v7): one registry for every action Sakhi can take, and one runner that executes them.
// It wraps the v6 tools (tools.ts) and adds the tools from the v7 brief. Every tool declares:
//   input schema · output schema · permissions · action class · confirmation · timeout · retries · audit event.
// Action classes:
//   read_only    may run automatically when permitted (search, status, reading her own contacts)
//   reversible   runs after her permission (drafting a complaint, saving a reminder, adding a contact)
//   sensitive    needs her explicit confirmation (sharing location, calling, uploading evidence)
//   irreversible needs a strong confirmation with a clear explanation (submitting an official complaint);
//                emergency actions are also irreversible but go ONLY through the SOS coordinator.
// The runner never trusts a model: it validates arguments, refuses tools that have no real integration,
// de-duplicates repeated calls, enforces timeouts, retries only read-only tools, checks the output schema,
// and reports "done" only when the executor says the outcome was verified (e.g. the contact was read back).
import { TOOLS, TOOL_POLICY, validateProposal, type SakhiTool } from './tools.ts';
import type { Lang } from './lang.ts';

export type ActionClass = 'read_only' | 'reversible' | 'sensitive' | 'irreversible';
export type Confirmation = 'none' | 'confirm' | 'strong';
export type Permission = 'location' | 'contacts' | 'network' | 'account' | 'microphone' | 'camera' | 'photos' | 'files' | 'notifications';
export type AgentName = 'safety' | 'emergency' | 'scheme' | 'legal' | 'travel' | 'document' | 'everyday';
export type Executor = 'brain' | 'app' | 'coordinator' | 'server' | 'not_connected';
type InField = { type: 'string' | 'number' | 'boolean' | 'string[]'; enum?: readonly string[]; required?: boolean; max?: number; min?: number };
type OutField = { type: 'string' | 'number' | 'boolean' | 'object' | 'array'; required?: boolean };

export interface ToolDef {
  name: string; agent: AgentName; executor: Executor; description: string;
  input: Record<string, InField>; output: Record<string, OutField>;
  permissions: Permission[]; cls: ActionClass; confirmation: Confirmation;
  timeoutMs: number; retries: number; audit: string;
  /** for v6 tools: the existing tool it runs as */
  via?: SakhiTool;
  /** shown when the tool is refused because nothing real is connected */
  notConnected?: string;
  label: Record<Lang, string>;
}

const L = (en: string, te: string, hi: string) => ({ en, te, hi });
const confirmFor = (cls: ActionClass): Confirmation => (cls === 'read_only' ? 'none' : cls === 'irreversible' ? 'strong' : 'confirm');

/* ── v6 tools, re-described with v7 metadata (behaviour unchanged) ── */
const EFFECT_CLASS: Record<string, ActionClass> = { read: 'read_only', navigate: 'read_only', store: 'reversible', share: 'sensitive', call: 'sensitive', emergency: 'irreversible' };
const AGENT_OF: Record<SakhiTool, AgentName> = {
  search_knowledge: 'legal', request_sos: 'emergency', share_live_location: 'safety', start_check_in: 'safety', start_walk_with_me: 'travel', start_fake_call: 'safety',
  find_help_point: 'safety', find_places: 'travel', call_helpline: 'safety', check_danger_signs: 'safety', check_scheme_eligibility: 'scheme', check_scam: 'safety',
  draft_complaint: 'document', build_safety_plan: 'document', open_screen: 'everyday', save_note_to_vault: 'document', call_trusted_contact: 'safety', get_my_status: 'safety',
};
const PERMS_OF: Record<string, Permission[]> = { location: ['location'], network: ['network'], contacts: ['contacts'], account: ['account'] };
function fromV6(name: SakhiTool): ToolDef {
  const spec = TOOLS[name]; const pol = TOOL_POLICY[name];
  const cls = EFFECT_CLASS[pol.effect];
  // v6 asks for a tap on some navigate / store tools; keep the stricter of the two
  const confirmation: Confirmation = cls === 'irreversible' ? 'strong' : spec.confirm ? 'confirm' : confirmFor(cls);
  return {
    name, via: name, agent: AGENT_OF[name], executor: spec.executor, description: spec.description,
    input: spec.params, output: { done: { type: 'boolean', required: true } }, permissions: pol.needs.flatMap((n) => PERMS_OF[n] ?? []),
    cls, confirmation, timeoutMs: pol.timeoutMs, retries: pol.retries, audit: `sakhi.tool.${name}`, label: spec.label,
  };
}

/* ── v7 tools ── */
const def = (d: Omit<ToolDef, 'confirmation' | 'retries' | 'audit'> & Partial<Pick<ToolDef, 'confirmation' | 'retries'>>): ToolDef =>
  ({ confirmation: d.confirmation ?? confirmFor(d.cls), retries: d.retries ?? (d.cls === 'read_only' ? 1 : 0), audit: `sakhi.tool.${d.name}`, ...d });
const PHONE = { type: 'string', required: true, max: 20 } as const;
const V7: ToolDef[] = [
  def({ name: 'get_user_profile', agent: 'everyday', executor: 'app', cls: 'read_only', permissions: [], timeoutMs: 2000, description: 'Her name, language and setup state from this phone.', input: {}, output: { name: { type: 'string' }, lang: { type: 'string', required: true }, setup: { type: 'object', required: true } }, label: L('My profile', 'నా ప్రొఫైల్', 'मेरी प्रोफ़ाइल') }),
  def({ name: 'get_trusted_contacts', agent: 'safety', executor: 'app', cls: 'read_only', permissions: [], timeoutMs: 2000, description: 'Her saved trusted contacts (names, relation, order) — read from the encrypted store.', input: {}, output: { contacts: { type: 'array', required: true } }, label: L('My trusted contacts', 'నా నమ్మకమైన వ్యక్తులు', 'मेरे भरोसेमंद लोग') }),
  def({ name: 'add_trusted_contact', agent: 'safety', executor: 'app', cls: 'reversible', permissions: [], timeoutMs: 4000, description: 'Save a new trusted contact after she confirms the name and number. Read back to verify.', input: { name: { type: 'string', required: true, max: 60 }, phone: PHONE, relation: { type: 'string', max: 40 } }, output: { id: { type: 'string', required: true }, saved: { type: 'boolean', required: true } }, label: L('Save contact', 'కాంటాక్ట్ సేవ్ చేయండి', 'संपर्क सहेजें') }),
  def({ name: 'update_trusted_contact', agent: 'safety', executor: 'app', cls: 'reversible', permissions: [], timeoutMs: 4000, description: 'Change a trusted contact (name, number, relation or order).', input: { id: { type: 'string', required: true, max: 40 }, name: { type: 'string', max: 60 }, phone: { type: 'string', max: 20 }, relation: { type: 'string', max: 40 }, order: { type: 'number', min: 0, max: 9 } }, output: { saved: { type: 'boolean', required: true } }, label: L('Update contact', 'కాంటాక్ట్ మార్చండి', 'संपर्क बदलें') }),
  def({ name: 'get_current_location', agent: 'travel', executor: 'app', cls: 'read_only', permissions: ['location'], timeoutMs: 8000, description: 'Her current position on this phone, for map and route tools. Never shared by this tool.', input: {}, output: { lat: { type: 'number', required: true }, lng: { type: 'number', required: true }, accuracy: { type: 'number' } }, label: L('My location', 'నా లొకేషన్', 'मेरी लोकेशन') }),
  def({ name: 'find_nearby_places', via: 'find_places', agent: 'travel', executor: 'app', cls: 'read_only', permissions: ['location', 'network'], timeoutMs: 9000, description: 'Real places near her from the map provider (no invented ratings or showtimes).', input: TOOLS.find_places.params, output: { opened: { type: 'boolean', required: true } }, label: TOOLS.find_places.label }),
  def({ name: 'calculate_safe_route', agent: 'travel', executor: 'app', cls: 'read_only', permissions: ['location', 'network'], timeoutMs: 12000, description: 'Routes to a destination from the map provider, with the safety check along each.', input: { destination: { type: 'string', required: true, max: 120 }, mode: { type: 'string', enum: ['walk', 'drive', 'transit'] } }, output: { routes: { type: 'array', required: true } }, label: L('Safer route', 'సురక్షిత మార్గం', 'सुरक्षित रास्ता') }),
  def({ name: 'get_nearby_safety_advisories', agent: 'travel', executor: 'app', cls: 'read_only', permissions: ['location'], timeoutMs: 6000, description: 'Verified nearby alerts (source, distance, age, verification). Never invented.', input: { radius_m: { type: 'number', min: 100, max: 5000 } }, output: { alerts: { type: 'array', required: true } }, label: L('Nearby alerts', 'దగ్గరి హెచ్చరికలు', 'पास की चेतावनियाँ') }),
  def({ name: 'get_government_schemes', agent: 'scheme', executor: 'brain', cls: 'read_only', permissions: [], timeoutMs: 2000, description: 'Verified scheme records with source, check date, state, benefits, documents and how to apply.', input: { query: { type: 'string', required: true, max: 300 }, state: { type: 'string', enum: ['AP', 'TS', 'other'] } }, output: { answer: { type: 'object', required: true } }, label: L('Find schemes', 'పథకాలు వెతకండి', 'योजनाएँ खोजें') }),
  def({ name: 'search_verified_legal_information', via: 'search_knowledge', agent: 'legal', executor: 'brain', cls: 'read_only', permissions: [], timeoutMs: 2000, description: 'Cited legal and helpline information from the verified library.', input: TOOLS.search_knowledge.params, output: { chunks: { type: 'array', required: true } }, label: TOOLS.search_knowledge.label }),
  def({ name: 'prepare_complaint', agent: 'document', executor: 'brain', cls: 'reversible', permissions: [], timeoutMs: 3000, description: 'Build a complaint draft ONLY from facts she stated; missing details become questions, never guesses. Nothing is submitted.', input: { kind: { type: 'string', enum: ['police', 'cyber', 'dv', 'posh', 'legal_aid'], required: true } }, output: { draft: { type: 'object', required: true } }, label: L('Prepare complaint draft', 'ఫిర్యాదు ముసాయిదా', 'शिकायत का मसौदा') }),
  def({ name: 'generate_complaint_pdf', agent: 'document', executor: 'app', cls: 'reversible', permissions: ['files'], timeoutMs: 15000, description: 'Turn the draft she reviewed into a PDF on this phone. She chooses whether to share it.', input: { draft_id: { type: 'string', required: true, max: 40 } }, output: { uri: { type: 'string', required: true }, pages: { type: 'number' } }, label: L('Make PDF', 'PDF తయారు చేయండి', 'PDF बनाएँ') }),
  def({ name: 'submit_official_complaint', agent: 'document', executor: 'not_connected', cls: 'irreversible', permissions: ['network', 'account'], timeoutMs: 30000, description: 'Submit a complaint to an official portal.', notConnected: 'No verified official submission integration exists. Sakhi prepares the draft; she submits it herself (police station, cybercrime.gov.in, NCW).', input: { draft_id: { type: 'string', required: true, max: 40 } }, output: { reference: { type: 'string', required: true } }, label: L('Submit complaint', 'ఫిర్యాదు సమర్పించండి', 'शिकायत जमा करें') }),
  def({ name: 'extract_document_information', agent: 'document', executor: 'app', cls: 'read_only', permissions: ['files'], timeoutMs: 20000, description: 'Read text from a photo or PDF she attached (on-device OCR), then analyse it. Never claims a document is authentic.', input: { attachment_id: { type: 'string', required: true, max: 60 } }, output: { analysis: { type: 'object', required: true } }, label: L('Read document', 'పత్రం చదవండి', 'दस्तावेज़ पढ़ें') }),
  def({ name: 'create_safety_journey', via: 'start_walk_with_me', agent: 'travel', executor: 'app', cls: 'sensitive', permissions: ['location'], timeoutMs: 5000, description: 'Set up Walk With Me to a destination (route, ETA, who is told).', input: TOOLS.start_walk_with_me.params, output: { journeyId: { type: 'string', required: true } }, label: TOOLS.start_walk_with_me.label }),
  def({ name: 'start_journey_tracking', agent: 'travel', executor: 'app', cls: 'sensitive', permissions: ['location', 'contacts'], timeoutMs: 6000, description: 'Start monitoring a journey she created and share it with the contacts she picked.', input: { journey_id: { type: 'string', required: true, max: 40 } }, output: { tracking: { type: 'boolean', required: true } }, label: L('Start tracking', 'ట్రాకింగ్ మొదలు', 'ट्रैकिंग शुरू') }),
  def({ name: 'stop_journey_tracking', agent: 'travel', executor: 'app', cls: 'sensitive', permissions: [], timeoutMs: 4000, description: 'Stop journey monitoring. Needs her confirmation (and her PIN in the app), because it removes protection.', input: { journey_id: { type: 'string', required: true, max: 40 } }, output: { stopped: { type: 'boolean', required: true } }, label: L('Stop tracking', 'ట్రాకింగ్ ఆపండి', 'ट्रैकिंग बंद करें') }),
  def({ name: 'request_emergency_help', via: 'request_sos', agent: 'emergency', executor: 'coordinator', cls: 'irreversible', permissions: [], timeoutMs: 3000, description: 'Hand an SOS request to the SOS coordinator. Only the coordinator decides, escalates or ends.', input: TOOLS.request_sos.params, output: { accepted: { type: 'boolean', required: true } }, label: TOOLS.request_sos.label }),
  def({ name: 'trigger_sos', via: 'request_sos', agent: 'emergency', executor: 'coordinator', cls: 'irreversible', permissions: [], timeoutMs: 3000, description: 'Alias of request_emergency_help (coordinator only).', input: TOOLS.request_sos.params, output: { accepted: { type: 'boolean', required: true } }, label: TOOLS.request_sos.label }),
  def({ name: 'check_sos_status', agent: 'emergency', executor: 'app', cls: 'read_only', permissions: [], timeoutMs: 2000, description: 'The real state of the current SOS: each step done / queued / failed / simulated, who has answered.', input: {}, output: { active: { type: 'boolean', required: true }, steps: { type: 'array', required: true } }, label: L('SOS status', 'SOS స్థితి', 'SOS स्थिति') }),
  def({ name: 'upload_encrypted_evidence', agent: 'document', executor: 'app', cls: 'sensitive', permissions: ['network', 'account', 'files'], timeoutMs: 120000, description: 'Encrypt a vault item on this phone and back it up to her private storage. The original stays unchanged.', input: { item_id: { type: 'string', required: true, max: 60 } }, output: { uploaded: { type: 'boolean', required: true }, sha256: { type: 'string', required: true } }, label: L('Back up evidence', 'సాక్ష్యం బ్యాకప్', 'सबूत का बैकअप') }),
  def({ name: 'create_emergency_message', agent: 'emergency', executor: 'brain', cls: 'reversible', permissions: [], timeoutMs: 2000, description: 'Draft the message her contacts will receive. Drafting sends nothing.', input: { situation: { type: 'string', max: 300 }, lang: { type: 'string', enum: ['en', 'te', 'hi'] } }, output: { text: { type: 'string', required: true } }, label: L('Draft emergency message', 'అత్యవసర సందేశం రాయండి', 'आपात संदेश लिखें') }),
  def({ name: 'create_reminder', agent: 'everyday', executor: 'app', cls: 'reversible', permissions: ['notifications'], timeoutMs: 4000, description: 'Schedule a local reminder (medicine, check-in). Verified by reading the scheduled notification back.', input: { text: { type: 'string', required: true, max: 120 }, at: { type: 'string', required: true, max: 40 }, repeat: { type: 'string', enum: ['none', 'daily', 'weekly'] } }, output: { id: { type: 'string', required: true }, at: { type: 'string', required: true } }, label: L('Set reminder', 'రిమైండర్ పెట్టండి', 'रिमाइंडर लगाएँ') }),
  def({ name: 'navigate_to_feature', via: 'open_screen', agent: 'everyday', executor: 'app', cls: 'read_only', permissions: [], timeoutMs: 2000, description: 'Open a registered screen by feature id (never an arbitrary route).', input: TOOLS.open_screen.params, output: { opened: { type: 'boolean', required: true } }, label: TOOLS.open_screen.label }),
  def({ name: 'book_cab', agent: 'travel', executor: 'not_connected', cls: 'irreversible', permissions: ['network', 'account'], timeoutMs: 30000, description: 'Book a cab.', notConnected: 'No cab provider is connected (no authorised API). Sakhi can open your cab app and log the trip in Trips & Cab Log.', input: { destination: { type: 'string', required: true, max: 120 } }, output: { bookingId: { type: 'string', required: true } }, label: L('Book cab', 'క్యాబ్ బుక్', 'कैब बुक') }),
];

export const REGISTRY: Record<string, ToolDef> = Object.fromEntries([
  ...(Object.keys(TOOLS) as SakhiTool[]).map((n) => [n, fromV6(n)] as const),
  ...V7.map((d) => [d.name, d] as const),
]);

/* ───────── validation ───────── */
export function validateInput(tool: string, args: unknown): { ok: true } | { ok: false; error: string } {
  const d = REGISTRY[tool];
  if (!d) return { ok: false, error: `unknown tool ${tool}` };
  if (d.via) return validateProposal({ tool: d.via, args: args ?? {} });
  const a = (args && typeof args === 'object' ? args : {}) as Record<string, unknown>;
  for (const k of Object.keys(a)) if (!(k in d.input)) return { ok: false, error: `unexpected argument ${k}` };
  for (const [k, f] of Object.entries(d.input)) {
    const v = a[k];
    if (v === undefined) { if (f.required) return { ok: false, error: `missing ${k}` }; continue; }
    if (f.type === 'string[]') { if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) return { ok: false, error: `${k} must be a list of strings` }; continue; }
    if (typeof v !== f.type) return { ok: false, error: `${k} must be ${f.type}` };
    if (f.enum && !f.enum.includes(v as string)) return { ok: false, error: `${k} not allowed` };
    if (typeof v === 'string' && f.max && v.length > f.max) return { ok: false, error: `${k} too long` };
    if (typeof v === 'number' && ((f.min != null && v < f.min) || (f.max != null && v > f.max))) return { ok: false, error: `${k} out of range` };
  }
  if (tool === 'add_trusted_contact' || (tool === 'update_trusted_contact' && a.phone !== undefined)) {
    const digits = String(a.phone).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) return { ok: false, error: 'phone must be a 10-digit Indian mobile number' };
  }
  return { ok: true };
}
export function validateOutput(tool: string, out: unknown): { ok: true } | { ok: false; error: string } {
  const d = REGISTRY[tool];
  if (!d) return { ok: false, error: 'unknown tool' };
  if (!out || typeof out !== 'object') return { ok: false, error: 'output must be an object' };
  const o = out as Record<string, unknown>;
  for (const [k, f] of Object.entries(d.output)) {
    const v = o[k];
    if (v === undefined) { if (f.required) return { ok: false, error: `output missing ${k}` }; continue; }
    const t = Array.isArray(v) ? 'array' : typeof v;
    if (t !== f.type) return { ok: false, error: `output ${k} must be ${f.type}` };
  }
  return { ok: true };
}

/* ───────── runner ───────── */
export interface RunContext {
  /** what she has given for THIS call: nothing, a tap / spoken yes, or a strong confirmation (typed / held, after an explanation) */
  confirmation: Confirmation;
  online: boolean;
  granted: ReadonlySet<Permission>;
  now?: () => number;
}
export interface ToolCall { id: string; tool: string; args: Record<string, unknown>; /** same key = same intent; a repeat is not run twice */ idempotencyKey?: string }
export type ExecResult = { ok: true; output: Record<string, unknown>; /** the executor read the result back (saved row, scheduled notification, opened screen) */ verified: boolean } | { ok: false; error: string; retryable?: boolean };
export type ToolExecutor = (args: Record<string, unknown>) => Promise<ExecResult>;
export type Outcome = 'completed' | 'unverified' | 'needs_confirmation' | 'refused' | 'not_connected' | 'coordinator_only' | 'offline' | 'missing_permission' | 'invalid' | 'timeout' | 'failed' | 'duplicate';
export interface RunResult { callId: string; tool: string; outcome: Outcome; output?: Record<string, unknown>; detail: string; attempts: number; ms: number; cls?: ActionClass; needs?: Confirmation }
/** Audit events carry the tool, class, outcome and timing — never her words, arguments or results. */
export interface AuditEvent { at: number; event: string; tool: string; cls: ActionClass | 'unknown'; outcome: Outcome; ms: number; attempts: number }

const RANK: Record<Confirmation, number> = { none: 0, confirm: 1, strong: 2 };
const DEDUP_MS = 60_000;
const stable = (v: unknown): string => (v && typeof v === 'object' ? (Array.isArray(v) ? `[${v.map(stable).join(',')}]` : `{${Object.keys(v as object).sort().map((k) => `${k}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`) : JSON.stringify(v));

export function createToolRunner(executors: Partial<Record<string, ToolExecutor>>, audit: (e: AuditEvent) => void = () => {}) {
  const recent = new Map<string, { at: number; result: RunResult }>();
  async function run(call: ToolCall, ctx: RunContext): Promise<RunResult> {
    const now = ctx.now ?? Date.now;
    const t0 = now();
    const d = REGISTRY[call.tool];
    const done = (outcome: Outcome, detail: string, extra: Partial<RunResult> = {}): RunResult => {
      const r: RunResult = { callId: call.id, tool: call.tool, outcome, detail, attempts: 0, ms: now() - t0, cls: d?.cls, ...extra };
      audit({ at: t0, event: d?.audit ?? 'sakhi.tool.unknown', tool: /^[a-z_]{3,40}$/.test(call.tool) ? call.tool : 'invalid', cls: d?.cls ?? 'unknown', outcome, ms: r.ms, attempts: r.attempts });
      return r;
    };
    if (!d) return done('invalid', `unknown tool ${call.tool}`);
    const v = validateInput(call.tool, call.args);
    if (!v.ok) return done('invalid', v.error);
    // emergency: never executed here, whatever the confirmation
    if (d.executor === 'coordinator') return done('coordinator_only', 'Only the SOS coordinator can start, escalate or end an SOS.');
    if (d.executor === 'not_connected') return done('not_connected', d.notConnected ?? 'Not connected.');
    if (RANK[ctx.confirmation] < RANK[d.confirmation]) return done('needs_confirmation', d.confirmation === 'strong' ? 'Needs a strong confirmation after the explanation.' : 'Needs her tap or spoken yes.', { needs: d.confirmation });
    if (d.permissions.includes('network') && !ctx.online) return done('offline', 'Needs the internet.');
    const missing = d.permissions.filter((p) => p !== 'network' && !ctx.granted.has(p));
    if (missing.length) return done('missing_permission', missing.join(', '));
    // duplicate protection for anything with an effect: same key (or same tool + args) within a minute runs once
    const key = call.idempotencyKey ?? (d.cls === 'read_only' ? null : `${call.tool}|${stable(call.args)}`);
    if (key) {
      const prev = recent.get(key);
      if (prev && t0 - prev.at < DEDUP_MS && prev.result.outcome === 'completed') return done('duplicate', `Already done (call ${prev.result.callId}); not repeated.`, { output: prev.result.output });
    }
    const exec = executors[call.tool] ?? (d.via ? executors[d.via] : undefined);
    if (!exec) return done('not_connected', 'This app build has no executor for this tool.');
    const tries = d.cls === 'read_only' ? 1 + d.retries : 1;
    let lastErr = 'failed'; let timedOut = false; let attempts = 0;
    for (let i = 0; i < tries; i++) {
      attempts++;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const res = await Promise.race([exec(call.args), new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error('__timeout__')), d.timeoutMs); })]);
        if (!res.ok) { lastErr = res.error; timedOut = false; if (!res.retryable) break; continue; }
        const o = validateOutput(call.tool, res.output);
        if (!o.ok) return done('failed', `bad output: ${o.error}`, { attempts });
        const result = done(res.verified ? 'completed' : 'unverified', res.verified ? 'Done and checked.' : 'The app ran it but could not confirm the result.', { output: res.output, attempts });
        if (key && result.outcome === 'completed') recent.set(key, { at: t0, result });
        return result;
      } catch (e) { timedOut = (e as Error)?.message === '__timeout__'; lastErr = timedOut ? 'timed out' : String((e as Error)?.message ?? e); }
      finally { clearTimeout(timer); }
    }
    return done(timedOut ? 'timeout' : 'failed', lastErr, { attempts });
  }
  return { run };
}

/** What Sakhi says for an outcome — never "done" unless it was completed and verified. */
export function outcomeText(r: RunResult, lang: Lang): string {
  const name = REGISTRY[r.tool]?.label[lang] ?? r.tool;
  const T: Record<Outcome, Record<Lang, string>> = {
    completed: L(`${name}: done.`, `${name}: పూర్తయింది.`, `${name}: हो गया।`),
    unverified: L(`${name}: I asked the app to do this, but I could not confirm it worked. Please check.`, `${name}: యాప్‌కు చెప్పాను, కానీ అయిందో లేదో నిర్ధారించలేకపోయాను. దయచేసి చూడండి.`, `${name}: मैंने ऐप से कहा, पर पक्का नहीं कर पाई कि हुआ या नहीं। कृपया देख लें।`),
    needs_confirmation: L(`${name}: shall I go ahead?`, `${name}: కొనసాగించనా?`, `${name}: क्या आगे बढ़ूँ?`),
    refused: L(`I can't do that.`, 'అది చేయలేను.', 'यह मैं नहीं कर सकती।'),
    not_connected: L(`${name}: not available — ${r.detail}`, `${name}: అందుబాటులో లేదు — ${r.detail}`, `${name}: उपलब्ध नहीं — ${r.detail}`),
    coordinator_only: L('The SOS screen handles this.', 'దీన్ని SOS స్క్రీన్ చూసుకుంటుంది.', 'यह SOS स्क्रीन संभालती है।'),
    offline: L(`${name} needs the internet. It is not done.`, `${name}కి ఇంటర్నెట్ కావాలి. ఇది జరగలేదు.`, `${name} के लिए इंटरनेट चाहिए। यह नहीं हुआ।`),
    missing_permission: L(`${name} needs permission (${r.detail}). Nothing was done.`, `${name}కి అనుమతి కావాలి (${r.detail}). ఏమీ చేయలేదు.`, `${name} के लिए अनुमति चाहिए (${r.detail})। कुछ नहीं किया गया।`),
    invalid: L(`I couldn't do that (${r.detail}).`, `అది చేయలేకపోయాను (${r.detail}).`, `यह नहीं कर पाई (${r.detail})।`),
    timeout: L(`${name} took too long and was stopped. Nothing is confirmed.`, `${name}కి చాలా సమయం పట్టింది, ఆపేశాను. ఏదీ నిర్ధారించలేదు.`, `${name} में बहुत समय लगा, रोक दिया। कुछ पक्का नहीं हुआ।`),
    failed: L(`${name} did not work. Nothing is confirmed.`, `${name} పనిచేయలేదు. ఏదీ నిర్ధారించలేదు.`, `${name} नहीं हो पाया। कुछ पक्का नहीं हुआ।`),
    duplicate: L(`${name} was already done; I did not repeat it.`, `${name} ఇప్పటికే అయింది; మళ్ళీ చేయలేదు.`, `${name} पहले ही हो चुका है; दोबारा नहीं किया।`),
  };
  return T[r.outcome][lang];
}
