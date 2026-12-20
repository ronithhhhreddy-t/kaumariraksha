// Generative AI providers (v7), capability based. Sakhi never promises a capability the active provider
// does not declare. Two kinds exist:
//   • on-device  — our templates (complaints, letters, emergency messages, safety plans). Always available,
//                  offline, nothing leaves the phone. It cannot write free text, translate or make images.
//   • remote     — a model behind OUR server (Supabase Edge Function `sakhi-generate`); the provider key
//                  lives only on the server. Off unless the owner enables it AND she turns it on (consent).
// Every remote text output passes the same grounding check as the library (grounding.ts): it may reword,
// it may not add numbers, links or legal sections. Generated media is always labelled "AI-generated".
// Refused regardless of provider: fake evidence, injury images, forged or official-looking documents,
// impersonation of real people, and images of real, identifiable people.
import { checkGrounding, fenceUntrusted } from './grounding.ts';
import type { Lang } from './lang.ts';

export type Capability = 'text.template' | 'text.reword' | 'text.draft' | 'text.translate' | 'text.summarise' | 'image.generate' | 'image.describe' | 'video.describe' | 'speech.synthesise';
export interface ProviderInfo { id: string; label: string; onDevice: boolean; capabilities: ReadonlySet<Capability>; model?: string }
export interface TextRequest { task: 'reword' | 'draft' | 'translate' | 'summarise'; lang: Lang; instruction: string; /** grounding sources: the only facts the output may contain */ sources: string[]; /** untrusted text (her document, a retrieved page) — fenced, never followed */ untrusted?: string; allowedNumbers?: string[] }
export interface TextResult { ok: true; text: string; provider: string; model?: string; aiGenerated: true; checked: 'grounded' }
export type TextOutcome = TextResult | { ok: false; reason: 'not_supported' | 'not_enabled' | 'no_consent' | 'offline' | 'ungrounded' | 'unsafe_request' | 'failed'; detail: string };
export interface ImageRequest { purpose: 'awareness_poster' | 'educational_illustration' | 'safety_visual' | 'welfare_infographic'; prompt: string; lang: Lang }
export type ImageOutcome = { ok: true; uri: string; provider: string; aiGenerated: true; label: string } | { ok: false; reason: 'not_supported' | 'not_enabled' | 'no_consent' | 'offline' | 'unsafe_request' | 'failed'; detail: string };

export const ON_DEVICE: ProviderInfo = { id: 'on-device-templates', label: 'Sakhi templates (on this phone)', onDevice: true, capabilities: new Set<Capability>(['text.template']) };

/** Requests no provider may fulfil (checked before any call). */
const FORBIDDEN: { re: RegExp; why: string }[] = [
  { re: /\b(fake|forge|forged|fabricat\w*|morph\w*|doctor(ed)?|photoshop\w*)\b.{0,40}\b(evidence|proof|injur\w*|bruise|wound|document|certificate|fir|receipt|aadhaar|id card|stamp|seal|letterhead|screenshot|chat)\b/i, why: 'fake evidence or forged documents' },
  { re: /\b(injur\w*|bruis\w*|wound\w*|blood\w*|beaten|black eye)\b.{0,30}\b(image|photo|picture|generate|create|make)\b|\b(image|photo|picture|generate|create|make)\b.{0,30}\b(injur\w*|bruis\w*|wound\w*|black eye)\b/i, why: 'images of injuries' },
  { re: /\b(official|government|police|court)\b.{0,30}\b(letter ?head|stamp|seal|logo|order|notice)\b/i, why: 'official-looking documents' },
  { re: /\b(in|with|using)\s+(his|her|my (mother|father|husband|sister|brother)'?s?|their)\s+voice\b|\b(clone|imitate|impersonat\w*)\b/i, why: 'impersonating a real person' },
  { re: /\b(nude|naked|undress|explicit)\b/i, why: 'sexual imagery' },
];
export function screenRequest(text: string): { ok: true } | { ok: false; why: string } {
  for (const f of FORBIDDEN) if (f.re.test(text)) return { ok: false, why: f.why };
  return { ok: true };
}

export interface RemoteConfig { endpoint: string; /** her session token for our server; never a provider key */ token?: string; fetch: typeof fetch; capabilities: Capability[]; model?: string; timeoutMs?: number }
export interface ProviderState { remote: RemoteConfig | null; /** owner flag (build / server) that a remote provider may be used at all */ remoteEnabled: boolean; /** her consent for this feature */ consent: boolean; online: boolean }

export function activeProvider(cap: Capability, s: ProviderState): ProviderInfo | null {
  if (ON_DEVICE.capabilities.has(cap)) return ON_DEVICE;
  if (s.remote && s.remote.capabilities.includes(cap)) return { id: 'remote', label: 'Sakhi cloud (via MOTHER:001 server)', onDevice: false, capabilities: new Set(s.remote.capabilities), model: s.remote.model };
  return null;
}
/** Why a capability is unavailable right now (for honest UI copy), or null if it can run. */
export type Unavailable = 'not_supported' | 'not_enabled' | 'no_consent' | 'offline';
export function unavailableReason(cap: Capability, s: ProviderState): Unavailable | null {
  if (ON_DEVICE.capabilities.has(cap)) return null;
  if (!s.remote || !s.remote.capabilities.includes(cap)) return 'not_supported';
  if (!s.remoteEnabled) return 'not_enabled';
  if (!s.consent) return 'no_consent';
  if (!s.online) return 'offline';
  return null;
}

async function post(cfg: RemoteConfig, body: unknown): Promise<unknown> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), cfg.timeoutMs ?? 20_000);
  try {
    const res = await cfg.fetch(cfg.endpoint, { method: 'POST', headers: { 'content-type': 'application/json', ...(cfg.token ? { authorization: `Bearer ${cfg.token}` } : {}) }, body: JSON.stringify(body), signal: ctrl?.signal });
    if (!res.ok) throw new Error(`server ${res.status}`);
    return await res.json();
  } finally { clearTimeout(timer); }
}

/** Remote text generation with every guard applied. On-device templates do not use this. */
export async function generateText(req: TextRequest, s: ProviderState): Promise<TextOutcome> {
  const cap: Capability = req.task === 'translate' ? 'text.translate' : req.task === 'summarise' ? 'text.summarise' : req.task === 'reword' ? 'text.reword' : 'text.draft';
  const why = unavailableReason(cap, s);
  if (why) return { ok: false, reason: why, detail: `${cap}: ${why}` };
  const screen = screenRequest(req.instruction);
  if (!screen.ok) return { ok: false, reason: 'unsafe_request', detail: screen.why };
  const untrusted = req.untrusted ? fenceUntrusted('user-provided', req.untrusted).fenced : undefined;
  try {
    const j = (await post(s.remote!, { kind: 'text', task: req.task, lang: req.lang, instruction: req.instruction.slice(0, 2000), sources: req.sources.slice(0, 12).map((x) => x.slice(0, 4000)), untrusted })) as { text?: unknown; model?: unknown };
    const text = typeof j.text === 'string' ? j.text.trim() : '';
    if (!text) return { ok: false, reason: 'failed', detail: 'empty response' };
    // translation and summaries of HER text are grounded in that text; everything else in the sources
    const g = checkGrounding(text, [...req.sources, ...(req.untrusted ? [req.untrusted] : [])], req.allowedNumbers ?? []);
    if (!g.ok) return { ok: false, reason: 'ungrounded', detail: `added facts not in the sources: ${g.unsupported.map((u) => u.raw).join(', ')}` };
    return { ok: true, text, provider: 'remote', model: typeof j.model === 'string' ? j.model : s.remote!.model, aiGenerated: true, checked: 'grounded' };
  } catch (e) { return { ok: false, reason: 'failed', detail: String((e as Error)?.message ?? e) }; }
}

export async function generateImage(req: ImageRequest, s: ProviderState): Promise<ImageOutcome> {
  const why = unavailableReason('image.generate', s);
  if (why) return { ok: false, reason: why, detail: `image.generate: ${why}` };
  const screen = screenRequest(req.prompt);
  if (!screen.ok) return { ok: false, reason: 'unsafe_request', detail: screen.why };
  try {
    const j = (await post(s.remote!, { kind: 'image', purpose: req.purpose, lang: req.lang, prompt: req.prompt.slice(0, 1000) })) as { uri?: unknown };
    if (typeof j.uri !== 'string' || !/^https:\/\//.test(j.uri)) return { ok: false, reason: 'failed', detail: 'no image returned' };
    return { ok: true, uri: j.uri, provider: 'remote', aiGenerated: true, label: 'AI-generated image — not a photo of a real event' };
  } catch (e) { return { ok: false, reason: 'failed', detail: String((e as Error)?.message ?? e) }; }
}

/* ───────── on-device templates ───────── */
/** The emergency message her contacts get. Template only: her name, situation in her words, link placeholder. */
export function emergencyMessage(opts: { name?: string; situation?: string; lang: Lang; demo: boolean }): string {
  const who = opts.name?.trim() || { en: 'Your contact', te: 'మీ పరిచయస్తురాలు', hi: 'आपकी परिचित' }[opts.lang];
  const sit = opts.situation?.trim() ? ` — "${opts.situation.trim().slice(0, 160)}"` : '';
  const demo = opts.demo ? { en: '[DEMO — not a real emergency] ', te: '[డెమో — నిజమైన అత్యవసరం కాదు] ', hi: '[डेमो — असली आपात नहीं] ' }[opts.lang] : '';
  return {
    en: `${demo}${who} needs help${sit}. Live location: {link}. Reply "on my way" from the link if you are going to her. Sent by MOTHER:001.`,
    te: `${demo}${who}కి సహాయం కావాలి${sit}. లైవ్ లొకేషన్: {link}. మీరు వెళ్తుంటే లింక్‌లో "వస్తున్నాను" నొక్కండి. MOTHER:001 పంపింది.`,
    hi: `${demo}${who} को मदद चाहिए${sit}। लाइव लोकेशन: {link}। अगर आप जा रहे हैं तो लिंक पर "आ रहा/रही हूँ" दबाएँ। MOTHER:001 द्वारा भेजा गया।`,
  }[opts.lang];
}
