// Sakhi on the phone: runs the on-device brain (@mother/core sakhi), keeps the conversation in the
// encrypted app state, speaks replies, and carries out the ONE action a reply proposes — only after her tap
// or spoken "yes". An SOS proposal goes through the coordinator gate (agent.gateAssistantSos), which re-checks
// her own words; the brain itself can never start or cancel an SOS.
import { Linking, Alert } from 'react-native';
import type { useRouter } from 'expo-router';
import { routeForFeature } from '../nav/config';
type Router = ReturnType<typeof useRouter>;
import { agent, sakhi } from '@mother/core';
import { getState, update, uid } from '../state/store';
import { trigger } from '../sos/engine';
import { speak, stopSpeaking } from './voice';

type Lang = 'en' | 'te' | 'hi';
export type Reply = sakhi.SakhiReply;
export type LogItem = { id: string; role: 'user' | 'sakhi'; text: string; at: number; via?: 'voice' | 'text'; reply?: Reply };

let brain: ReturnType<typeof sakhi.createSakhi> | null = null;
let lastUserText = '';

function options(): sakhi.BrainOptions {
  const s = getState();
  return {
    lang: s.settings.lang,
    codeWord: s.settings.codeWord,
    pregnantOrInfant: s.medical.pregnant || s.children.some((c) => Date.now() - new Date(c.dob).getTime() < 365 * 86400_000),
    contacts: s.contacts.map((c) => c.phone),
    remember: s.sakhi.remember,
  };
}
function getBrain() {
  if (!brain) {
    const saved = getState().sakhi.session as sakhi.SakhiSession | null;
    brain = sakhi.createSakhi(options(), saved && Array.isArray(saved.turns) ? saved : sakhi.newSession());
  }
  return brain;
}
/** Warm the library index so her first question is instant. */
export const warmSakhi = () => { sakhi.warmSearch(); getBrain(); };

export function send(text: string, via: 'voice' | 'text', router: Router): Reply | null {
  const q = text.trim();
  if (!q) return null;
  lastUserText = q;
  // options can change between turns (language, contacts): rebuild with the same session
  const b = getBrain();
  const cur = b.session();
  brain = sakhi.createSakhi(options(), cur);
  const r = brain.respond(q);
  const s = getState();
  const log: LogItem[] = [...(s.sakhi.log as LogItem[]), { id: uid('u_'), role: 'user' as const, text: q, at: Date.now(), via }, { id: uid('s_'), role: 'sakhi' as const, text: r.text, at: Date.now(), via, reply: r }].slice(-80);
  update(() => ({ sakhi: { ...getState().sakhi, log: s.sakhi.save ? log : log.slice(-12), session: s.sakhi.save ? brain!.session() : null } }));

  if (r.sos?.auto) requestSos(r, router, r.sos.confirmedByUser);
  else if (r.action?.confirmed) runAction(r.action, router, r);
  if (s.sakhi.speak && r.speech && !(r.sos?.silent)) speak(r.speech, r.lang, { voice: s.sakhi.voice[r.lang], rate: s.sakhi.rate });
  return r;
}

/** SOS card → the coordinator gate. Auto cards come from the urgency rules; a tap is her confirmation. */
export function requestSos(r: Reply, router: Router, confirmedByUser: boolean) {
  const gate = agent.gateAssistantSos({
    origin: 'llm', kind: r.sos?.kind ?? 'safety', silent: Boolean(r.sos?.silent), reason: r.sos?.reason ?? 'Sakhi',
    userText: lastUserText, confirmation: confirmedByUser ? { origin: 'user', at: Date.now() } : null, now: Date.now(), codeWord: getState().settings.codeWord,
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
    // pregnancy danger signs and government schemes are no longer part of this app: point her to the helplines
    case 'check_scheme_eligibility': case 'check_danger_signs': return router.navigate('/(tabs)/sakhi/helplines', { withAnchor: true });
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
  brain = null;
  update((s) => ({ sakhi: { ...s.sakhi, log: [], session: null } }));
}
export const langOf = (): Lang => getState().settings.lang;
