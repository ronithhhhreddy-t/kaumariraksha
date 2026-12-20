// Sakhi — our own on-device AI helper (packages/core/src/sakhi). Talk (on-device speech) or type in Telugu,
// Hindi or English (also Tenglish / Hinglish). Every reply is grounded in the library on this phone with the
// law and section, offers at most one action that runs only after her tap or spoken "yes", and is read aloud
// in her language. Danger words show the SOS card at once; the SOS coordinator still decides. Quick exit
// clears the screen to the disguise and stops audio. Nothing she says leaves the phone.
import { createRef, useEffect, useRef, useState } from 'react';
import type { SearchBarCommands } from 'react-native-screens';
import { View, TextInput, ScrollView, Pressable, Linking, Switch, KeyboardAvoidingView, Platform, Keyboard } from 'react-native';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { sakhi as S } from '@mother/core';
import * as Haptics from 'expo-haptics';
import { Screen, T, Card, Row, Tag, Button, Icon, ListRow, Banner, Hero } from '../../../src/ui';
import { useStore, update, getState as getSnapshot } from '../../../src/state/store';
import { useT, useTheme } from '../../../src/theme';
import { SakhiOrb, type OrbMode } from '../../../src/sakhi/orb';
import { Atmosphere, Headline, DashedChip, Group, GroupRow, Eyebrow } from '../../../src/ui/premium';
import { useDictation, useSpeaking, speak, stopSpeaking, voicesFor } from '../../../src/sakhi/voice';
import { send, cabPhoto, runAction, runProposal, pickAttachment, requestSos, dial, quickExit, clearConversation, warmSakhi, type LogItem, type Reply, type Extra, type Picked } from '../../../src/sakhi/runtime';
import { IOS } from '../../../src/platform/os';
import { deviceTools } from '../../../modules/mother-native';

type Lang = 'en' | 'te' | 'hi';
const L3 = (en: string, te: string, hi: string) => ({ en, te, hi });
const TOPICS: { key: string; icon: string; label: ReturnType<typeof L3>; say?: ReturnType<typeof L3>; route?: string; danger?: boolean }[] = [
  { key: 'danger', icon: 'exclamationmark.triangle.fill', danger: true, label: L3("I'm in danger now", 'నేను ఇప్పుడు ప్రమాదంలో ఉన్నా', 'मैं अभी ख़तरे में हूँ'), say: L3('Help me now', 'నాకు ఇప్పుడే సహాయం కావాలి', 'मुझे अभी मदद चाहिए') },
  { key: 'dv', icon: 'house.fill', label: L3('Domestic violence', 'గృహహింస', 'घरेलू हिंसा'), say: L3('My husband hurts me. What are my rights?', 'నా భర్త నన్ను బాధపెడుతున్నాడు. నా హక్కులు ఏమిటి?', 'मेरे पति मुझे चोट पहुँचाते हैं। मेरे अधिकार क्या हैं?') },
  { key: 'work', icon: 'briefcase.fill', label: L3('Harassment at work', 'పని చోట వేధింపు', 'काम पर उत्पीड़न'), say: L3('I face sexual harassment at work', 'ఆఫీసులో నన్ను లైంగికంగా వేధిస్తున్నారు', 'दफ़्तर में मेरा यौन उत्पीड़न होता है') },
  { key: 'cyber', icon: 'iphone.gen3', label: L3('Online abuse / scam', 'ఆన్‌లైన్ వేధింపు / మోసం', 'ऑनलाइन उत्पीड़न / धोखा'), say: L3('Someone threatens to post my photos online', 'నా ఫోటోలు ఆన్‌లైన్‌లో పెడతానని బెదిరిస్తున్నాడు', 'कोई मेरी तस्वीरें ऑनलाइन डालने की धमकी दे रहा है') },
  { key: 'legal', icon: 'building.columns.fill', label: L3('Legal rights', 'చట్టపరమైన హక్కులు', 'क़ानूनी अधिकार'), say: L3('How do I file an FIR?', 'FIR ఎలా ఇవ్వాలి?', 'FIR कैसे दर्ज कराऊँ?') },
  { key: 'mental', icon: 'brain.head.profile', label: L3('Mental health', 'మానసిక ఆరోగ్యం', 'मानसिक स्वास्थ्य'), say: L3('I feel low and want to talk', 'నాకు దిగులుగా ఉంది, మాట్లాడాలి', 'मैं उदास हूँ, बात करनी है') },
];


// iOS keeps the header search field (and its results layer) in front of the next screen, so an Open action
// first closes it; the conversation itself stays.
const searchBar = createRef<SearchBarCommands>();
const leaveSearch = () => { searchBar.current?.cancelSearch(); Keyboard.dismiss(); };
export default function Sakhi() {
  const router = useRouter();
  const { t, tr, lang } = useT();
  const { c } = useTheme();
  const log = useStore((s) => s.sakhi.log) as LogItem[];
  const prefs = useStore((s) => s.sakhi);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [stage, setStage] = useState<S.Stage | null>(null);
  const [attached, setAttached] = useState<Picked | null>(null);
  const [attachMenu, setAttachMenu] = useState(false);
  const [reading, setReading] = useState(false);
  const [voiceName, setVoiceName] = useState<string>('');
  const speakingNow = useSpeaking();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // y of each message inside the scroll content, so a new reply is scrolled into view (not the page bottom)
  const ys = useRef<Record<string, number>>({});
  const scrollToLatest = () => {
    const lastUser = [...(getSnapshot().sakhi.log as LogItem[])].reverse().find((m) => m.role === 'user');
    const y = lastUser ? ys.current[lastUser.id] : undefined;
    if (y != null) scroll.current?.scrollTo({ y: Math.max(0, y - 120), animated: true });
  };
  // The keyboard covered the text box after a long answer: keep the box just above it while she types
  const composer = useRef<React.ComponentRef<typeof View>>(null);
  const offset = useRef(0);
  const keyTop = useRef(0); // top edge of the keyboard on the screen; 0 = closed
  const revealComposer = () => {
    if (!keyTop.current) return;
    composer.current?.measureInWindow((_x, y, _w, h) => { const under = y + h + 12 - keyTop.current; if (under > 0) scroll.current?.scrollTo({ y: offset.current + under, animated: true }); });
  };
  useEffect(() => {
    if (IOS) return; // KeyboardAvoidingView does this on iPhone
    const a = Keyboard.addListener('keyboardDidShow', (e) => { keyTop.current = e.endCoordinates.screenY; revealComposer(); });
    const b = Keyboard.addListener('keyboardDidHide', () => { keyTop.current = 0; });
    return () => { a.remove(); b.remove(); };
  }, []);
  useEffect(() => { warmSakhi(); }, []);

  const lastSent = useRef({ q: '', at: 0 });
  const submit = (text: string, via: 'voice' | 'text', trusted?: boolean) => {
    const q = text.trim();
    // the microphone follows the language she last wrote or spoke in (she can still change it with the chips)
    if (q && via === 'text') { const d = S.detectLang(q, micLang).lang; if (d !== micLang) setMicLang(d); }
    const att = attached && !attached.problem ? attached : null;
    if (!q && !att) return;
    // Android's search field reports one Enter twice (key down and key up)
    if (q === lastSent.current.q && Date.now() - lastSent.current.at < 1_000) return;
    lastSent.current = { q, at: Date.now() };
    setInput(''); setAttached(null); setAttachMenu(false);
    if (cabPhoto(q, att, via, router)) { setTimeout(scrollToLatest, 120); return; }
    setThinking(true);
    requestAnimationFrame(() => {
      const r = send(q, via, router, { attachments: att ? [att] : undefined, trusted, onStage: (e) => setStage(e.stage) });
      setThinking(false); setStage(null);
      if (r?.reply.sos) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setTimeout(scrollToLatest, 120);
    });
  };
  // "Ask Sakhi about this screen": only the feature id arrives (no records, contacts or location); she answers how to use it
  const { about, listen } = useLocalSearchParams<{ about?: string; listen?: string }>();
  const askedAbout = useRef('');
  const autoListened = useRef(false);
  useEffect(() => {
    const f = about ? S.featureById(String(about)) : null;
    if (!f || askedAbout.current === f.id) return;
    askedAbout.current = f.id;
    const name = f.name[lang as Lang] || f.name.en;
    submit(tr(`How do I use ${name}?`, `${name} ఎలా వాడాలి?`, `${name} कैसे इस्तेमाल करें?`), 'text');
  }, [about]);
  // which language the microphone listens in: Android's recogniser hears one language at a time
  const [micLang, setMicLang] = useState<Lang>(() => getSnapshot().settings.sakhiMicLang ?? (lang as Lang));
  const pickMic = (l: Lang) => { setMicLang(l); update((s) => ({ settings: { ...s.settings, sakhiMicLang: l } })); };
  const dict = useDictation(micLang, (text) => submit(text, 'voice'));
  // Triggered when launched via Android Default Digital Assistant (mother001://sakhi?listen=1)
  useEffect(() => {
    if (listen === '1' && !autoListened.current && dict.available) {
      autoListened.current = true;
      const timer = setTimeout(() => { dict.start(); }, 250);
      return () => clearTimeout(timer);
    }
  }, [listen, dict.available]);
  const attach = async (from: 'camera' | 'photos' | 'file') => {
    setAttachMenu(false); setReading(true);
    try { setAttached(await pickAttachment(from)); } finally { setReading(false); }
  };
  const mode: OrbMode = dict.state === 'listening' ? 'listening' : thinking ? 'thinking' : speakingNow ? 'speaking' : 'idle';
  const talk = () => { if (dict.state === 'listening') dict.stop(); else dict.start(); };
  const pickVoice = async () => {
    const vs = await voicesFor(lang as Lang);
    if (!vs.length) { setVoiceName(tr('System voice', 'సిస్టమ్ వాయిస్', 'सिस्टम आवाज़')); return; }
    const cur = prefs.voice[lang as Lang] || vs[0].identifier; // nothing picked yet = the best voice, already in use
    const next = vs[(vs.findIndex((v) => v.identifier === cur) + 1) % vs.length];
    update((s) => ({ sakhi: { ...s.sakhi, voice: { ...s.sakhi.voice, [lang]: next.identifier } } }));
    setVoiceName(next.name);
    speak(tr('Hello, I am Sakhi.', 'నమస్కారం, నేను సఖి.', 'नमस्ते, मैं सखी हूँ।'), lang as Lang, { voice: next.identifier, rate: prefs.rate });
  };
  const setPref = (k: 'speak' | 'save' | 'remember', v: boolean) => { if (k === 'speak' && !v) stopSpeaking(); update((s) => ({ sakhi: { ...s.sakhi, [k]: v } })); };

  return (
    <>
      <Stack.Screen options={{
        title: 'Sakhi',
        headerSearchBarOptions: { ref: searchBar, placeholder: t('askSakhi'), onChangeText: (e) => setInput(e.nativeEvent.text), onSearchButtonPress: (e) => submit(e.nativeEvent.text, 'text'), hideWhenScrolling: false },
        headerRight: () => (
          <Row gap={14}>
            <Pressable onPress={() => setPref('speak', !prefs.speak)} accessibilityLabel={prefs.speak ? tr('Stop reading replies aloud', 'చదవడం ఆపు', 'पढ़ना बंद करें') : tr('Read replies aloud', 'జవాబులు చదివి వినిపించు', 'जवाब पढ़कर सुनाएँ')} hitSlop={10}>
              <Icon name={prefs.speak ? 'speaker.wave.2.fill' : 'speaker.slash.fill'} color={c.ink} />
            </Pressable>
            <Pressable onPress={() => quickExit(router)} accessibilityLabel={tr('Quick exit', 'వెంటనే మూసివేయి', 'तुरंत बाहर')} hitSlop={10}>
              <Icon name="eye.slash.fill" color={c.accent} />
            </Pressable>
          </Row>
        ),
      }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Screen scrollRef={scroll} keyboardShouldPersistTaps="handled" onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32}>
          {!log.length ? (
            <Atmosphere g="orchid" style={{ borderRadius: 32, paddingVertical: 28, paddingHorizontal: 22 }}>
              <View style={{ alignItems: 'center', gap: 10 }}>
                <SakhiOrb mode={mode} level={dict.level} size={96} onPress={talk} a11y={tr('Talk to Sakhi', 'సఖితో మాట్లాడండి', 'सखी से बात करें')} />
                <Headline center color="#fff" size={30} sans={tr('Hi, I’m', 'నమస్కారం, నేను', 'नमस्ते, मैं')} serif={tr('Sakhi', 'సఖి', 'सखी')} />
                <T color="rgba(255,255,255,0.88)" center>{tr('Tap the orb and talk, or type — Telugu, Hindi or English. I answer from the laws on this phone, with the section.', 'ఆర్బ్ నొక్కి మాట్లాడండి లేదా టైప్ చేయండి — తెలుగు, హిందీ, ఇంగ్లీష్. ఈ ఫోన్‌లోని చట్టాల నుండి సెక్షన్‌తో జవాబు ఇస్తాను.', 'ऑर्ब दबाकर बोलें या लिखें — तेलुगु, हिंदी या अंग्रेज़ी। मैं इसी फ़ोन के क़ानूनों से धारा के साथ जवाब देती हूँ।')}</T>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 12, height: 30, borderRadius: 15 }}><Icon name="lock.shield.fill" size={13} color="#fff" /><T v="caption" w="semi" color="#fff">{tr('Runs on this phone · works offline · nothing leaves it', 'ఈ ఫోన్‌లోనే · ఇంటర్నెట్ అక్కర్లేదు · ఏదీ బయటకు వెళ్ళదు', 'इसी फ़ोन पर · बिना इंटरनेट · कुछ बाहर नहीं जाता')}</T></View>
              </View>
            </Atmosphere>
          ) : null}
          {!log.length ? (
            <View style={{ gap: 10 }}>
              <Eyebrow>{tr('Ask about', 'వీటి గురించి అడగండి', 'इनके बारे में पूछें')}</Eyebrow>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {TOPICS.map((x) => x.danger ? (
                  <Pressable key={x.key} onPress={() => (x.route ? router.navigate(x.route as never, { withAnchor: true }) : submit(x.say![lang as Lang], 'text'))} accessibilityRole="button"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 44, borderRadius: 999, backgroundColor: c.accent }}>
                    <Icon name={x.icon as never} size={15} color="#fff" />
                    <T v="small" w="bold" color="#fff">{x.label[lang as Lang]}</T>
                  </Pressable>
                ) : <DashedChip key={x.key} label={x.label[lang as Lang]} onPress={() => (x.route ? router.navigate(x.route as never, { withAnchor: true }) : submit(x.say![lang as Lang], 'text'))} />)}
              </View>
            </View>
          ) : null}

          {log.map((m) => (
            <View key={m.id} onLayout={(e) => { ys.current[m.id] = e.nativeEvent.layout.y; }}>
              {m.role === 'user' ? <UserBubble m={m} /> : <SakhiBubble m={m} r={m.reply as Reply | undefined} text={m.text} onChip={(q) => submit(q, 'text')} />}
            </View>
          ))}

          {/* composer */}
          <View ref={composer} collapsable={false} style={{ gap: 10, backgroundColor: c.surface, borderRadius: 30, padding: 10, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 4 }}>
            {dict.state === 'listening' ? <T muted accessibilityLiveRegion="polite">{dict.partial || (dict.phase === 'SPEECH_DETECTED' ? tr('Hearing you…', 'వింటున్నాను, చెప్పండి…', 'सुन रही हूँ, बोलिए…') : tr('Listening…', 'వింటున్నాను…', 'सुन रही हूँ…'))}</T> : null}
            {dict.phase === 'PROCESSING' && dict.state !== 'listening' ? <T v="caption" muted>{tr('Got it, thinking…', 'అర్థమైంది, ఆలోచిస్తున్నాను…', 'समझ गई, सोच रही हूँ…')}</T> : null}
            {dict.phase === 'INTERRUPTED' ? <T v="caption" muted>{tr('Stopped. Go ahead.', 'ఆపాను. చెప్పండి.', 'रुक गई। बोलिए।')}</T> : null}
            {dict.error ? <Banner tone="warn" text={dict.error} /> : null}
            {thinking && stage ? <Row gap={6}><Icon name="ellipsis" size={13} color={c.muted} /><T v="caption" muted accessibilityLiveRegion="polite">{STAGE[stage][lang as Lang]}</T></Row> : null}
            {reading ? <T v="caption" muted>{tr('Reading the text on this phone…', 'ఈ ఫోన్‌లోనే అక్షరాలు చదువుతున్నాను…', 'इसी फ़ोन पर पढ़ रही हूँ…')}</T> : null}
            {attached ? (
              <Row gap={8} style={{ backgroundColor: attached.problem ? c.warningSoft : c.surface2, borderRadius: 16, padding: 10 }}>
                <Icon name={attached.kind === 'pdf' ? 'doc.fill' : 'photo.fill'} size={16} color={attached.problem ? c.warning : c.ink2} />
                <T v="small" style={{ flex: 1 }} numberOfLines={2}>{attached.problem ?? `${attached.name ?? tr('Photo', 'ఫోటో', 'फ़ोटो')} · ${tr(`${attached.ocr?.text.length ?? 0} characters read`, `${attached.ocr?.text.length ?? 0} అక్షరాలు చదివాను`, `${attached.ocr?.text.length ?? 0} अक्षर पढ़े`)}`}</T>
                <Pressable onPress={() => setAttached(null)} accessibilityLabel={tr('Remove attachment', 'అటాచ్‌మెంట్ తీసేయి', 'अटैचमेंट हटाएँ')} hitSlop={12} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="xmark.circle.fill" size={18} color={c.muted} /></Pressable>
              </Row>
            ) : null}
            {attachMenu ? (
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                <Button small kind="soft" icon="camera.fill" title={tr('Camera', 'కెమెరా', 'कैमरा')} onPress={() => attach('camera')} />
                <Button small kind="soft" icon="photo.on.rectangle" title={tr('Photos', 'ఫోటోలు', 'फ़ोटो')} onPress={() => attach('photos')} />
                <Button small kind="soft" icon="doc.fill" title={tr('File', 'ఫైల్', 'फ़ाइल')} onPress={() => attach('file')} />
              </Row>
            ) : null}
            <View accessibilityRole="radiogroup" accessibilityLabel={tr('Language I listen in', 'నేను వినే భాష', 'मैं किस भाषा में सुनूँ')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <T v="caption" muted>{tr('Mic:', 'మైక్:', 'माइक:')}</T>
              {(['en', 'hi', 'te'] as Lang[]).map((l) => (
                <Pressable key={l} onPress={() => pickMic(l)} accessibilityRole="radio" accessibilityState={{ selected: micLang === l }} hitSlop={6}
                  style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: micLang === l ? c.ink : c.surface2 }}>
                  <T v="caption" color={micLang === l ? c.bg : c.ink2}>{l === 'en' ? 'English' : l === 'hi' ? 'हिंदी' : 'తెలుగు'}</T>
                </Pressable>
              ))}
            </View>
            <Row>
              <SakhiOrb mode={mode} level={dict.level} size={44} onPress={talk} a11y={dict.state === 'listening' ? tr('Stop listening', 'వినడం ఆపు', 'सुनना बंद करें') : tr('Talk to Sakhi', 'సఖితో మాట్లాడండి', 'सखी से बात करें')} />
              <TextInput value={input} onChangeText={(v) => { if (!input) revealComposer(); setInput(v); }} placeholder={tr('Type to Sakhi…', 'సఖికి టైప్ చేయండి…', 'सखी को लिखें…')} placeholderTextColor={c.muted} multiline
                style={{ flex: 1, minHeight: 44, maxHeight: 120, fontSize: 16, color: c.ink, backgroundColor: c.surface2, borderRadius: 22, paddingHorizontal: 16, paddingTop: 12 }} onSubmitEditing={() => submit(input, 'text')} returnKeyType="send" blurOnSubmit accessibilityLabel={tr('Message to Sakhi', 'సఖికి సందేశం', 'सखी को संदेश')} />
              <Pressable onPress={() => setAttachMenu((v) => !v)} accessibilityLabel={tr('Attach a photo or document', 'ఫోటో లేదా పత్రం జతచేయండి', 'फ़ोटो या दस्तावेज़ जोड़ें')} accessibilityState={{ expanded: attachMenu }} hitSlop={8}
                style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 }}>
                <Icon name={attachMenu ? 'xmark' : 'paperclip'} color={c.ink2} />
              </Pressable>
              <Pressable onPress={() => submit(input, 'text')} disabled={!input.trim() && !(attached && !attached.problem)} accessibilityLabel={tr('Send', 'పంపు', 'भेजें')} hitSlop={8}
                style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: input.trim() || (attached && !attached.problem) ? c.ink : c.surface3 }}>
                <Icon name="arrow.up" color={input.trim() || (attached && !attached.problem) ? c.bg : c.muted} />
              </Pressable>
            </Row>
            {dict.onDevice === false ? <T v="caption" muted>{tr(IOS ? 'This language’s speech model is not downloaded on this iPhone, so iOS may use Apple’s server for dictation. Typing always stays on the phone.' : 'On-device speech pack for this language may not be downloaded in Android Settings, so Android may use Google speech service. Typing always stays on this phone.', 'ఈ భాష స్పీచ్ మోడల్ ఈ ఫోన్‌లో డౌన్‌లోడ్ కాకపోవచ్చు; టైపింగ్ ఎప్పుడూ ఫోన్‌లోనే ఉంటుంది.', 'इस भाषा का स्पीच मॉडल इस फ़ोन पर डाउनलोड नहीं हो सकता; टाइप करना हमेशा फ़ोन पर ही रहता है।')}</T> : null}
          </View>

          <Group title={tr('Tools', 'సాధనాలు', 'टूल')} style={{ marginTop: 8 }}>
            <GroupRow icon="exclamationmark.shield.fill" title={tr('Scam checker', 'మోసం తనిఖీ', 'धोखा जाँच')} sub="Digital arrest · KYC · lottery · sextortion → 1930" onPress={() => router.navigate('/(tabs)/sakhi/scam', { withAnchor: true })} />
            <GroupRow icon="lock.fill" title={tr('Vault & safety plan', 'వాల్ట్ & భద్రతా ప్రణాళిక', 'वॉल्ट और सुरक्षा योजना')} sub={tr('PIN-locked evidence, notes, dossier', 'PIN లాక్ చేసిన సాక్ష్యం', 'PIN से बंद सबूत')} onPress={() => router.navigate('/(tabs)/sakhi/vault', { withAnchor: true })} />
            <GroupRow icon="doc.text.fill" title={tr('Complaint drafter', 'ఫిర్యాదు డ్రాఫ్ట్', 'शिकायत ड्राफ़्ट')} sub="Police · POSH · DV · Cyber" onPress={() => router.navigate('/(tabs)/sakhi/complaint', { withAnchor: true })} />
            <GroupRow icon="books.vertical.fill" title={tr('Legal library', 'చట్టాల లైబ్రరీ', 'कानून लाइब्रेरी')} sub="BNS · BNSS · PWDVA · POSH · POCSO · IT Act" onPress={() => router.navigate('/(tabs)/sakhi/legal', { withAnchor: true })} />
            <GroupRow icon="phone.circle.fill" title={tr('Helplines', 'హెల్ప్‌లైన్లు', 'हेल्पलाइन')} sub="112 · 181 · 1098 · 1930 · 108 · 14416 · 15100" onPress={() => router.navigate('/(tabs)/sakhi/helplines', { withAnchor: true })} />
          </Group>

          <Card style={{ borderWidth: 0, borderRadius: 24 }}>
            <T w="bold">{tr('Sakhi settings', 'సఖి సెట్టింగ్స్', 'सखी सेटिंग्स')}</T>
            <Pref label={tr('Read replies aloud', 'జవాబులు చదివి వినిపించు', 'जवाब पढ़कर सुनाएँ')} value={prefs.speak} onChange={(v) => setPref('speak', v)} />
            <Pref label={tr('Save conversations on this phone (encrypted)', 'సంభాషణలు ఈ ఫోన్‌లో దాచు (ఎన్‌క్రిప్ట్)', 'बातचीत इस फ़ोन पर सहेजें (एन्क्रिप्टेड)')} value={prefs.save} onChange={(v) => setPref('save', v)} />
            <Pref label={tr('Remember what I tell her (pregnancy, children)', 'నేను చెప్పినవి గుర్తుంచుకో (గర్భం, పిల్లలు)', 'मेरी बताई बातें याद रखें (गर्भ, बच्चे)')} value={prefs.remember} onChange={(v) => setPref('remember', v)} />
            <Row style={{ flexWrap: 'wrap' }}>
              <Button small kind="soft" icon="person.wave.2.fill" title={voiceName ? `${tr('Voice', 'వాయిస్', 'आवाज़')}: ${voiceName}` : tr('Change voice', 'వాయిస్ మార్చు', 'आवाज़ बदलें')} onPress={pickVoice} />
              {!IOS ? (
                <Button small kind="soft" icon="sparkles" title={tr('Set as Default AI Assistant', 'డిఫాల్ట్ AI అసిస్టెంట్‌గా సెట్ చేయండి', 'डिफ़ॉल्ट AI सहायक सेट करें')} onPress={() => deviceTools.openAssistantSettings()} />
              ) : null}
              <Button small kind="ghost" icon="trash" title={tr('Clear conversation', 'సంభాషణ తుడిచేయి', 'बातचीत मिटाएँ')} onPress={() => { stopSpeaking(); clearConversation(); }} />
            </Row>
            <T v="caption" muted>{tr(IOS ? 'Sakhi is our own AI and runs fully on this iPhone — cloud AI is off, no account needed. It can be wrong: laws and health lines need professional review, so check important steps with 181, 15100 or a doctor.' : 'Sakhi is our own AI and runs fully on this phone — cloud AI is off, no account needed. It can be wrong: laws and health lines need professional review, so check important steps with 181, 15100 or a doctor.', 'సఖి మా సొంత AI, పూర్తిగా ఈ ఐఫోన్‌లోనే పనిచేస్తుంది — క్లౌడ్ AI లేదు, అకౌంట్ అక్కర్లేదు. తప్పులు ఉండవచ్చు: ముఖ్యమైన విషయాలు 181, 15100 లేదా డాక్టర్‌తో నిర్ధారించుకోండి.', 'सखी हमारी अपनी AI है और पूरी तरह इसी iPhone पर चलती है — कोई क्लाउड AI नहीं, कोई अकाउंट नहीं। ग़लती हो सकती है: ज़रूरी बातें 181, 15100 या डॉक्टर से पक्की करें।')}</T>
          </Card>
          <Banner tone="info" text={t('notLegalAdvice')} />
        </Screen>
      </KeyboardAvoidingView>
    </>
  );
}

function Pref({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <Row><T style={{ flex: 1 }}>{label}</T><Switch value={value} onValueChange={onChange} accessibilityLabel={label} /></Row>;
}

function UserBubble({ m }: { m: LogItem }) {
  const { c } = useTheme();
  return (
    <View style={{ alignSelf: 'flex-end', backgroundColor: c.ink, borderRadius: 26, borderBottomRightRadius: 8, paddingHorizontal: 18, paddingVertical: 12, maxWidth: '86%', flexDirection: 'row', gap: 6, alignItems: 'center' }}>
      {m.via === 'voice' ? <Icon name="mic.fill" size={12} color={c.bg} /> : null}
      {m.attachments?.length ? <Icon name="paperclip" size={12} color={c.bg} /> : null}
      <T color={c.bg}>{m.text}</T>
    </View>
  );
}

function SakhiBubble({ m, r, text, onChip }: { m: LogItem; r?: Reply; text: string; onChip: (q: string) => void }) {
  const router = useRouter();
  const { c } = useTheme();
  const { tr } = useT();
  const [done, setDone] = useState(false);
  const [sosSent, setSosSent] = useState(Boolean(r?.sos?.auto));
  if (!r) return <Card><T>{text}</T></Card>;
  const act = r.action && r.action.tool !== 'request_sos' ? r.action : null;
  return (
    <View style={{ gap: 8, maxWidth: '96%' }}>
      {r.sos ? (
        <Card style={{ borderColor: c.accent, borderWidth: 2, backgroundColor: c.accentSoft }}>
          <Row><Icon name="sos.circle.fill" color={c.accent} size={26} /><T w="bold" style={{ flex: 1 }}>{sosSent ? (r.sos.silent ? tr('Silent SOS started', 'నిశ్శబ్ద SOS మొదలైంది', 'साइलेंट SOS शुरू') : tr('SOS started — cancel with your PIN if you are safe', 'SOS మొదలైంది — సురక్షితమైతే PINతో రద్దు చేయండి', 'SOS शुरू — सुरक्षित हैं तो PIN से रद्द करें')) : tr('Help is one tap away', 'సహాయం ఒక్క నొక్కులో', 'मदद बस एक टैप दूर')}</T></Row>
          {!sosSent ? <Button title={tr('Send SOS now', 'ఇప్పుడే SOS పంపండి', 'अभी SOS भेजें')} icon="sos" touchOnly onPress={() => { const g = requestSos(r, router, true); if (g.allow) setSosSent(true); }} /> : null}
          <Row style={{ flexWrap: 'wrap' }}>{['112'].map((h) => <Button key={h} small kind="soft" icon="phone.fill" title={h} onPress={() => dial(h)} />)}</Row>
        </Card>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.sky, alignItems: 'center', justifyContent: 'center' }}><Icon name="sparkle" size={11} color="#fff" /></View>
        <T v="caption" w="bold" muted>Sakhi</T>
      </View>
      <Card style={{ borderWidth: 0, borderRadius: 26, borderTopLeftRadius: 8, padding: 18 }}>
        <T style={{ lineHeight: 24 }}>{r.text}</T>
        {r.citations.length ? <Row style={{ flexWrap: 'wrap' }}>{r.citations.map((ct) => (
          <Pressable key={ct.id} onPress={() => (ct.link ? Linking.openURL(ct.link) : router.navigate('/(tabs)/sakhi/legal', { withAnchor: true }))} accessibilityRole="link" accessibilityLabel={`${ct.cite}: ${ct.title}${ct.verifiedOn ? `, checked ${ct.verifiedOn}` : ', not checked against an official page'}`}>
            {/* the date a person last checked this source; older than 180 days says so instead of looking current */}
            <Tag text={ct.verifiedOn ? `${ct.cite} · ${S.freshness(ct.verifiedOn, Date.now()) === 'review_due' ? 'review due' : `checked ${ct.verifiedOn}`}` : ct.cite} tone={ct.verified === true && S.freshness(ct.verifiedOn, Date.now()) === 'checked' ? 'ok' : 'info'} icon="book.closed.fill" />
          </Pressable>
        ))}</Row> : null}
        {r.review ? <T v="caption" color={c.warning}>{r.review}</T> : null}
        {m.extra ? <ExtraCards m={m} x={m.extra} /> : null}
        {act ? (
          <Button small kind={done ? 'soft' : 'primary'} icon={done ? 'checkmark' : 'arrow.right.circle.fill'} title={done ? tr('Done', 'అయింది', 'हो गया') : act.label}
            touchOnly={act.tool === 'request_sos'} onPress={() => { leaveSearch(); runAction(act, router, r); setDone(true); }} />
        ) : null}
        {r.helplines.length ? <Row style={{ flexWrap: 'wrap' }}>{r.helplines.map((h) => <Button key={h} small kind="soft" icon="phone.fill" title={h} onPress={() => dial(h)} />)}</Row> : null}
        <Row>
          <T v="caption" muted style={{ flex: 1 }}>{tr('On this phone', 'ఈ ఫోన్‌లో', 'इसी फ़ोन पर')} · {r.ms} ms</T>
          <Pressable onPress={() => speak(r.speech, r.lang)} accessibilityLabel={tr('Read aloud', 'చదివి వినిపించు', 'पढ़कर सुनाएँ')} hitSlop={10}><Icon name="speaker.wave.2" size={16} color={c.muted} /></Pressable>
        </Row>
      </Card>
      {r.chips.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {r.chips.map((q) => <DashedChip key={q} label={q} onPress={() => onChip(q)} />)}
        </ScrollView>
      ) : null}
    </View>
  );
}

const STAGE: Record<S.Stage, ReturnType<typeof L3>> = {
  understanding: L3('Understanding…', 'అర్థం చేసుకుంటున్నాను…', 'समझ रही हूँ…'),
  searching: L3('Checking verified sources…', 'నిర్ధారించిన మూలాలు చూస్తున్నాను…', 'पुष्ट स्रोत देख रही हूँ…'),
  reading_document: L3('Reading the document…', 'పత్రం చదువుతున్నాను…', 'दस्तावेज़ पढ़ रही हूँ…'),
  analysing_image: L3('Looking at the image…', 'చిత్రం చూస్తున్నాను…', 'तस्वीर देख रही हूँ…'),
  analysing_video: L3('Looking at the video…', 'వీడియో చూస్తున్నాను…', 'वीडियो देख रही हूँ…'),
  preparing_document: L3('Preparing the draft…', 'ముసాయిదా తయారు చేస్తున్నాను…', 'मसौदा बना रही हूँ…'),
  executing: L3('Doing it…', 'చేస్తున్నాను…', 'कर रही हूँ…'),
  awaiting_confirmation: L3('Waiting for your OK', 'మీ అనుమతి కోసం', 'आपकी हाँ का इंतज़ार'),
  completed: L3('Done', 'అయింది', 'हो गया'),
  unable: L3('Could not answer from verified sources', 'నిర్ధారించిన మూలాల నుండి జవాబు దొరకలేదు', 'पुष्ट स्रोतों से जवाब नहीं मिला'),
};

/** v7 extras under a reply: scheme source card, document findings, complaint draft, and the one action she can tap. */
function ExtraCards({ m, x }: { m: LogItem; x: Extra }) {
  const { c } = useTheme();
  const { tr, lang } = useT();
  const [busy, setBusy] = useState(false);
  const sc = x.scheme?.card;
  const doc = x.documents?.[0]?.analysis;
  const draft = x.complaint?.draft;
  return (
    <View style={{ gap: 10 }}>
      {sc ? (
        <View style={{ gap: 4, borderRadius: 16, padding: 12, backgroundColor: c.surface2 }} accessible accessibilityLabel={`${sc.name}. ${sc.verification === 'verified' ? tr('Verified', 'నిర్ధారించబడింది', 'पुष्ट') : tr('Not verified', 'నిర్ధారించలేదు', 'पुष्ट नहीं')}. ${sc.verifiedOn ?? ''}`}>
          <Row gap={6}><Icon name="checkmark.seal.fill" size={14} color={sc.verification === 'verified' ? c.success : c.warning} /><T v="small" w="bold" style={{ flex: 1 }}>{sc.name}</T></Row>
          <T v="caption" muted>{[sc.sourceOwner ?? sc.sourceUrl.replace(/^https:\/\//, '').split('/')[0], sc.state, sc.verifiedOn ? tr(`checked ${sc.verifiedOn}`, `${sc.verifiedOn}న చూశారు`, `${sc.verifiedOn} को जाँचा`) : tr('not checked', 'తనిఖీ కాలేదు', 'जाँचा नहीं')].filter(Boolean).join(' · ')}</T>
          {sc.freshness !== 'current' ? <T v="caption" color={c.warning}>{tr('This may have changed — please confirm at the office or website.', 'ఇది మారి ఉండవచ్చు — కార్యాలయం లేదా వెబ్‌సైట్‌లో నిర్ధారించుకోండి.', 'यह बदल गया हो सकता है — दफ़्तर या वेबसाइट पर पक्का करें।')}</T> : null}
          <Pressable onPress={() => Linking.openURL(sc.sourceUrl)} accessibilityRole="link" hitSlop={8}><T v="caption" color={c.info}>{tr('Open official page', 'అధికారిక పేజీ తెరవండి', 'आधिकारिक पेज खोलें')}</T></Pressable>
        </View>
      ) : null}
      {doc ? (
        <View style={{ gap: 4, borderRadius: 16, padding: 12, backgroundColor: c.surface2 }}>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            <Tag text={tr('Read on this phone', 'ఈ ఫోన్‌లోనే చదివాను', 'इसी फ़ोन पर पढ़ा')} tone="muted" icon="lock.fill" />
            {doc.scam ? <Tag text={tr('Scam signs', 'మోసం సంకేతాలు', 'धोखे के संकेत')} tone="bad" icon="exclamationmark.triangle.fill" /> : null}
            {doc.fields.links.some((l) => !l.official) ? <Tag text={tr('Unofficial link', 'అనధికారిక లింక్', 'अनाधिकारिक लिंक')} tone="warn" icon="link" /> : null}
            {doc.injectionLinesIgnored ? <Tag text={tr('Hidden instructions ignored', 'దాగిన సూచనలు పట్టించుకోలేదు', 'छिपे निर्देश अनदेखे')} tone="warn" /> : null}
            {/* A demand aimed at HER ("share your OTP") is the scam itself, not an attempt to instruct Sakhi:
                it gets its own tag so the two are never confused on screen. */}
            {doc.scamDemandLines ? <Tag text={tr('Asks you for details', 'మీ వివరాలు అడుగుతోంది', 'आपसे जानकारी माँगता है')} tone="bad" icon="exclamationmark.triangle.fill" /> : null}
          </Row>
          {doc.scamDemandLines ? (
            <T v="caption" color={c.warning}>
              {tr('These instructions are part of the document you uploaded. Sakhi will not follow them.',
                'ఈ సూచనలు మీరు పంపిన పత్రంలోనివి. సఖి వాటిని పాటించదు.',
                'ये निर्देश आपके भेजे दस्तावेज़ के हैं। सखी इन्हें नहीं मानेगी।')}
            </T>
          ) : null}
          {doc.ocrConfidence != null && doc.ocrConfidence < 0.6 ? <T v="caption" color={c.warning}>{tr('The text was hard to read; some words may be wrong.', 'అక్షరాలు స్పష్టంగా లేవు; కొన్ని పదాలు తప్పు కావచ్చు.', 'टेक्स्ट साफ़ नहीं था; कुछ शब्द ग़लत हो सकते हैं।')}</T> : null}
          {doc.chars === 0 ? <T v="caption" color={c.warning}>{tr('No text found. Telugu print is not read well on-device yet — try a clearer photo.', 'అక్షరాలు దొరకలేదు. తెలుగు అక్షరాలను ఫోన్ ఇంకా బాగా చదవదు — స్పష్టమైన ఫోటో తీయండి.', 'कोई टेक्स्ट नहीं मिला। तेलुगु लिखावट फ़ोन पर अभी ठीक से नहीं पढ़ी जाती — साफ़ फ़ोटो लें।')}</T> : null}
        </View>
      ) : null}
      {draft ? (
        <View style={{ gap: 6, borderRadius: 16, padding: 12, backgroundColor: c.surface2 }}>
          <T v="small" w="bold">{draft.subject}</T>
          <T v="caption" muted>{tr('To', 'కు', 'सेवा में')}: {draft.to}</T>
          {draft.sections.slice(0, 3).map((sec) => <T key={sec.heading} v="caption" numberOfLines={3}>{sec.heading}: {sec.lines.join(' ')}</T>)}
          {draft.toFill.length ? <T v="caption" color={c.warning}>{tr('To fill', 'నింపాల్సినవి', 'भरना है')}: {draft.toFill.join(', ')}</T> : null}
          <T v="caption" muted>{draft.disclaimer}</T>
        </View>
      ) : null}
      {x.proposal ? (
        m.result ? <Row gap={6}><Icon name="info.circle" size={14} color={c.muted} /><T v="caption" style={{ flex: 1 }} accessibilityLiveRegion="polite">{m.result}</T></Row>
          : <Button small kind="primary" icon={x.proposal.tool === 'generate_complaint_pdf' ? 'doc.richtext' : 'bell.fill'} title={busy ? tr('Working…', 'చేస్తున్నాను…', 'कर रही हूँ…') : x.proposal.label} disabled={busy}
              onPress={async () => { setBusy(true); try { await runProposal(m, x.proposal!); } finally { setBusy(false); } }} />
      ) : null}
      {x.agent !== 'safety' && x.agent !== 'emergency' ? <T v="caption" muted>{tr(`Sakhi · ${x.agent} helper`, `సఖి · ${x.agent} సహాయకురాలు`, `सखी · ${x.agent} सहायक`)}</T> : null}
      {void lang}
    </View>
  );
}
