// The app's fixed voice lines: studio recordings (ElevenLabs, made once, bundled in the app — nothing is sent
// anywhere at runtime). Sources, voices and the exact words are in assets/voice/README.md.
// Sakhi's live answers are not here: they are spoken on the device by the best installed iPhone voice.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

const CLIPS = {
  'are-you-ok': { en: require('../../assets/voice/are-you-ok-en.m4a'), te: require('../../assets/voice/are-you-ok-te.m4a'), hi: require('../../assets/voice/are-you-ok-hi.m4a') },
  'help-called': { en: require('../../assets/voice/help-called-en.m4a'), te: require('../../assets/voice/help-called-te.m4a'), hi: require('../../assets/voice/help-called-hi.m4a') },
  'sending-location': { en: require('../../assets/voice/sending-location-en.m4a'), te: require('../../assets/voice/sending-location-te.m4a'), hi: require('../../assets/voice/sending-location-hi.m4a') },
  'fake-caller': { en: require('../../assets/voice/fake-caller-en.m4a'), te: require('../../assets/voice/fake-caller-te.m4a'), hi: require('../../assets/voice/fake-caller-hi.m4a') },
  'lang-hello': { en: require('../../assets/voice/lang-en.m4a'), te: require('../../assets/voice/lang-te.m4a'), hi: require('../../assets/voice/lang-hi.m4a') },
  'intro-travel': { en: require('../../assets/voice/intro-travel-en.m4a'), te: require('../../assets/voice/intro-travel-te.m4a'), hi: require('../../assets/voice/intro-travel-hi.m4a') },
  'intro-empower': { en: require('../../assets/voice/intro-empower-en.m4a'), te: require('../../assets/voice/intro-empower-te.m4a'), hi: require('../../assets/voice/intro-empower-hi.m4a') },
} satisfies Record<string, Record<'en' | 'te' | 'hi', number>>;
export type Prompt = keyof typeof CLIPS;

const micUsers = new Set<() => boolean>();
/** Whatever holds the microphone (evidence recording, Safe Mode) registers here, so that playing a sound never
 *  switches the audio session out from under it (expo-audio stops a running recorder when recording is turned off). */
export function registerMicUser(inUse: () => boolean) { micUsers.add(inUse); }
const micBusy = () => [...micUsers].some((inUse) => inUse());
/** Let sound play with the ring switch on silent. While the mic is in use the session already does, so leave it. */
export async function ensurePlayback() {
  if (!micBusy()) await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
}

let current: AudioPlayer | null = null;
let seq = 0;

/** Stop the line that is playing, if any. */
export function stopPrompt() {
  seq++;
  const p = current;
  current = null;
  try { p?.remove(); } catch { /* already released */ }
}

/** Play one line in the user's language (English if that language has no take). A new line replaces the old one. */
export function playPrompt(prompt: Prompt, lang: string) {
  stopPrompt();
  const id = ++seq;
  void ensurePlayback().then(() => {
    if (id !== seq) return; // stopped or replaced meanwhile
    try {
      const set: Record<string, number> = CLIPS[prompt];
      const p = createAudioPlayer(set[lang] ?? set.en);
      current = p;
      // Release the player when the line ends (lines run up to ~11 s, so no fixed timeout).
      p.addListener('playbackStatusUpdate', (s) => { if (s.didJustFinish && current === p) stopPrompt(); });
      p.play();
    } catch { /* no audio */ }
  });
}
