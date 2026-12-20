// Sakhi on the phone: runs the on-device orchestrator (@mother/core sakhi v7: brain first, then specialist agents),
// keeps the conversation in the encrypted app state, speaks replies, and carries out the ONE action a reply
// proposes — only after her tap or spoken "yes". An SOS proposal goes through the coordinator gate
// (agent.gateAssistantSos), which re-checks her own words; Sakhi itself can never start or cancel an SOS.
// v7 actions (reminder, complaint PDF) run through sakhi.createToolRunner, which reports "done" only when the
// executor read the result back.
import { Linking, Alert } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import type { useRouter } from 'expo-router';
import { routeForFeature } from '../nav/config';
type Router = ReturnType<typeof useRouter>;
import { agent, sakhi } from '@mother/core';
import { getState, update, uid } from '../state/store';
import { trigger, envNow } from '../sos/engine';
import { currentSession } from '../platform/auth';
import { log } from '../platform/log';
import { readText } from '../../modules/mother-native';
import { speak, stopSpeaking } from './voice';
import { readPlate } from '../ride/rides';

type Lang = 'en' | 'te' | 'hi';
export type Reply = sakhi.SakhiReply;
export type Extra = Omit<sakhi.OrchestratedReply, 'reply'>;
export type LogItem = { id: string; role: 'user' | 'sakhi'; text: string; at: number; via?: 'voice' | 'text'; reply?: Reply; extra?: Extra; attachments?: { id: string; kind: string; name?: string }[]; result?: string };

let orch: ReturnType<typeof sakhi.createOrchestrator> | null = null;
let lastUserText = '';

function options(): sakhi.OrchestratorOptions {
  const s = getState();
  return {
    lang: s.settings.lang,
    codeWord: s.settings.triggers.codeWord ? s.settings.codeWord : undefined,
    pregnantOrInfant: s.medical.pregnant || s.children.some((c) => Date.now() - new Date(c.dob).getTime() < 365 * 86400_000),
    contacts: s.contacts.map((c) => c.phone),
    remember: s.sakhi.remember,
    state: 'AP',
    me: { name: s.profile?.name || undefined },
  };
}
/** Saved state: v7 {brain, complaint}; a v6 brain session is wrapped so old conversations carry on. */
function savedState(): sakhi.OrchestratorState | undefined {
  const saved = getState().sakhi.session as (sakhi.OrchestratorState & sakhi.SakhiSession) | null;
  if (!saved) return undefined;
  if (saved.brain && Array.isArray(saved.brain.turns)) return saved;
  if (Array.isArray(saved.turns)) return { brain: saved, complaint: null };
  return undefined;
}
/** Warm the library index so her first question is instant. */
export const warmSakhi = () => { sakhi.warmSearch(); orch ??= sakhi.createOrchestrator(options(), savedState()); };

/** "I'm getting into this cab" + a photo: Sakhi hands the photo to Cab Safety, which reads the plate, badge and colour
 *  on the phone and asks her to check them before anyone is texted. */
const CAB = /\b(cab|taxi|uber|ola|rapido|auto|car|ride)\b|క్యాబ్|ట్యాక్సీ|ఆటో|కారు|कैब|टैक्सी|ऑटो|गाड़ी|गाडी/i;
export function cabPhoto(text: string, att: Picked | null, via: 'voice' | 'text', router: Router): boolean {
  if (!att || att.kind !== 'image' || !att.uri || !CAB.test(text)) return false;
  const s = getState();
  const lang = s.settings.lang;
  const say = { en: "Opening Cab Safety with your photo. I'll read the number plate, the model badge and the colour on this phone; check them before your contacts get the details.",
    te: 'మీ ఫోటోతో క్యాబ్ సేఫ్టీ తెరుస్తున్నాను. నంబర్ ప్లేట్, మోడల్, రంగు ఫోన్‌లోనే చదువుతాను; మీ కాంటాక్ట్‌లకు పంపే ముందు సరిచూడండి.',
    hi: 'आपकी फ़ोटो के साथ कैब सेफ़्टी खोल रही हूँ। नंबर प्लेट, मॉडल और रंग फ़ोन पर ही पढ़ूँगी; संपर्कों को भेजने से पहले जाँच लें।' }[lang];
  const items: LogItem[] = [...(s.sakhi.log as LogItem[]), { id: uid('u_'), role: 'user' as const, text: text.trim(), at: Date.now(), via, attachments: [{ id: att.id, kind: att.kind, name: att.name }] }, { id: uid('s_'), role: 'sakhi' as const, text: say, at: Date.now(), via }].slice(-80);
  update(() => ({ sakhi: { ...getState().sakhi, log: s.sakhi.save ? items : items.slice(-12) } }));
  if (s.sakhi.speak) speak(say, lang, { voice: s.sakhi.voice[lang], rate: s.sakhi.rate });
  router.navigate({ pathname: '/(tabs)/map/ride', params: { photo: att.uri } } as never, { withAnchor: true });
  // and say in the chat what the phone read from the photo, so the answer is here too
  const uri = att.uri;
  readPlate(uri).then((o) => {
    const plate = o.candidates[0]?.plate;
    const model = [o.vehicle?.make, o.vehicle?.model].filter(Boolean).join(' ');
    const colour = o.colour && o.colour.confidence >= 0.3 ? o.colour.name : '';
    const L = getState().settings.lang;
    const parts = L === 'te'
      ? [plate ? `నంబర్ ప్లేట్: ${plate}` : 'నంబర్ ప్లేట్ చదవలేకపోయాను', model ? `మోడల్ (బ్యాడ్జ్ నుండి): ${model}` : 'మోడల్ బ్యాడ్జ్ కనిపించలేదు, క్యాబ్ సేఫ్టీలో ఎంచుకోండి', colour ? `రంగు (అంచనా): ${colour}` : '']
      : L === 'hi'
        ? [plate ? `नंबर प्लेट: ${plate}` : 'नंबर प्लेट नहीं पढ़ पाई', model ? `मॉडल (बैज से): ${model}` : 'मॉडल का बैज नहीं दिखा, कैब सेफ़्टी में चुनें', colour ? `रंग (अंदाज़ा): ${colour}` : '']
        : [plate ? `Number plate: ${plate}` : "I couldn't read the number plate", model ? `Model (from the badge): ${model}` : 'No model badge visible: pick the model in Cab Safety', colour ? `Colour (estimate): ${colour}` : ''];
    const tail = L === 'te' ? 'క్యాబ్ సేఫ్టీలో నింపాను; పంపే ముందు సరిచూడండి.' : L === 'hi' ? 'कैब सेफ़्टी में भर दिया है; भेजने से पहले जाँच लें।' : "I've filled these in Cab Safety; check them before sharing.";
    const msg = `${parts.filter(Boolean).join(' · ')}. ${tail}`;
    const cur = getState().sakhi;
    const next = [...(cur.log as LogItem[]), { id: uid('s_'), role: 'sakhi' as const, text: msg, at: Date.now(), via }].slice(-80);
    update(() => ({ sakhi: { ...getState().sakhi, log: cur.save ? next : next.slice(-12) } }));
  }).catch((e) => log.warn('sakhi', 'cab photo read failed', e));
  return true;
}

export function send(text: string, via: 'voice' | 'text', router: Router, more: { attachments?: (sakhi.Attachment & { name?: string })[]; trusted?: boolean; onStage?: (e: sakhi.StageEvent) => void } = {}): sakhi.OrchestratedReply | null {
  const q = text.trim() || (more.attachments?.length ? 'What is this document?' : '');
  if (!q) return null;
  lastUserText = q;
  // options can change between turns (language, contacts): rebuild with the same state
  const cur = orch?.state() ?? savedState();
  orch = sakhi.createOrchestrator(options(), cur);
  const o = orch.respond(q, { attachments: more.attachments, trusted: more.trusted, onStage: more.onStage });
  const r = o.reply;
  const { reply: _r, ...extra } = o;
  const s = getState();
  const atts = more.attachments?.map((a) => ({ id: a.id, kind: a.kind, name: a.name }));
  const items: LogItem[] = [...(s.sakhi.log as LogItem[]), { id: uid('u_'), role: 'user' as const, text: q, at: Date.now(), via, attachments: atts }, { id: uid('s_'), role: 'sakhi' as const, text: r.text, at: Date.now(), via, reply: r, extra }].slice(-80);
  update(() => ({ sakhi: { ...getState().sakhi, log: s.sakhi.save ? items : items.slice(-12), session: s.sakhi.save ? orch!.state() : null } }));

  if (r.sos?.auto) requestSos(r, router, r.sos.confirmedByUser);
  else if (r.action?.confirmed) runAction(r.action, router, r);
  if (s.sakhi.speak && r.speech && !(r.sos?.silent)) speak(r.speech, r.lang, { voice: s.sakhi.voice[r.lang], rate: s.sakhi.rate });
  return o;
}

/* ───────── v7 actions: reminder, complaint PDF (tool runner: validate → confirm → run → read back) ───────── */
const drafts = (): Map<string, sakhi.ComplaintDraft> => {
  const m = new Map<string, sakhi.ComplaintDraft>();
  for (const i of getState().sakhi.log as LogItem[]) if (i.extra?.complaint?.draft) m.set(i.extra.complaint.draft.id, i.extra.complaint.draft);
  return m;
};
const executors: Partial<Record<string, sakhi.ToolExecutor>> = {
  create_reminder: async (a) => {
    const at = new Date(String(a.at));
    if (Number.isNaN(at.getTime())) return { ok: false, error: 'bad time' };
    const perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return { ok: false, error: 'notifications are off for this app' };
    const content = { title: 'Sakhi reminder', body: String(a.text) };
    const id = await Notifications.scheduleNotificationAsync({
      content,
      trigger: a.repeat === 'daily'
        ? { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: at.getHours(), minute: at.getMinutes() }
        : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    return { ok: true, output: { id, at: at.toISOString() }, verified: scheduled.some((n) => n.identifier === id) };
  },
  generate_complaint_pdf: async (a) => {
    const d = drafts().get(String(a.draft_id));
    if (!d) return { ok: false, error: 'draft not found on this phone' };
    const { uri, numberOfPages } = await Print.printToFileAsync({ html: sakhi.draftToHtml(d) });
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: d.subject });
    return { ok: true, output: { uri, pages: numberOfPages }, verified: Boolean(uri) };
  },
};
const runner = sakhi.createToolRunner(executors, (e) => log.trace('sakhi', `${e.event} ${e.tool} ${e.outcome} ${e.ms}ms`));

/** Her tap on a proposal card. Writes the honest outcome under the reply. */
export async function runProposal(item: LogItem, p: sakhi.Proposal): Promise<sakhi.RunResult> {
  const s = getState();
  const granted = new Set<sakhi.Permission>(['files', 'notifications', ...(s.contacts.length ? ['contacts' as const] : []), ...(currentSession() ? ['account' as const] : [])]);
  const res = await runner.run({ id: uid('call_'), tool: p.tool, args: p.args, idempotencyKey: `${item.id}:${p.tool}` }, { confirmation: p.confirmation, online: envNow(s).network !== 'none', granted });
  const text = sakhi.outcomeText(res, s.settings.lang) + (res.outcome === 'failed' ? ` (${res.detail})` : '');
  update(() => ({ sakhi: { ...getState().sakhi, log: (getState().sakhi.log as LogItem[]).map((l) => (l.id === item.id ? { ...l, result: text } : l)) } }));
  return res;
}

/* ───────── attachments: picked here, read on this phone (Apple Vision / ML Kit), never uploaded ───────── */
export type Picked = sakhi.Attachment & { name?: string; problem?: string; uri?: string };
export async function pickAttachment(from: 'camera' | 'photos' | 'file'): Promise<Picked | null> {
  let uri: string | undefined; let name: string | undefined; let mime = 'image/jpeg'; let size: number | undefined;
  if (from === 'file') {
    const r = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'], copyToCacheDirectory: true });
    if (r.canceled) return null;
    ({ uri, name } = r.assets[0]); mime = r.assets[0].mimeType ?? mime; size = r.assets[0].size;
  } else {
    const perm = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Sakhi', from === 'camera' ? 'Camera access is off for this app.' : 'Photo access is off for this app.'); return null; }
    const r = from === 'camera' ? await ImagePicker.launchCameraAsync({ quality: 0.9 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (r.canceled) return null;
    ({ uri } = r.assets[0]); name = r.assets[0].fileName ?? undefined; mime = r.assets[0].mimeType ?? mime; size = r.assets[0].fileSize;
  }
  const kind: sakhi.Attachment['kind'] = mime === 'application/pdf' ? 'pdf' : 'image';
  const check = sakhi.checkAttachment({ kind, bytes: size ?? 0 });
  if (!check.ok) return { id: uid('att_'), kind, name, problem: check.reason };
  // shortcut: PDFs are not text-read yet (needs PDFKit / PdfRenderer page rendering); she is asked for a photo instead
  if (kind === 'pdf') return { id: uid('att_'), kind, name, problem: 'I can’t read PDF files yet. Take a photo or screenshot of the page instead.' };
  if (!readText) return { id: uid('att_'), kind, name, problem: 'Reading text needs the full app build (not available here).' };
  const o = await readText(uri!);
  if (!o.ok) return { id: uid('att_'), kind, name, problem: `Couldn’t read this image (${o.error}).` };
  return { id: uid('att_'), kind, name, uri, ocr: { text: o.text, engine: o.engine, confidence: o.confidence, langHints: o.langHints, ms: o.ms } };
}

/** SOS card → the coordinator gate. Auto cards come from the urgency rules; a tap is her confirmation. */
export function requestSos(r: Reply, router: Router, confirmedByUser: boolean) {
  const gate = agent.gateAssistantSos({
    origin: 'llm', kind: r.sos?.kind ?? 'safety', silent: Boolean(r.sos?.silent), reason: r.sos?.reason ?? 'Sakhi',
    userText: lastUserText, confirmation: confirmedByUser ? { origin: 'user', at: Date.now() } : null, now: Date.now(), codeWord: getState().settings.triggers.codeWord ? getState().settings.codeWord : undefined,
  });
  if (!gate.allow) return gate;
  if (gate.silent) stopSpeaking();
  // The incident presenter in app/_layout shows the countdown or the SOS sheet (once) — no push here.
  trigger(gate.source, { silent: gate.silent, kind: gate.kind, origin: 'user' }).catch(() => {});
  void router;
  return gate;
}

/** Run a confirmed proposal. Every route here is a screen she can see and back out of. */
export async function runAction(a: NonNullable<Reply['action']>, router: Router, r?: Reply) {
  const s = getState();
  const args = a.args as Record<string, unknown>;
  // v6 tool gate: validated args, confirmation (this runs after her tap / spoken yes), network, what an action needs.
  // request_sos is handed to the coordinator gate (requestSos), never run here.
  const granted = new Set<sakhi.ToolNeed>([...(s.contacts.length ? ['contacts' as const] : []), ...(currentSession() ? ['account' as const] : []), 'location']);
  const g = sakhi.gateTool({ tool: a.tool, args }, { confirmedByUser: true, online: envNow(s).network !== 'none', granted, viaCoordinator: a.tool === 'request_sos' });
  log.trace('sakhi', sakhi.toolLogLine(a.tool, g.allow ? 'run' : g.reason));
  if (!g.allow) {
    if (g.reason === 'offline') Alert.alert('Sakhi', 'This needs the internet. Nearest help points and the library still work offline.');
    else if (g.reason === 'missing_permission' && g.detail.includes('contacts')) { Alert.alert('Sakhi', 'No trusted contact saved yet. Add one in Protect → Trusted contacts.'); router.navigate('/(tabs)/protect/contacts', { withAnchor: true }); }
    return;
  }
  switch (a.tool) {
    case 'request_sos': if (r) requestSos(r, router, true); return;
    case 'call_helpline': return dial(String(args.id));
    case 'call_trusted_contact': {
      const c = [...s.contacts].sort((x, y) => x.order - y.order)[Number(args.index) || 0];
      if (!c) { Alert.alert('Sakhi', 'No trusted contact saved yet. Add one in Protect → Trusted contacts.'); router.navigate('/(tabs)/protect/contacts', { withAnchor: true }); return; }
      return dial(c.phone, c.name);
    }
    case 'find_places': return router.push({ pathname: '/(tabs)/map', params: { cat: String(args.category ?? 'cafe') } });
    case 'find_help_point': return router.push({ pathname: '/(tabs)/map', params: { q: String(args.type ?? '') === 'any' ? '' : String(args.type ?? '') } });
    case 'draft_complaint': {
      const kind = ({ dv_pwdva: 'dv', posh: 'posh', cyber: 'cyber', police: 'police', nalsa: 'police' } as Record<string, string>)[String(args.type)] ?? 'police';
      return router.push({ pathname: '/(tabs)/sakhi/complaint', params: { kind, what: lastUserText.slice(0, 600) } });
    }
    case 'build_safety_plan': return router.push({ pathname: '/(tabs)/sakhi/vault', params: { plan: '1', note: String(args.situation ?? '') } });
    case 'save_note_to_vault': return router.push({ pathname: '/(tabs)/sakhi/vault', params: { note: String(args.text ?? '') } });
    case 'start_fake_call': return router.push('/fake-call');
    case 'start_walk_with_me': case 'start_check_in': case 'share_live_location': return router.navigate('/(tabs)/protect/walk', { withAnchor: true });
    case 'check_scam': return router.push({ pathname: '/(tabs)/sakhi/scam', params: { text: String(args.text ?? '') } });
    // Maternal danger signs route to the R2 Maternal & Child Care tracker (deterministic rule engine).
    case 'check_danger_signs': return router.navigate('/(tabs)/sakhi/care', { withAnchor: true });
    case 'check_scheme_eligibility': return router.navigate('/(tabs)/sakhi/rights', { withAnchor: true });
    // a feature id from the app guide, resolved through the menu registry: an unknown id opens nothing
    case 'open_screen': { const route = routeForFeature(String(args.feature ?? '')); if (route) router.navigate(route as never, { withAnchor: true }); return; }
    default: return;
  }
}

/** Dial a helpline or contact. Demo mode never dials a real number (planner.routeNumber). */
export function dial(number: string, name?: string) {
  const s = getState();
  const routed = agent.routeNumber(number, { demo: s.settings.demo, demoPhone: s.settings.demoPhone });
  if (!routed.number) { Alert.alert('Demo mode', `${routed.note}. ${name ? `(${name})` : ''}`.trim()); return; }
  Linking.openURL(`tel:${routed.number}`).catch(() => Alert.alert('Calls', 'Calls are not available on this device (simulator).'));
}

/** Quick exit: stop audio, wipe what is on screen, and show the disguise (or Shield). */
export function quickExit(router: Router) {
  stopSpeaking();
  const s = getState();
  update(() => ({ sakhi: { ...s.sakhi, log: s.sakhi.save ? s.sakhi.log : [] } }));
  router.replace(s.settings.disguise !== 'none' ? '/disguise' : '/(tabs)/home');
}

export function clearConversation() {
  orch = null;
  update((s) => ({ sakhi: { ...s.sakhi, log: [], session: null } }));
}
export const langOf = (): Lang => getState().settings.lang;
