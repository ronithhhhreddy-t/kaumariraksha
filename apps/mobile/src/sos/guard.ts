// Who needs the app to stay awake, and why. Android ends JavaScript timers and silences the microphone once the app
// leaves the screen unless a visible foreground service runs (GuardService.kt). Several parts need it at the same time
// (listening, an SOS, a fake call), so each one holds and releases its own reason; the service stops with the last one.
// This file never starts, changes or ends an SOS.
import { AppRegistry, AppState, Platform } from 'react-native';
import { guardNative, type GuardState } from '../../modules/mother-native';
import { getState } from '../state/store';
import { log } from '../platform/log';

type Reason = 'sos' | 'listen' | 'safe-mode' | 'call' | 'power';
interface Hold { silent?: boolean; countdownUntil?: number | null }
const holds = new Map<Reason, Hold>();
let signature = '';
let alerting = false;

// Kept open for as long as the service runs: this is what keeps setInterval / setTimeout alive with the screen off.
if (Platform.OS === 'android') AppRegistry.registerHeadlessTask('MotherGuard', () => () => new Promise<void>(() => {}));

const TEXT = {
  sos: { en: ['SOS is active', 'Sharing your location with your trusted contacts'], te: ['SOS నడుస్తోంది', 'మీ నమ్మకమైన వారికి లొకేషన్ పంపుతోంది'], hi: ['SOS चालू है', 'आपके भरोसेमंद लोगों को लोकेशन भेजी जा रही है'] },
  listen: { en: ['MOTHER:001 is protecting you', 'Listens for your help words while the screen is off'], te: ['MOTHER:001 మీకు తోడుగా ఉంది', 'స్క్రీన్ ఆఫ్‌లో ఉన్నప్పుడు సహాయ పదాలు వింటుంది'], hi: ['MOTHER:001 आपके साथ है', 'स्क्रीन बंद होने पर मदद के शब्द सुनता है'] },
  call: { en: ['Call in progress', ''], te: ['కాల్ నడుస్తోంది', ''], hi: ['कॉल चल रही है', ''] },
  power: { en: ['MOTHER:001 is protecting you', 'Press the power button 5 times for SOS'], te: ['MOTHER:001 మీకు తోడుగా ఉంది', 'SOS కోసం పవర్ బటన్‌ను 5 సార్లు నొక్కండి'], hi: ['MOTHER:001 आपके साथ है', 'SOS के लिए पावर बटन 5 बार दबाएँ'] },
  quiet: { en: ['MOTHER:001', 'Running'], te: ['MOTHER:001', 'నడుస్తోంది'], hi: ['MOTHER:001', 'चल रहा है'] },
  alert: { en: ['Sending an emergency alert', 'Open and enter your PIN if you are safe'], te: ['అత్యవసర హెచ్చరిక పంపబోతోంది', 'మీరు క్షేమంగా ఉంటే తెరిచి PIN ఇవ్వండి'], hi: ['इमरजेंसी अलर्ट भेजा जा रहा है', 'सुरक्षित हैं तो खोलकर PIN डालिए'] },
} as const;

async function sync() {
  if (!guardNative) return;
  const lang = getState().settings.lang;
  const sos = holds.get('sos');
  const ears = holds.has('listen') || holds.has('safe-mode');
  // a silent SOS must not announce itself in the notification shade
  const kind = sos ? (sos.silent ? (ears ? 'listen' : holds.has('power') ? 'power' : 'quiet') : 'sos') : holds.has('call') ? 'call' : ears ? 'listen' : holds.has('power') ? 'power' : null;
  const sig = `${kind}|${Boolean(sos)}|${holds.has('call')}|${holds.has('safe-mode')}|${lang}`;
  if (sig === signature) return;
  signature = sig;
  try {
    if (!kind) { await guardNative.stop(); return; }
    const [title, text] = TEXT[kind][lang];
    const st = await guardNative.start(title, text, Boolean(sos) || holds.has('call') || holds.has('safe-mode'));
    if (st.error) log.warn('guard', st.error);
  } catch (e) { signature = ''; log.warn('guard', 'could not change the background service', e); }
}

export function guardHold(reason: Reason, hold: Hold = {}) {
  holds.set(reason, hold);
  void sync();
  if (reason !== 'sos' || !guardNative) return;
  // the countdown has to be seen: light the screen and show it above the lock screen
  if (hold.countdownUntil && !hold.silent) {
    if (!alerting && (AppState.currentState !== 'active' || !guardNative.state().screenOn)) {
      alerting = true;
      const [title, text] = TEXT.alert[getState().settings.lang];
      guardNative.alert(title, text).catch((e: unknown) => log.warn('guard', 'countdown alert failed', e));
    }
  } else endAlert();
}
export function guardRelease(reason: Reason) {
  if (!holds.delete(reason)) return;
  if (reason === 'sos') endAlert();
  void sync();
}
function endAlert() { if (!alerting) return; alerting = false; guardNative?.clearAlert().catch(() => {}); }

export const guardState = (): GuardState | null => { try { return guardNative?.state() ?? null; } catch { return null; } };
