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
import { send, runAction, requestSos, dial, quickExit, clearConversation, warmSakhi, type LogItem, type Reply } from '../../../src/sakhi/runtime';
import { IOS } from '../../../src/platform/os';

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
  useEffect(() => { warmSakhi(); }, []);

  const submit = (text: string, via: 'voice' | 'text') => {
    const q = text.trim();
    if (!q) return;
    setInput(''); setThinking(true);
    requestAnimationFrame(() => {
      const r = send(q, via, router);
      setThinking(false);
      if (r?.sos) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setTimeout(scrollToLatest, 120);
    });
  };
  // "Ask Sakhi about this screen": only the feature id arrives (no records, contacts or location); she answers how to use it
  const { about } = useLocalSearchParams<{ about?: string }>();
  const askedAbout = useRef('');
  useEffect(() => {
    const f = about ? S.featureById(String(about)) : null;
    if (!f || askedAbout.current === f.id) return;
    askedAbout.current = f.id;
    const name = f.name[lang as Lang] || f.name.en;
    submit(tr(`How do I use ${name}?`, `${name} ఎలా వాడాలి?`, `${name} कैसे इस्तेमाल करें?`), 'text');
  }, [about]);
  const dict = useDictation(lang as Lang, (text) => submit(text, 'voice'));
  const mode: OrbMode = dict.state === 'listening' ? 'listening' : thinking ? 'thinking' : speakingNow ? 'speaking' : 'idle';
  const talk = () => { if (dict.state === 'listening') dict.stop(); else dict.start(); };
  const pickVoice = async () => {
    const vs = await voicesFor(lang as Lang);
    if (!vs.length) { setVoiceName(tr('System voice', 'సిస్టమ్ వాయిస్', 'सिस्टम आवाज़')); return; }
    const cur = prefs.voice[lang as Lang];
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
        <Screen scrollRef={scroll} keyboardShouldPersistTaps="handled">
          {!log.length ? (
            <Atmosphere g="orchid" style={{ borderRadius: 32, paddingVertical: 28, paddingHorizontal: 22 }}>
              <View style={{ alignItems: 'center', gap: 10 }}>
                <SakhiOrb mode={mode} level={dict.level} size={96} onPress={talk} a11y={tr('Talk to Sakhi', 'సఖితో మాట్లాడండి', 'सखी से बात करें')} />
                <Headline center color="#fff" size={30} sans={tr('Hi, I’m', 'నమస్కారం, నేను', 'नमस्ते, मैं')} serif={tr('Sakhi', 'సఖి', 'सखी')} />
                <T color="rgba(255,255,255,0.88)" center>{tr('Tap the orb and talk, or type — Telugu, Hindi or English. I answer from the laws and schemes on this phone, with the section.', 'ఆర్బ్ నొక్కి మాట్లాడండి లేదా టైప్ చేయండి — తెలుగు, హిందీ, ఇంగ్లీష్. ఈ ఫోన్‌లోని చట్టాలు, పథకాల నుండి సెక్షన్‌తో జవాబు ఇస్తాను.', 'ऑर्ब दबाकर बोलें या लिखें — तेलुगु, हिंदी या अंग्रेज़ी। मैं इसी फ़ोन के क़ानूनों और योजनाओं से धारा के साथ जवाब देती हूँ।')}</T>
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
              {m.role === 'user' ? <UserBubble m={m} /> : <SakhiBubble r={m.reply as Reply | undefined} text={m.text} onChip={(q) => submit(q, 'text')} />}
            </View>
          ))}

          {/* composer */}
          <View style={{ gap: 10, backgroundColor: c.surface, borderRadius: 30, padding: 10, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 4 }}>
            {dict.state === 'listening' ? <T muted>{dict.partial || tr('Listening…', 'వింటున్నాను…', 'सुन रही हूँ…')}</T> : null}
            {dict.error ? <Banner tone="warn" text={dict.error} /> : null}
            <Row>
              <SakhiOrb mode={mode} level={dict.level} size={44} onPress={talk} a11y={dict.state === 'listening' ? tr('Stop listening', 'వినడం ఆపు', 'सुनना बंद करें') : tr('Talk to Sakhi', 'సఖితో మాట్లాడండి', 'सखी से बात करें')} />
              <TextInput value={input} onChangeText={setInput} placeholder={tr('Type to Sakhi…', 'సఖికి టైప్ చేయండి…', 'सखी को लिखें…')} placeholderTextColor={c.muted} multiline
                style={{ flex: 1, minHeight: 44, maxHeight: 120, fontSize: 16, color: c.ink, backgroundColor: c.surface2, borderRadius: 22, paddingHorizontal: 16, paddingTop: 12 }} onSubmitEditing={() => submit(input, 'text')} returnKeyType="send" blurOnSubmit accessibilityLabel={tr('Message to Sakhi', 'సఖికి సందేశం', 'सखी को संदेश')} />
              <Pressable onPress={() => submit(input, 'text')} disabled={!input.trim()} accessibilityLabel={tr('Send', 'పంపు', 'भेजें')} hitSlop={8}
                style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: input.trim() ? c.ink : c.surface3 }}>
                <Icon name="arrow.up" color={input.trim() ? c.bg : c.muted} />
              </Pressable>
            </Row>
            {dict.onDevice === false ? <T v="caption" muted>{tr('This language’s speech model is not downloaded on this iPhone, so iOS may use Apple’s server for dictation. Typing always stays on the phone.', 'ఈ భాష స్పీచ్ మోడల్ ఈ ఐఫోన్‌లో లేదు; డిక్టేషన్‌కు iOS Apple సర్వర్‌ను వాడవచ్చు. టైపింగ్ ఎప్పుడూ ఫోన్‌లోనే.', 'इस भाषा का स्पीच मॉडल इस iPhone पर नहीं है, तो iOS डिक्टेशन के लिए Apple सर्वर इस्तेमाल कर सकता है। टाइप करना हमेशा फ़ोन पर ही रहता है।')}</T> : null}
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
              <Button small kind="ghost" icon="trash" title={tr('Clear conversation', 'సంభాషణ తుడిచేయి', 'बातचीत मिटाएँ')} onPress={() => { stopSpeaking(); clearConversation(); }} />
            </Row>
            <T v="caption" muted>{tr(IOS ? 'Sakhi is our own AI and runs fully on this iPhone — no cloud AI, no account. It can be wrong: laws and health lines need professional review, so check important steps with 181, 15100 or a doctor.' : 'Sakhi is our own AI and runs fully on this phone — no cloud AI, no account. It can be wrong: laws and health lines need professional review, so check important steps with 181, 15100 or a doctor.', 'సఖి మా సొంత AI, పూర్తిగా ఈ ఐఫోన్‌లోనే పనిచేస్తుంది — క్లౌడ్ AI లేదు, అకౌంట్ అక్కర్లేదు. తప్పులు ఉండవచ్చు: ముఖ్యమైన విషయాలు 181, 15100 లేదా డాక్టర్‌తో నిర్ధారించుకోండి.', 'सखी हमारी अपनी AI है और पूरी तरह इसी iPhone पर चलती है — कोई क्लाउड AI नहीं, कोई अकाउंट नहीं। ग़लती हो सकती है: ज़रूरी बातें 181, 15100 या डॉक्टर से पक्की करें।')}</T>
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
      <T color={c.bg}>{m.text}</T>
    </View>
  );
}

function SakhiBubble({ r, text, onChip }: { r?: Reply; text: string; onChip: (q: string) => void }) {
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
          {!sosSent ? <Button title={tr('Send SOS now', 'ఇప్పుడే SOS పంపండి', 'अभी SOS भेजें')} icon="sos" onPress={() => { const g = requestSos(r, router, true); if (g.allow) setSosSent(true); }} /> : null}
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
          <Pressable key={ct.id} onPress={() => (ct.link ? Linking.openURL(ct.link) : router.navigate('/(tabs)/sakhi/legal', { withAnchor: true }))} accessibilityRole="link" accessibilityLabel={`${ct.cite}: ${ct.title}`}>
            <Tag text={ct.cite} tone={ct.verified === true ? 'ok' : 'info'} icon="book.closed.fill" />
          </Pressable>
        ))}</Row> : null}
        {r.review ? <T v="caption" color={c.warning}>{r.review}</T> : null}
        {act ? (
          <Button small kind={done ? 'soft' : 'primary'} icon={done ? 'checkmark' : 'arrow.right.circle.fill'} title={done ? tr('Done', 'అయింది', 'हो गया') : act.label}
            onPress={() => { leaveSearch(); runAction(act, router, r); setDone(true); }} />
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
