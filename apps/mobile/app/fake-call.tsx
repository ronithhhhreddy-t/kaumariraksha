// Fake incoming call: a way to leave. It rings, and when she answers, Amma or Nanna really talks with her: the phone's
// own voice speaks, the microphone listens, and the answer fits what she said (packages/core/src/parent-call.ts), in
// Telugu, Hindi or English, following her language. All on the phone; nothing is recorded.
// Help words start the 5-second SOS countdown, her code word starts a silent SOS and the call simply goes on.
import { useEffect, useRef, useState } from 'react';
import { Vibration, View } from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { parentCall } from '@mother/core';
import { T, Bloom, Icon, PressScale } from '../src/ui';
import { useStore, getState } from '../src/state/store';
import { startTalk, type TalkState } from '../src/voice/conversation';
import { shutUp } from '../src/voice/say';
import { actOnWords } from '../src/sos/listening';
import { guardHold, guardRelease } from '../src/sos/guard';
import { safeModeState, startSafeMode, stopSafeMode } from '../src/sos/safemode';
import { guardNative, ttsNative } from '../modules/mother-native';
import { useT } from '../src/theme';

const RING = [0, 900, 700];

export default function FakeCall() {
  const router = useRouter();
  const navigation = useNavigation();
  const { t, tr, lang } = useT();
  const persona = useStore((s) => s.settings.fakeCaller);
  const caller = persona === 'nanna' ? tr('Nanna', 'నాన్న', 'पापा') : tr('Amma', 'అమ్మ', 'मम्मी');
  const [accepted, setAccepted] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [state, setState] = useState<TalkState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const mutedRef = useRef(false);
  const talk = useRef<ReturnType<typeof startTalk> | null>(null);
  const ended = useRef(false);

  useEffect(() => { // ringing
    if (accepted) return;
    Vibration.vibrate(RING, true);
    guardNative?.ring(true).catch(() => {}); // her own ringtone, at her ring volume
    return () => { Vibration.cancel(); guardNative?.ring(false).catch(() => {}); };
  }, [accepted]);
  useEffect(() => { const iv = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(iv); }, []);

  const cleanUp = () => {
    Vibration.cancel();
    talk.current?.stop();
    talk.current = null;
    shutUp();
    ttsNative?.route('off').catch(() => {});
    guardRelease('call');
  };
  const hangUp = () => {
    if (!ended.current) { ended.current = true; cleanUp(); }
    leave();
  };
  // An SOS opens its own screen on top of the call. Going "back" then would close the SOS screen and leave a dead, silent
  // call behind, so the call leaves only when it is the screen in front, or as soon as it is in front again.
  const leave = () => { if (!navigation.isFocused()) return; if (router.canGoBack()) router.back(); else router.replace('/'); };
  useEffect(() => navigation.addListener('focus', () => { if (ended.current) leave(); }), [navigation]);
  useEffect(() => () => { ended.current = true; cleanUp(); }, []);

  const accept = async () => {
    setAccepted(Date.now());
    Vibration.cancel();
    guardHold('call'); // keeps talking if the screen goes off against her ear
    const resumeSafe = safeModeState().running; // one microphone: the call listens for the same words itself
    if (resumeSafe) await stopSafeMode();
    await ttsNative?.route(speaker ? 'speaker' : 'earpiece').catch(() => {});
    if (ended.current) return;
    const parent = parentCall.createParentCall({ parent: persona, lang });
    const line = (l: parentCall.ParentLine) => ({ text: l.text, lang: l.lang, end: l.end });
    const recording = () => getState().incident?.phase === 'active'; // a silent SOS records evidence: it gets the microphone
    const run = startTalk({
      persona, lang, first: line(parent.open()),
      check: (text) => { const a = actOnWords(text, 'call'); return a === 'emergency' ? 'stop' : a === 'codeword' ? 'go on' : null; },
      answer: (text) => line(parent.reply(text)),
      silence: () => line(parent.silence()),
      muted: () => mutedRef.current || recording(),
      onState: (s, info) => { setState(s); if (s === 'listening') setProblem(info.problem ?? null); },
    });
    talk.current = run;
    await run.done;
    if (resumeSafe) startSafeMode().catch(() => {});
    hangUp(); // the parent said goodbye, or an SOS countdown took over
  };
  const flipSpeaker = () => { const v = !speaker; setSpeaker(v); ttsNative?.route(v ? 'speaker' : 'earpiece').catch(() => {}); };
  const flipMute = () => { mutedRef.current = !mutedRef.current; setMuted(mutedRef.current); };

  const secs = accepted ? Math.max(0, Math.floor((now - accepted) / 1000)) : 0;
  const round = (on: boolean) => ({ width: 64, height: 64, borderRadius: 32, backgroundColor: on ? '#fff' : '#2a2a36', alignItems: 'center' as const, justifyContent: 'center' as const });
  return (
    <View style={{ flex: 1, backgroundColor: '#101017', alignItems: 'center', paddingTop: 110, gap: 14 }}>
      <StatusBar style="light" />
      <Bloom name={caller} size={96} hue="dusk" />
      <T v="title" color="#fff">{caller}</T>
      <T color="#aaa">{accepted ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : t('wIncomingCall')}</T>
      {problem && state === 'listening' ? <T v="caption" color="#8a8a99" center style={{ paddingHorizontal: 40 }}>{tr('The line is weak', 'లైన్ సరిగా లేదు', 'लाइन कमज़ोर है')}</T> : null}

      {accepted ? (
        <View style={{ flexDirection: 'row', gap: 36, marginTop: 48 }}>
          <PressScale onPress={flipMute} accessibilityLabel={tr('Mute', 'మ్యూట్', 'म्यूट')} accessibilityRole="button" accessibilityState={{ selected: muted }}>
            <View style={round(muted)}><Icon name={muted ? 'mic.slash.fill' : 'mic.fill'} size={24} color={muted ? '#111' : '#fff'} /></View>
          </PressScale>
          <PressScale onPress={flipSpeaker} accessibilityLabel={tr('Speaker', 'స్పీకర్', 'स्पीकर')} accessibilityRole="button" accessibilityState={{ selected: speaker }}>
            <View style={round(speaker)}><Icon name="speaker.wave.2.fill" size={24} color={speaker ? '#111' : '#fff'} /></View>
          </PressScale>
        </View>
      ) : null}

      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: 'row', gap: 80, marginBottom: 90 }}>
        <PressScale onPress={hangUp} accessibilityLabel={tr('End call', 'కాల్ ఆపండి', 'कॉल काटें')} accessibilityRole="button">
          <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: '#ff3b30', alignItems: 'center', justifyContent: 'center' }}><Icon name="phone.down.fill" size={30} color="#fff" /></View>
        </PressScale>
        {!accepted ? (
          <PressScale onPress={accept} accessibilityLabel={tr('Accept', 'తీసుకోండి', 'उठाएँ')} accessibilityRole="button">
            <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: '#34c759', alignItems: 'center', justifyContent: 'center' }}><Icon name="phone.fill" size={30} color="#fff" /></View>
          </PressScale>
        ) : null}
      </View>
    </View>
  );
}
