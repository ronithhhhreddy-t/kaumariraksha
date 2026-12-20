// First-run setup (v6). Welcome → language → Quick or Full:
//   Quick (≈ 2 min): 1 trusted contact → normal + SOS PIN → permissions → readiness summary
//   Full: Meet Sakhi (voice, speed) → account (optional: email or phone code) → about you → trusted contacts →
//         emergency setup (PINs, SOS triggers, medical ID, watch, SOS words, disguise, practice drill in demo mode)
//         → permissions one by one → offline safety → safety preferences → readiness summary.
// Every step except PINs can be skipped; back works; each step is saved (encrypted) so killing the app resumes at
// the same step. The summary says what is NOT ready and what that means — never a 100 % it hasn't earned.
import { useEffect, useRef, useState } from 'react';
import { View, TextInput, ScrollView, Pressable, KeyboardAvoidingView, Platform, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Contacts from 'expo-contacts';
import * as Notifications from 'expo-notifications';
import * as SMS from 'expo-sms';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { DeviceMotion } from 'expo-sensors';
import { pinProblems, PIN_PROBLEM_TEXT, DEMO_PINS, crypto as C, i18n, data } from '@mother/core';
import { T, Button, Card, Row, Icon, Hero, Tag, Banner, ListRow, Bloom } from '../src/ui';
import { useStore, update, setSettings, getState, uid, type Contact, type Settings } from '../src/state/store';
import { useT, useTheme } from '../src/theme';
import { trigger } from '../src/sos/engine';
import { playPrompt, stopPrompt } from '../src/audio/prompts';
import { watch, listener, dictation } from '../modules/mother-native';
import { IOS } from '../src/platform/os';
import { sakhi } from '@mother/core';
import { Atmosphere, Headline, PillButton, Eyebrow } from '../src/ui/premium';
import { Rise } from '../src/ui/motion';
import { AccountForm } from '../src/ui/account-form';
import { useSession, accountsAvailable, saveProfile, currentSession } from '../src/platform/auth';
import { speak, stopSpeaking, voicesFor } from '../src/sakhi/voice';
import { SosNameCard } from '../src/ui/sos-name';
import { ListeningCard, EvidenceCard, askSms } from '../src/ui/listening-card';

type Step = 'listening' | 'welcome' | 'language' | 'intro' | 'path' | 'sakhi' | 'account' | 'permissions' | 'about' | 'medical' | 'contacts' | 'wearable' | 'voice' | 'pins' | 'disguise' | 'triggers' | 'drill' | 'offline' | 'prefs' | 'summary';
// Android skips the Apple Watch step and SOS-word training (on-device keyword spotting is iPhone-only so far).
// 'path' sits at index 2 in both lists, so choosing a path always continues at index 3.
const FULL: Step[] = (['welcome', 'language', 'path', 'intro', 'sakhi', 'account', 'about', 'contacts', 'pins', 'triggers', 'medical', 'wearable', 'voice', 'disguise', 'drill', 'permissions', 'listening', 'offline', 'prefs', 'summary'] as Step[]).filter((s) => IOS || (s !== 'wearable' && s !== 'voice'));
// Phase-2 R5.4: first-run setup is at most 5 steps after the welcome page. Safe Mode listening is turned on later from
// Protect (and from the "Finish setting up" card), not in the quick path.
const QUICK: Step[] = ['welcome', 'language', 'contacts', 'pins', 'permissions', 'summary'];
const NO_SKIP: Step[] = ['welcome', 'language', 'summary'];

export default function Onboarding() {
  const router = useRouter();
  const { c } = useTheme();
  const { tr, t } = useT();
  const ob = useStore((s) => s.onboarding);
  const steps = ob.path === 'full' ? FULL : QUICK;
  const i = Math.min(ob.step, steps.length - 1);
  const step = steps[i];
  const go = (d: number) => update((s) => ({ onboarding: { ...s.onboarding, step: Math.max(0, Math.min(steps.length - 1, s.onboarding.step + d)) } }), { now: true });
  const skip = () => { update((s) => ({ onboarding: { ...s.onboarding, skipped: [...new Set([...s.onboarding.skipped, step])] } })); go(1); };
  const finish = () => {
    update((s) => ({ onboarding: { ...s.onboarding, done: true } }), { now: true });
    // signed in: keep the account profile in step with what she typed (fire and forget; the phone stays the source)
    const st = getState();
    if (currentSession()) saveProfile({ name: st.profile.name, lang: st.settings.lang }).catch(() => {});
    router.replace('/(tabs)/home');
  };
  const goTo = (target: Step, path: 'quick' | 'full' = ob.path ?? 'full') => {
    const list = path === 'quick' ? QUICK : FULL;
    update((s) => ({ onboarding: { ...s.onboarding, path, step: Math.max(0, list.indexOf(target)) } }), { now: true });
  };

  if (step === 'welcome') return <WelcomeStep start={() => go(1)} haveAccount={() => goTo('account', 'full')} />;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingTop: 64, paddingHorizontal: 20, gap: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          {i > 0 ? <Pressable onPress={() => go(-1)} hitSlop={14} accessibilityRole="button" accessibilityLabel={t('back')}><Icon name="chevron.left" /></Pressable> : <View style={{ width: 20 }} />}
          <Row gap={5}>{steps.filter((s) => s !== 'welcome').map((s) => { const k = steps.indexOf(s); return <View key={s} style={{ width: k === i ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: k <= i ? c.accent : c.surface3 }} />; })}</Row>
          {!NO_SKIP.includes(step) ? <Pressable onPress={skip} hitSlop={14} accessibilityRole="button"><T v="small" w="semi" color={c.muted}>{t('skip')}</T></Pressable> : <View style={{ width: 30 }} />}
        </Row>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {step === 'language' && <LanguageStep next={() => { update((s) => ({ onboarding: { ...s.onboarding, path: s.onboarding.path ?? 'quick' } }), { now: true }); go(1); }} />}
        {step === 'path' && <PathStep choose={(p) => update((s) => ({ onboarding: { ...s.onboarding, path: p, step: 3 } }), { now: true })} />}
        {step === 'sakhi' && <SakhiStep next={() => go(1)} />}
        {step === 'account' && <AccountStep next={() => go(1)} />}
        {step === 'listening' && <ListeningStep next={() => go(1)} />}
        {step === 'offline' && <OfflineStep next={() => go(1)} />}
        {step === 'prefs' && <PrefsStep next={() => go(1)} />}
        {step === 'intro' && <IntroStep next={() => go(1)} />}
        {step === 'permissions' && <PermissionsStep next={() => go(1)} />}
        {step === 'about' && <AboutStep next={() => go(1)} />}
        {step === 'medical' && <MedicalStep next={() => go(1)} />}
        {step === 'contacts' && <ContactsStep next={() => go(1)} />}
        {step === 'wearable' && <WearableStep next={() => go(1)} />}
        {step === 'voice' && <VoiceStep next={() => go(1)} />}
        {step === 'pins' && <PinsStep next={() => go(1)} />}
        {step === 'disguise' && <DisguiseStep next={() => go(1)} />}
        {step === 'triggers' && <TriggersStep next={() => go(1)} />}
        {step === 'drill' && <DrillStep next={() => go(1)} />}
        {step === 'summary' && <SummaryStep finish={finish} />}
        {ob.path === 'quick' && step === 'summary' ? <T v="small" muted center>{tr('Finish the rest later from the “Finish setting up” card on the dashboard.', 'మిగతావి తర్వాత డాష్‌బోర్డ్‌లోని “సెటప్ పూర్తి చేయండి” కార్డ్ నుండి పూర్తి చేయండి.', 'बाकी बाद में डैशबोर्ड के “सेटअप पूरा करें” कार्ड से पूरा करें।')}</T> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({ label, value, onChange, keyboard, placeholder, secure }: { label: string; value: string; onChange: (v: string) => void; keyboard?: 'default' | 'phone-pad' | 'number-pad'; placeholder?: string; secure?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T v="small" w="semi">{label}</T>
      <TextInput value={value} onChangeText={onChange} keyboardType={keyboard} placeholder={placeholder} placeholderTextColor={c.muted} secureTextEntry={secure} accessibilityLabel={label}
        style={{ backgroundColor: c.surface, borderRadius: 14, padding: 14, fontSize: 17, color: c.ink, borderWidth: 1, borderColor: c.line2 }} />
    </View>
  );
}

function LanguageStep({ next }: { next: () => void }) {
  const lang = useStore((s) => s.settings.lang);
  useEffect(() => stopPrompt, []); // a sample still playing stops when she moves on
  return (
    <>
      <Hero g="rose"><T v="title" color="#fff">MOTHER:001</T><T color="#ffd6e6">Choose your language · భాష ఎంచుకోండి · भाषा चुनें</T></Hero>
      {i18n.LANGS.map((l) => (
        <Card key={l.code} onPress={() => { setSettings({ lang: l.code }); update((s) => ({ profile: { ...s.profile, sosLang: l.code } })); }} a11y={l.name}>
          <Row>
            <T v="h2" style={{ flex: 1 }}>{l.name}</T>
            <Pressable onPress={() => playPrompt('lang-hello', l.code)} hitSlop={12} accessibilityLabel={`Hear ${l.name}`}><Icon name="speaker.wave.2.fill" /></Pressable>
            {lang === l.code ? <Icon name="checkmark.circle.fill" color="#12a06a" /> : null}
          </Row>
        </Card>
      ))}
      {/* the shown choice also becomes the SOS-message language, even if she never tapped a card */}
      <Button title="Next · తర్వాత · आगे" onPress={() => { update((s) => ({ profile: { ...s.profile, sosLang: lang } })); next(); }} />
    </>
  );
}

function PathStep({ choose }: { choose: (p: 'quick' | 'full') => void }) {
  const { tr } = useT();
  return (
    <>
      <T v="title">{tr('How much time do you have?', 'మీకు ఎంత సమయం ఉంది?', 'आपके पास कितना समय है?')}</T>
      <Card onPress={() => choose('quick')}><Tag text="≈ 2 min" tone="bad" /><T v="h2">{tr('Quick setup', 'త్వరిత సెటప్', 'जल्दी सेटअप')}</T><T muted>{tr('One trusted contact, your two PINs, location. Ready for an SOS right away — finish the rest later.', 'ఒక నమ్మకమైన వ్యక్తి, రెండు PINలు, లొకేషన్. వెంటనే SOSకి సిద్ధం — మిగతావి తర్వాత.', 'एक भरोसेमंद व्यक्ति, दो PIN, लोकेशन। तुरंत SOS के लिए तैयार — बाकी बाद में।')}</T></Card>
      <Card onPress={() => choose('full')}><Tag text="≈ 10 min" tone="info" /><T v="h2">{tr('Full setup', 'పూర్తి సెటప్', 'पूरा सेटअप')}</T><T muted>{(IOS ? tr('Medical ID, Apple Watch, voice, disguise, triggers and a practice drill.', 'వైద్య ID, ఆపిల్ వాచ్, వాయిస్, మారువేషం, ట్రిగ్గర్లు, ప్రాక్టీస్.', 'मेडिकल ID, ऐपल वॉच, आवाज़, भेस, ट्रिगर और अभ्यास।') : tr('Medical ID, disguise, triggers and a practice drill.', 'వైద్య ID, మారువేషం, ట్రిగ్గర్లు, ప్రాక్టీస్.', 'मेडिकल ID, भेस, ट्रिगर और अभ्यास।'))}</T></Card>
    </>
  );
}

function IntroStep({ next }: { next: () => void }) {
  const { tr, lang } = useT();
  useEffect(() => () => { stopPrompt(); stopSpeaking(); }, []);
  const cards = [
    { g: 'rose' as const, voice: null, // its studio clip promised "works with no signal" — retired; the phone reads the card instead
      icon: 'shield.lefthalf.filled' as const, t: tr('Protect', 'రక్షణ', 'सुरक्षा'), d: tr('Hold for SOS, silent SOS with a second PIN, SMS works without internet.', 'SOS కోసం నొక్కి ఉంచండి, రెండో PINతో నిశ్శబ్ద SOS, ఇంటర్నెట్ లేకున్నా SMS పనిచేస్తుంది.', 'SOS के लिए दबाएँ, दूसरे PIN से साइलेंट SOS, बिना इंटरनेट भी SMS काम करता है।') },
    { g: 'mint' as const, voice: 'intro-travel' as const, icon: 'figure.walk' as const, t: tr('Travel safe', 'సురక్షిత ప్రయాణం', 'सुरक्षित सफ़र'), d: tr('Walk With Me, safer routes, nearby help and a fake call when you need an exit.', 'నాతో నడువు, సురక్షిత మార్గాలు, దగ్గరి సహాయం, అవసరమైతే నకిలీ కాల్.', 'मेरे साथ चलो, सुरक्षित रास्ते, पास की मदद और ज़रूरत पर नकली कॉल।') },
    { g: 'dusk' as const, voice: 'intro-empower' as const, icon: 'building.columns.fill' as const, t: tr('Empower', 'సాధికారత', 'सशक्तिकरण'), d: tr('Your legal rights, scam checks and tracker scans, with Sakhi on your phone.', 'మీ హక్కులు, మోసాల తనిఖీ, ట్రాకర్ స్కాన్, మీ ఫోన్‌లోనే సఖి.', 'आपके कानूनी अधिकार, धोखे की जाँच, ट्रैकर स्कैन, आपके फ़ोन पर सखी।') },
  ];
  return (
    <>
      {cards.map((c) => (
        <Hero key={c.t} g={c.g}>
          <Row><Icon name={c.icon} color="#fff" size={26} /><T v="h2" color="#fff" style={{ flex: 1 }}>{c.t}</T><Pressable onPress={() => (c.voice ? playPrompt(c.voice, lang) : speak(`${c.t}. ${c.d}`, lang))} accessibilityLabel="Read aloud"><Icon name="speaker.wave.2.fill" color="#fff" /></Pressable></Row>
          <T color="#ffffffcc">{c.d}</T>
        </Hero>
      ))}
      <Button title={useT().t('next')} onPress={next} />
    </>
  );
}

function PermissionsStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const [k, setK] = useState(0);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const asking = useRef(false);
  const items = [
    { id: 'location', icon: 'location.fill' as const, title: tr('Location', 'లొకేషన్', 'लोकेशन'), why: tr(IOS ? 'Shows the nearest help and sends your position to your contacts only during an SOS or a trip you start. Choose “Always” so it keeps working when the phone is locked.' : 'Shows the nearest help and sends your position to your contacts only during an SOS or a trip you start. Android then opens Settings: choose “Allow all the time” so it keeps working when the phone is locked, and press Back to return.', 'దగ్గరి సహాయం చూపడానికి, SOS లేదా మీరు మొదలుపెట్టిన ప్రయాణంలో మాత్రమే మీ స్థానం పంపడానికి.', 'नज़दीकी मदद दिखाने और सिर्फ़ SOS या आपकी यात्रा में आपकी लोकेशन भेजने के लिए।'), off: tr('Without it, SOS messages say “location unknown”.', 'లేకపోతే SOSలో “స్థానం తెలియదు” అని ఉంటుంది.', 'इसके बिना SOS में “लोकेशन अज्ञात” होगा।'), ask: async () => { const f = await Location.requestForegroundPermissionsAsync(); if (f.granted) await Location.requestBackgroundPermissionsAsync(); return f.granted; } },
    { id: 'mic', icon: 'mic.fill' as const, title: tr('Microphone', 'మైక్రోఫోన్', 'माइक्रोफ़ोन'), why: tr(IOS ? 'Hears “Kapadandi”, “Bachao”, “Help me” or your code word in Safe Mode, and records encrypted evidence in an SOS. Audio stays on this phone.' : 'Hears you when you talk to Sakhi or on a fake call, and records encrypted evidence during an SOS. Listening for help words with the screen off is a separate choice, two steps from here.', 'సేఫ్ మోడ్‌లో SOS పదాలు వినడానికి, SOSలో సాక్ష్యం రికార్డ్ చేయడానికి.', 'सेफ़ मोड में SOS शब्द सुनने और SOS में सबूत रिकॉर्ड करने के लिए।'), off: tr('Voice SOS and evidence recording won’t work.', 'వాయిస్ SOS, రికార్డింగ్ పనిచేయవు.', 'आवाज़ SOS और रिकॉर्डिंग काम नहीं करेंगे।'), ask: async () => (await requestRecordingPermissionsAsync()).granted && (await listener.requestPermissions()).microphone !== false },
    { id: 'notifications', icon: 'bell.badge.fill' as const, title: tr('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ'), why: tr('“Are you okay?” check-ins and arrival-timer alerts.', 'చెక్-ఇన్లు, ప్రయాణ టైమర్.', 'चेक-इन और यात्रा टाइमर।'), off: tr('You won’t get check-ins when the app is closed.', 'యాప్ మూసి ఉంటే చెక్-ఇన్లు రావు.', 'ऐप बंद होने पर चेक-इन नहीं आएँगे।'), ask: async () => (await Notifications.requestPermissionsAsync()).granted },
    { id: 'contacts', icon: 'person.2.fill' as const, title: tr('Contacts', 'కాంటాక్టులు', 'संपर्क'), why: tr('Pick trusted people from your phonebook. They stay on this phone.', 'ఫోన్‌బుక్ నుండి నమ్మకమైన వ్యక్తులను ఎంచుకోవడానికి.', 'फ़ोनबुक से भरोसेमंद लोगों को चुनने के लिए।'), off: tr('You can still type numbers.', 'నంబర్లు టైప్ చేయవచ్చు.', 'आप नंबर टाइप कर सकती हैं।'), ask: async () => (await Contacts.requestPermissionsAsync()).granted },
    ...(IOS ? [] : [{ id: 'sms', icon: 'message.fill' as const, title: tr('Automatic SOS texts', 'ఆటోమేటిక్ SOS సందేశాలు', 'अपने आप SOS संदेश'), why: tr('In an SOS this phone texts your trusted contacts by itself, with your location. You do not have to press Send. It never reads your messages.', 'SOSలో ఈ ఫోన్ మీ నమ్మకమైన వారికి మీ లొకేషన్‌తో తానే SMS పంపుతుంది. మీరు పంపు నొక్కాల్సిన పని లేదు. మీ సందేశాలు చదవదు.', 'SOS में यह फ़ोन आपके भरोसेमंद लोगों को लोकेशन के साथ खुद SMS भेजता है। आपको भेजें दबाना नहीं पड़ता। आपके संदेश नहीं पढ़ता।'), off: tr('You would have to press Send for each person during an SOS.', 'SOSలో ప్రతి ఒక్కరికి మీరే పంపు నొక్కాలి.', 'SOS में हर व्यक्ति के लिए आपको भेजें दबाना होगा।'), ask: askSms }]),
    { id: 'motion', icon: 'figure.fall' as const, title: tr('Motion', 'కదలిక', 'गति'), why: tr('Detects a fall or a hard shake so we can ask “Are you okay?”.', 'పడిపోవడం లేదా గట్టిగా ఊపడం గుర్తించడానికి.', 'गिरने या ज़ोर से हिलाने का पता लगाने के लिए।'), off: tr('Shake and fall triggers won’t work.', 'షేక్, ఫాల్ ట్రిగ్గర్లు పనిచేయవు.', 'शेक और गिरने के ट्रिगर काम नहीं करेंगे।'), ask: async () => (await DeviceMotion.requestPermissionsAsync()).granted },
  ];
  const it = items[k];
  if (!it) return <><T v="title">{tr('All set', 'అంతా సిద్ధం', 'सब तैयार')}</T>{items.map((x) => <ListRow key={x.id} icon={x.icon} title={x.title} sub={results[x.id] ? '✓' : x.off} />)}<Button title={t('next')} onPress={next} /></>;
  // a second tap while Android's question is open would come back as "refused" and overwrite her real answer
  const ask = async () => {
    if (asking.current) return;
    asking.current = true;
    let ok = false;
    try { ok = await it.ask(); } catch { ok = false; }
    asking.current = false;
    setResults((r) => ({ ...r, [it.id]: ok })); setK(k + 1);
  };
  return (
    <>
      <T v="caption" muted>{k + 1} / {items.length}</T>
      <Icon name={it.icon} size={44} />
      <T v="title">{it.title}</T>
      <T>{it.why}</T>
      <Banner tone="info" icon="info.circle.fill" text={it.off} />
      <Button title={tr('Allow', 'అనుమతించు', 'अनुमति दें')} onPress={ask} />
      <Button title={tr('Not now', 'ఇప్పుడు కాదు', 'अभी नहीं')} kind="ghost" onPress={() => { setResults((r) => ({ ...r, [it.id]: false })); setK(k + 1); }} />
    </>
  );
}

function AboutStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const p = useStore((s) => s.profile);
  const set = (k: keyof typeof p, v: unknown) => update((s) => ({ profile: { ...s.profile, [k]: v } }));
  return (
    <>
      <T v="title">{tr('About you', 'మీ గురించి', 'आपके बारे में')}</T>
      <Field label={tr('Name', 'పేరు', 'नाम')} value={p.name} onChange={(v) => set('name', v)} />
      <Field label={tr('Your phone number', 'మీ ఫోన్ నంబర్', 'आपका फ़ोन नंबर')} value={p.phone} onChange={(v) => set('phone', v)} keyboard="phone-pad" />
      <Field label={tr('Birth year (optional, used to reject weak PINs)', 'పుట్టిన సంవత్సరం (ఐచ్ఛికం)', 'जन्म वर्ष (वैकल्पिक)')} value={p.birthYear} onChange={(v) => set('birthYear', v)} keyboard="number-pad" />
      <T v="small" w="semi">{tr('Age group', 'వయస్సు', 'उम्र')}</T>
      <Row style={{ flexWrap: 'wrap' }}>{['<18', '18–25', '26–35', '36–50', '50+'].map((a) => <Button key={a} small kind={p.ageGroup === a ? 'primary' : 'soft'} title={a} onPress={() => set('ageGroup', a)} />)}</Row>
      <T v="small" w="semi">{tr('SOS message language', 'SOS సందేశ భాష', 'SOS संदेश भाषा')}</T>
      <Row>{i18n.LANGS.map((l) => <Button key={l.code} small kind={p.sosLang === l.code ? 'primary' : 'soft'} title={l.name} onPress={() => set('sosLang', l.code)} />)}</Row>
      <Button title={tr('Use my current location as Home', 'ప్రస్తుత స్థానాన్ని ఇల్లుగా', 'मौजूदा जगह को घर बनाएँ')} kind="ghost" icon="house.fill" onPress={async () => { const { currentFix } = await import('../src/platform/location'); const f = await currentFix(); if (f) set('home', { lat: f.lat, lng: f.lng, label: 'Home' }); else alert(tr('No position yet. Turn on Location and try again.', 'స్థానం ఇంకా రాలేదు. లొకేషన్ ఆన్ చేసి మళ్లీ ప్రయత్నించండి.', 'अभी लोकेशन नहीं मिली। लोकेशन चालू करके फिर कोशिश करें।')); }} />
      {p.home ? <Tag text={`Home ${p.home.lat.toFixed(4)}, ${p.home.lng.toFixed(4)}`} tone="ok" /> : null}
      <Button title={t('next')} onPress={next} />
    </>
  );
}

function MedicalStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const m = useStore((s) => s.medical);
  const set = (k: keyof typeof m, v: unknown) => update((s) => ({ medical: { ...s.medical, [k]: v } }));
  return (
    <>
      <T v="title">{tr('Medical ID', 'వైద్య ID', 'मेडिकल ID')}</T>
      <Banner tone="info" icon="lock.fill" text={tr('Only shown during an SOS, only to the people you pick.', 'SOS సమయంలో మాత్రమే, మీరు ఎంచుకున్న వాళ్లకే.', 'सिर्फ़ SOS के दौरान, सिर्फ़ आपके चुने लोगों को।')} />
      <T v="small" w="semi">{tr('Blood group', 'రక్త గ్రూపు', 'ब्लड ग्रुप')}</T>
      <Row style={{ flexWrap: 'wrap' }}>{['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((b) => <Button key={b} small kind={m.blood === b ? 'primary' : 'soft'} title={b} onPress={() => set('blood', b)} />)}</Row>
      <Field label={tr('Conditions', 'ఆరోగ్య సమస్యలు', 'बीमारियाँ')} value={m.conditions} onChange={(v) => set('conditions', v)} />
      <Field label={tr('Allergies', 'అలర్జీలు', 'एलर्जी')} value={m.allergies} onChange={(v) => set('allergies', v)} />
      <Field label={tr('Current medicines', 'మందులు', 'दवाइयाँ')} value={m.medicines} onChange={(v) => set('medicines', v)} />
      <Field label={tr('Accessibility needs (deaf, blind, low literacy)', 'ప్రత్యేక అవసరాలు', 'विशेष ज़रूरतें')} value={m.access} onChange={(v) => set('access', v)} />
      <Row><T style={{ flex: 1 }}>{tr('Pregnant', 'గర్భవతి', 'गर्भवती')}</T><Switch value={m.pregnant} onValueChange={(v) => set('pregnant', v)} /></Row>
      {m.pregnant ? <Field label={tr('Due date (YYYY-MM-DD)', 'ప్రసవ తేదీ', 'प्रसव तिथि')} value={m.dueDate} onChange={(v) => set('dueDate', v)} placeholder="2027-03-15" /> : null}
      <Field label={tr('Doctor or hospital', 'డాక్టర్ / ఆసుపత్రి', 'डॉक्टर / अस्पताल')} value={m.doctor} onChange={(v) => set('doctor', v)} />
      <Field label={tr('PM-JAY card (optional)', 'PM-JAY కార్డు', 'PM-JAY कार्ड')} value={m.pmjay} onChange={(v) => set('pmjay', v)} />
      <Button title={t('next')} onPress={next} />
    </>
  );
}

export function ContactsEditor() {
  const { tr } = useT();
  const contacts = useStore((s) => s.contacts);
  const demoPhone = useStore((s) => s.settings.demoPhone);
  const demo = useStore((s) => s.settings.demo);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState('');
  const add = (n: string, p: string, r = '') => {
    if (!n.trim() || !p.trim()) return;
    update((s) => ({ contacts: [...s.contacts, { id: uid('c_'), name: n.trim(), phone: p.replace(/[^\d+]/g, ''), relation: r, order: s.contacts.length + 1, whatsapp: true, liveLocation: true } as Contact].slice(0, 5) }));
    setName(''); setPhone(''); setRelation('');
  };
  const pick = async () => {
    const perm = await Contacts.requestPermissionsAsync();
    if (!perm.granted) return;
    const ct = await Contacts.presentContactPickerAsync();
    if (ct?.phoneNumbers?.[0]?.number) add(ct.name ?? 'Contact', ct.phoneNumbers[0].number);
  };
  const test = async (cn: Contact) => {
    const to = demo ? demoPhone : cn.phone;
    if (!to) return alert(tr('Demo mode: set a test number in Settings first. Nothing was sent.', 'డెమో: ముందుగా సెట్టింగ్స్‌లో టెస్ట్ నంబర్ ఇవ్వండి.', 'डेमो: पहले सेटिंग्स में टेस्ट नंबर डालें।'));
    if (await SMS.isAvailableAsync()) await SMS.sendSMSAsync([to], `${getState().profile.name || 'I'} added you as a trusted contact in MOTHER:001. If you get an SOS from me, please call me and come to the location in the message.${demo ? ' [DEMO]' : ''}`);
    else alert(tr('This phone cannot send SMS, so the test message was not sent.', 'ఈ ఫోన్ SMS పంపలేదు, టెస్ట్ సందేశం వెళ్లలేదు.', 'यह फ़ोन SMS नहीं भेज सकता, टेस्ट संदेश नहीं गया।'));
  };
  return (
    <>
      {contacts.map((cn, i) => (
        <Card key={cn.id}>
          <Row><Bloom name={cn.name} size={40} hue={(['rose', 'dusk', 'mint', 'sky', 'ember'] as const)[i % 5]} /><View style={{ flex: 1 }}><T w="bold">{i + 1}. {cn.name}</T><T v="small" muted>{cn.phone}{cn.relation ? ` · ${cn.relation}` : ''}</T></View>
            <Pressable onPress={() => test(cn)} accessibilityLabel="Send test message" hitSlop={10}><Icon name="paperplane.fill" /></Pressable>
            <Pressable onPress={() => update((s) => ({ contacts: s.contacts.filter((x) => x.id !== cn.id).map((x, k) => ({ ...x, order: k + 1 })) }))} accessibilityLabel="Remove" hitSlop={10}><Icon name="trash" color="#c2185b" /></Pressable></Row>
        </Card>
      ))}
      {contacts.length < 5 ? (
        <Card>
          <Button title={tr('Pick from phonebook', 'ఫోన్‌బుక్ నుండి', 'फ़ोनबुक से चुनें')} icon="person.crop.circle.badge.plus" kind="soft" onPress={pick} />
          <Field label={tr('Name', 'పేరు', 'नाम')} value={name} onChange={setName} />
          <Field label={tr('Phone', 'ఫోన్', 'फ़ोन')} value={phone} onChange={setPhone} keyboard="phone-pad" placeholder="+91" />
          <Field label={tr('Relation', 'సంబంధం', 'रिश्ता')} value={relation} onChange={setRelation} placeholder="Amma / Sister / Friend" />
          <Button title={tr('Add contact', 'జోడించు', 'जोड़ें')} icon="plus" onPress={() => add(name, phone, relation)} />
        </Card>
      ) : null}
      <T v="caption" muted>{tr('In an SOS everyone here is texted at once; contact 1 is asked to reply first. At least 2 recommended.', 'SOSలో ఇక్కడున్న అందరికీ ఒకేసారి SMS వెళ్తుంది; ముందు 1వ వ్యక్తిని స్పందించమని అడుగుతాం. కనీసం 2 మంచిది.', 'SOS में यहाँ सभी को एक साथ SMS जाता है; जवाब पहले नंबर 1 से माँगा जाता है। कम से कम 2 अच्छे हैं।')}</T>
    </>
  );
}
function ContactsStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const n = useStore((s) => s.contacts.length);
  return (
    <>
      <T v="title">{tr('Trusted contacts', 'నమ్మకమైన వ్యక్తులు', 'भरोसेमंद लोग')}</T>
      <T muted>{tr('The people we alert first in an SOS, in this order. They get your name, the kind of alert, a live-location link and your battery level — never your chats, vault or PINs. Your Medical ID goes only if you turn it on.', 'SOSలో ముందుగా ఈ క్రమంలో వీరికి తెలియజేస్తాం. వారికి మీ పేరు, అలర్ట్ రకం, లైవ్ లొకేషన్ లింక్, బ్యాటరీ వెళ్తాయి — చాట్‌లు, వాల్ట్, PINలు ఎప్పుడూ వెళ్లవు.', 'SOS में सबसे पहले इसी क्रम में इन्हें बताया जाता है। इन्हें आपका नाम, अलर्ट का प्रकार, लाइव लोकेशन लिंक और बैटरी जाती है — चैट, वॉल्ट या PIN कभी नहीं।')}</T>
      <SosNameCard />
      <ContactsEditor />
      <Button title={t('next')} onPress={next} disabled={n === 0} />
      {n === 0 ? (
        <>
          <Banner tone="warn" icon="exclamationmark.triangle.fill" text={tr('Without a contact, an SOS can only call 112 — nobody you know is alerted. You can add contacts later from Protect.', 'కాంటాక్ట్ లేకపోతే SOS 112కి మాత్రమే కాల్ చేస్తుంది — మీకు తెలిసిన ఎవరికీ తెలియదు.', 'संपर्क के बिना SOS सिर्फ़ 112 पर कॉल करेगा — आपके किसी जानने वाले को खबर नहीं होगी।')} />
          <Button kind="ghost" title={tr('Continue without contacts', 'కాంటాక్టులు లేకుండా కొనసాగించు', 'बिना संपर्क आगे बढ़ें')} onPress={next} />
        </>
      ) : null}
    </>
  );
}

function WearableStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const [st, setSt] = useState(watch.state());
  useEffect(() => { const s = watch.onState(setSt); return () => s?.remove(); }, []);
  return (
    <>
      <T v="title">Apple Watch</T>
      <Card>
        <ListRow icon="applewatch" title={st.paired ? tr('Watch paired', 'వాచ్ జతయింది', 'वॉच जुड़ी है') : tr('No paired watch found', 'జత చేసిన వాచ్ లేదు', 'कोई जुड़ी वॉच नहीं')} sub={st.installed ? tr('MOTHER is installed on the watch', 'వాచ్‌లో MOTHER ఉంది', 'वॉच पर MOTHER है') : tr('Install MOTHER from the Watch app', 'Watch యాప్ నుండి MOTHER ఇన్‌స్టాల్ చేయండి', 'Watch ऐप से MOTHER इंस्टॉल करें')} />
      </Card>
      <T muted>{tr('On the watch: hold the SOS ring 3 s, silent SOS, “Are you okay?” replies, fake call, Walk Home with heart rate.', 'వాచ్‌లో: SOS రింగ్, నిశ్శబ్ద SOS, చెక్-ఇన్, నకిలీ కాల్, హార్ట్ రేట్‌తో నడక.', 'वॉच पर: SOS रिंग, साइलेंट SOS, चेक-इन, नकली कॉल, हृदय गति के साथ पैदल।')}</T>
      <Button title={t('next')} onPress={next} />
    </>
  );
}

function VoiceStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const code = useStore((s) => s.settings.codeWord);
  const info = listener.info();
  return (
    <>
      <T v="title">{tr('Your SOS words', 'మీ SOS పదాలు', 'आपके SOS शब्द')}</T>
      <T>{tr('In Safe Mode, saying any of these starts the 5-second countdown:', 'సేఫ్ మోడ్‌లో ఇవి చెప్తే 5 సెకన్ల కౌంట్‌డౌన్ మొదలవుతుంది:', 'सेफ़ मोड में इनमें से कुछ भी बोलने पर 5 सेकंड की गिनती शुरू:')}</T>
      <Row style={{ flexWrap: 'wrap' }}>{['Kapadandi · కాపాడండి', 'Bachao · बचाओ', 'Help me'].map((w) => <Tag key={w} text={w} tone="bad" />)}</Row>
      <Field label={tr('Code word (said calmly on a call)', 'కోడ్ పదం', 'कोड शब्द')} value={code} onChange={(v) => setSettings({ codeWord: v })} />
      <Card>
        <ListRow icon="waveform" title={tr('On-device keyword model', 'ఫోన్‌లోనే కీవర్డ్ మోడల్', 'फ़ोन पर कीवर्ड मॉडल')} sub={info.kwsModel ? 'MotherKWS ✓' : tr('Not in this build — speech recognition is used', 'ఈ బిల్డ్‌లో లేదు', 'इस बिल्ड में नहीं')} />
        <ListRow icon="text.bubble" title={tr('On-device speech', 'ఫోన్‌లోనే స్పీచ్', 'फ़ोन पर स्पीच')} sub={Object.entries(info.onDevice).map(([k, v]) => `${k} ${v ? '✓' : '—'}`).join(' · ') || '—'} />
      </Card>
      <Banner tone="info" text={tr('Recording your own voice to personalise the model is planned; for now the model and speech recognition run as they are. Nothing is uploaded.', 'మీ గొంతుతో వ్యక్తిగతీకరణ ప్రణాళికలో ఉంది. ఏదీ అప్‌లోడ్ కాదు.', 'आपकी आवाज़ से निजीकरण योजना में है। कुछ भी अपलोड नहीं होता।')} />
      <Button title={t('next')} onPress={next} />
    </>
  );
}

export function PinSetup({ done }: { done: () => void }) {
  const { tr, t, lang } = useT();
  const demo = useStore((s) => s.settings.demo);
  const birthYear = useStore((s) => s.profile.birthYear);
  const [stage, setStage] = useState<'normal' | 'normal2' | 'sos' | 'sos2' | 'recovery'>('normal');
  const [normal, setNormal] = useState('');
  const [sos, setSos] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [recovery, setRecovery] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (n: string, s: string) => {
    setBusy(true);
    const [real, duress] = await Promise.all([C.makePinRecord(n), C.makePinRecord(s)]);
    const code = C.recoveryCode();
    update(() => ({ pins: { real, duress, recoveryHash: C.sha256Hex(code) } }), { now: true });
    setRecovery(code); setStage('recovery'); setBusy(false);
  };
  const [val, setVal] = useState('');
  const check = (pin: string, other?: string) => { const p = pinProblems(pin, { birthYear: birthYear || null, other: other ?? null, allowDemo: demo }); return p.length ? PIN_PROBLEM_TEXT[p[0]][lang] : null; };
  const submit = () => {
    setErr(null);
    if (stage === 'normal') { const e = check(val); if (e) return setErr(e); setNormal(val); setStage('normal2'); }
    else if (stage === 'normal2') { if (val !== normal) { setErr(tr('PINs do not match', 'PINలు సరిపోలలేదు', 'PIN मेल नहीं खाते')); setStage('normal'); } else setStage('sos'); }
    else if (stage === 'sos') { const e = check(val, normal); if (e) return setErr(e); setSos(val); setStage('sos2'); }
    else if (stage === 'sos2') { if (val !== sos) { setErr(tr('PINs do not match', 'PINలు సరిపోలలేదు', 'PIN मेल नहीं खाते')); setStage('sos'); } else save(normal, sos); }
    setVal('');
  };
  if (stage === 'recovery') return (
    <>
      <T v="title">{tr('Your recovery code', 'మీ రికవరీ కోడ్', 'आपका रिकवरी कोड')}</T>
      <Card><T v="h2" center style={{ letterSpacing: 2 }}>{recovery}</T></Card>
      <T muted>{tr('Write it down and keep it somewhere safe. It is shown only once.', 'దీన్ని రాసి సురక్షితంగా ఉంచండి. ఒక్కసారే చూపిస్తాం.', 'इसे लिखकर सुरक्षित रखें। यह सिर्फ़ एक बार दिखेगा।')}</T>
      <Button title={t('next')} onPress={done} />
    </>
  );
  const title = { normal: t('normalPin'), normal2: `${t('normalPin')} · ${tr('again', 'మళ్లీ', 'दोबारा')}`, sos: t('sosPin'), sos2: `${t('sosPin')} · ${tr('again', 'మళ్లీ', 'दोबारा')}` }[stage];
  return (
    <>
      <T v="title">{title}</T>
      <Banner tone="info" icon="lock.shield.fill" text={t('pinExplain')} />
      <TextInput key={stage} value={val} onChangeText={(v) => setVal(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry autoFocus maxLength={6} accessibilityLabel={title} onSubmitEditing={submit}
        style={{ fontSize: 34, letterSpacing: 14, textAlign: 'center', padding: 16, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: '#ddd' }} />
      {err ? <T color="#c2185b">{err}</T> : null}
      <Button title={busy ? '…' : t('next')} onPress={submit} disabled={val.length < 4 || busy} />
      {demo ? <Button title={tr(`Demo: use ${DEMO_PINS.normal} / ${DEMO_PINS.sos}`, `డెమో: ${DEMO_PINS.normal} / ${DEMO_PINS.sos}`, `डेमो: ${DEMO_PINS.normal} / ${DEMO_PINS.sos}`)} kind="ghost" onPress={() => save(DEMO_PINS.normal, DEMO_PINS.sos)} /> : null}
    </>
  );
}
function PinsStep({ next }: { next: () => void }) { return <PinSetup done={next} />; }

const DECOYS: { id: Settings['disguise']; name: string; icon: 'plus.forwardslash.minus' | 'note.text' | 'cloud.sun.fill' | 'fork.knife' | 'music.note' | 'indianrupeesign.circle.fill' | 'xmark.circle'; how: string }[] = [
  { id: 'none', name: 'No disguise', icon: 'xmark.circle', how: 'MOTHER:001 opens normally.' },
  { id: 'calc', name: 'Calc+', icon: 'plus.forwardslash.minus', how: 'A working calculator. Type your PIN, then “=”.' },
  { id: 'notely', name: 'Notely', icon: 'note.text', how: 'A notes app. Type your PIN in search.' },
  { id: 'skycast', name: 'SkyCast', icon: 'cloud.sun.fill', how: 'Weather. Long-press the temperature for 3 s.' },
  { id: 'ruchi', name: 'Ruchi Recipes', icon: 'fork.knife', how: 'Recipes. Type your PIN in search.' },
  { id: 'raaga', name: 'Raaga Player', icon: 'music.note', how: 'A music player. Type your PIN in song search.' },
  { id: 'paylite', name: 'PayLite Wallet', icon: 'indianrupeesign.circle.fill', how: 'A wallet with a PIN screen (balance marked demo).' },
];
export function DisguisePicker() {
  const cur = useStore((s) => s.settings.disguise);
  const hasPin = useStore((s) => Boolean(s.pins.real));
  const { tr } = useT();
  return (
    <>
      {DECOYS.map((d) => (
        <Card key={d.id} onPress={() => (d.id === 'none' || hasPin ? setSettings({ disguise: d.id }) : alert(tr('Set your PIN first. The PIN is what opens MOTHER:001 from the disguise.', 'ముందు మీ PIN సెట్ చేయండి. మారువేషం నుండి MOTHER:001 తెరిచేది PINతోనే.', 'पहले अपना PIN सेट करें। भेस से MOTHER:001 PIN से ही खुलता है।')))} a11y={d.name}>
          <Row><Icon name={d.icon} size={26} /><View style={{ flex: 1 }}><T w="bold">{d.name}</T><T v="small" muted>{d.how}</T></View>{cur === d.id ? <Icon name="checkmark.circle.fill" color="#12a06a" /> : null}</Row>
        </Card>
      ))}
      <Banner tone="info" text="SOS PIN on any decoy: the decoy opens normally while a silent SOS runs. The app's name on the home screen does not change." />
    </>
  );
}
function DisguiseStep({ next }: { next: () => void }) { const { tr, t } = useT(); return <><T v="title">{tr('Disguise', 'మారువేషం', 'भेस')}</T><DisguisePicker /><Button title={t('next')} onPress={next} /></>; }

export function TriggerToggles() {
  const tg = useStore((s) => s.settings.triggers);
  const { tr } = useT();
  const rows: [keyof typeof tg, string, string][] = [
    ['hold', tr('Hold button (3 s)', 'బటన్ నొక్కి ఉంచడం', 'बटन दबाए रखना'), 'hand.tap.fill'], ['voice', tr('Voice words', 'వాయిస్ పదాలు', 'आवाज़ शब्द'), 'waveform'], ['codeWord', tr('Code word', 'కోడ్ పదం', 'कोड शब्द'), 'quote.bubble.fill'],
    ['shake', tr('Shake 3 times', '3 సార్లు ఊపడం', '3 बार हिलाना'), 'iphone.radiowaves.left.and.right'], ['fall', tr('Fall + no movement', 'పడిపోవడం', 'गिरना'), 'figure.fall'], ['safeMode', tr('Safe Mode listening', 'సేఫ్ మోడ్', 'सेफ़ मोड'), 'ear.fill'],
    ['wearable', 'Apple Watch', 'applewatch'], ['widget', tr('Widget / Shortcuts', 'విడ్జెట్ / షార్ట్‌కట్', 'विजेट / शॉर्टकट'), 'square.grid.2x2.fill'], ['arrival', tr('Arrival timer', 'చేరిక టైమర్', 'पहुँच टाइमर'), 'timer'],
  ];
  const shown = IOS ? rows : rows.filter(([k]) => k !== 'wearable');
  return <Card>{shown.map(([k, label, icon]) => <ListRow key={k} icon={icon as never} title={label} right={<Switch value={tg[k]} onValueChange={(v) => setSettings({ triggers: { ...tg, [k]: v } })} />} />)}</Card>;
}
function TriggersStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  return (
    <>
      <Eyebrow>{tr('Emergency setup', 'అత్యవసర సెటప్', 'आपात सेटअप')}</Eyebrow>
      <T v="title">{tr('How an SOS can start', 'SOS ఎలా మొదలవుతుంది', 'SOS कैसे शुरू हो')}</T>
      <TriggerToggles />
      <Button title={t('next')} onPress={next} />
    </>
  );
}

function DrillStep({ next }: { next: () => void }) {
  const { tr } = useT();
  const router = useRouter();
  return (
    <>
      <T v="title">{tr('Practice drill', 'ప్రాక్టీస్', 'अभ्यास')}</T>
      <T>{tr('A rehearsal. Nothing is sent and nobody is called: watch the steps tick, cancel with your normal PIN, then try the SOS PIN on the decoy.', 'ఇది రిహార్సల్; ఎవరికీ సందేశం, కాల్ వెళ్లవు: దశలు చూడండి, సాధారణ PINతో రద్దు చేయండి.', 'डेमो मोड में नकली SOS: चरण देखें, सामान्य PIN से रद्द करें।')}</T>
      <Button title={tr('Start drill', 'డ్రిల్ మొదలు', 'अभ्यास शुरू')} icon="play.fill" onPress={() => { trigger('drill'); router.push('/sos'); }} />
      <Button title={useT().t('next')} kind="ghost" onPress={next} />
    </>
  );
}

/* ───────── v6 steps ───────── */

function WelcomeStep({ start, haveAccount }: { start: () => void; haveAccount: () => void }) {
  const { tr } = useT();
  return (
    <Atmosphere g="orchid" style={{ flex: 1 }}>
      <View style={{ flex: 1, paddingHorizontal: 28, paddingTop: 110, paddingBottom: 48, justifyContent: 'space-between' }}>
        <Rise i={0} style={{ gap: 18 }}>
          <Eyebrow color="#ffe3ee">MOTHER:001 · Kaumari Raksha</Eyebrow>
          <Headline sans={tr('Your safety. Your journey.', 'మీ భద్రత. మీ ప్రయాణం.', 'आपकी सुरक्षा। आपका सफ़र।')} serif={tr('Your Sakhi.', 'మీ సఖి.', 'आपकी सखी।')} size={40} color="#fff" />
          <T color="#ffffffd9" style={{ fontSize: 18, lineHeight: 26 }}>{tr('Hold SOS to text the people you trust where you are — no internet needed. Sakhi answers your questions about safety and your rights, in English, Telugu or Hindi, on this phone.', 'SOS నొక్కి ఉంచి, మీరు నమ్మే వారికి మీరు ఎక్కడున్నారో SMS పంపండి — ఇంటర్నెట్ అవసరం లేదు. సఖి మీ భద్రత, హక్కుల ప్రశ్నలకు తెలుగు, హిందీ, ఇంగ్లీష్‌లో ఈ ఫోన్‌లోనే జవాబిస్తుంది.', 'SOS दबाकर रखें और अपने भरोसेमंद लोगों को SMS से बताएँ कि आप कहाँ हैं — इंटरनेट की ज़रूरत नहीं। सखी सुरक्षा और आपके अधिकारों के सवालों का जवाब हिंदी, तेलुगु या अंग्रेज़ी में इसी फ़ोन पर देती है।')}</T>
        </Rise>
        <Rise i={2} style={{ gap: 12 }}>
          <PillButton title={tr('Get started', 'మొదలుపెట్టండి', 'शुरू करें')} tone="light" icon="arrow.right" onPress={start} />
          {accountsAvailable() ? <PillButton title={tr('I already have an account', 'నాకు ఇప్పటికే ఖాతా ఉంది', 'मेरा खाता पहले से है')} tone="dark" onPress={haveAccount} /> : null}
          <T v="caption" color="#ffffffb3" center>{tr('No account needed. What you set up stays on your phone unless you share it.', 'ఖాతా అవసరం లేదు. మీరు పంచుకుంటే తప్ప అంతా మీ ఫోన్‌లోనే.', 'खाते की ज़रूरत नहीं। आप साझा न करें तो सब आपके फ़ोन पर ही रहता है।')}</T>
        </Rise>
      </View>
    </Atmosphere>
  );
}

const GREETING = { en: "Hello, I'm Sakhi. Ask me anything about staying safe — I'm right here.", te: 'నమస్తే, నేను సఖి. సురక్షితంగా ఉండటం గురించి ఏదైనా అడగండి — నేను ఇక్కడే ఉన్నాను.', hi: 'नमस्ते, मैं सखी हूँ। सुरक्षित रहने के बारे में कुछ भी पूछिए — मैं यहीं हूँ।' } as const;
const quality = (id: string) => (/premium/i.test(id) ? 'Premium' : /enhanced/i.test(id) ? 'Enhanced' : 'Standard');

function SakhiStep({ next }: { next: () => void }) {
  const { tr, t, lang } = useT();
  const sk = useStore((s) => s.sakhi);
  const [voices, setVoices] = useState<{ identifier: string; name: string; language: string }[] | null>(null);
  useEffect(() => { let live = true; voicesFor(lang).then((v) => { if (live) setVoices(v.slice(0, 4)); }).catch(() => setVoices([])); return () => { live = false; stopSpeaking(); }; }, [lang]);
  const setSakhi = (p: Partial<typeof sk>) => update((s) => ({ sakhi: { ...s.sakhi, ...p } }));
  const chosen = sk.voice[lang] || voices?.[0]?.identifier || '';
  const hear = (voice = chosen, rate = sk.rate) => speak(GREETING[lang], lang, { voice, rate });
  // what we know about her voice input on THIS phone, per language — never assumed
  const ears = !dictation.available
    ? tr('On this phone you type to Sakhi; she can read her answers aloud.', 'ఈ ఫోన్‌లో సఖికి టైప్ చేయండి; ఆమె జవాబులు చదివి వినిపిస్తుంది.', 'इस फ़ोन पर सखी से टाइप करके बात करें; वह जवाब पढ़कर सुना सकती है।')
    : dictation.onDevice(sakhi.speechLocale(lang))
      ? tr('She understands your voice on this phone, offline.', 'మీ గొంతును ఈ ఫోన్‌లోనే, ఆఫ్‌లైన్‌లో అర్థం చేసుకుంటుంది.', 'वह आपकी आवाज़ इसी फ़ोन पर, ऑफ़लाइन समझती है।')
      : tr('Talking to her uses the phone’s speech service, which needs the internet for this language. Typing always works offline.', 'ఈ భాషలో మాట్లాడటానికి ఫోన్ స్పీచ్ సేవకు ఇంటర్నెట్ కావాలి. టైప్ చేయడం ఆఫ్‌లైన్‌లోనూ పనిచేస్తుంది.', 'इस भाषा में बोलने के लिए फ़ोन की स्पीच सेवा को इंटरनेट चाहिए। टाइप करना ऑफ़लाइन भी चलता है।');
  return (
    <>
      <Eyebrow>{tr('Meet Sakhi', 'సఖిని కలవండి', 'सखी से मिलिए')}</Eyebrow>
      <Headline sans={tr('A friend who', 'మీ మాట', 'एक सहेली जो')} serif={tr('listens', 'వినే స్నేహితురాలు', 'सुनती है')} size={32} />
      <T muted>{tr('Sakhi runs on this phone. Your questions are not sent to any AI service, and she never starts or cancels an SOS on her own.', 'సఖి ఈ ఫోన్‌లోనే పనిచేస్తుంది. మీ ప్రశ్నలు ఏ AI సేవకూ వెళ్లవు, ఆమె తనంతట తాను SOS మొదలుపెట్టదు, ఆపదు.', 'सखी इसी फ़ोन पर चलती है। आपके सवाल किसी AI सेवा को नहीं जाते, और वह खुद से SOS शुरू या बंद नहीं करती।')}</T>
      <PillButton title={tr('Hear Sakhi', 'సఖిని వినండి', 'सखी को सुनें')} icon="speaker.wave.2.fill" onPress={() => hear()} />
      <Card>
        <T v="small" w="semi">{tr('Voice', 'గొంతు', 'आवाज़')}</T>
        {voices === null ? <T v="small" muted>…</T> : voices.length === 0 ? (
          <Banner tone="info" icon="info.circle.fill" text={tr('No voice for this language is installed on this phone, so Sakhi will show her answers as text. You can add one in the phone’s Settings → Accessibility → Spoken Content (iPhone) or Text-to-speech (Android).', 'ఈ భాషకు గొంతు ఈ ఫోన్‌లో లేదు, కాబట్టి సఖి జవాబులు అక్షరాల్లో చూపిస్తుంది. ఫోన్ సెట్టింగ్స్‌లో జోడించవచ్చు.', 'इस भाषा की आवाज़ इस फ़ोन पर नहीं है, इसलिए सखी जवाब लिखकर दिखाएगी। फ़ोन की सेटिंग्स में जोड़ सकती हैं।')} />
        ) : voices.map((v) => (
          <ListRow key={v.identifier} icon={chosen === v.identifier ? 'checkmark.circle.fill' : 'circle'} tint={chosen === v.identifier ? '#12a06a' : undefined} title={v.name} sub={`${v.language} · ${quality(v.identifier)}`}
            onPress={() => { setSakhi({ voice: { ...sk.voice, [lang]: v.identifier } }); hear(v.identifier); }} />
        ))}
        <T v="small" w="semi">{tr('Speed', 'వేగం', 'गति')}</T>
        <Row>{([[0.8, tr('Slower', 'నెమ్మదిగా', 'धीमा')], [0.95, tr('Normal', 'సాధారణం', 'सामान्य')], [1.1, tr('Faster', 'వేగంగా', 'तेज़')]] as const).map(([r, label]) => (
          <Button key={r} small style={{ flex: 1 }} kind={Math.abs(sk.rate - r) < 0.05 ? 'primary' : 'soft'} title={label} onPress={() => { setSakhi({ rate: r }); hear(chosen, r); }} />
        ))}</Row>
        <Row><T style={{ flex: 1 }}>{tr('Read answers aloud', 'జవాబులు చదివి వినిపించు', 'जवाब पढ़कर सुनाएँ')}</T><Switch value={sk.speak} onValueChange={(v) => setSakhi({ speak: v })} accessibilityLabel={tr('Read answers aloud', 'జవాబులు చదివి వినిపించు', 'जवाब पढ़कर सुनाएँ')} /></Row>
      </Card>
      <Banner tone="info" icon="mic.fill" text={ears} />
      <Button title={t('next')} onPress={next} />
    </>
  );
}

function AccountStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const session = useSession();
  const name = useStore((s) => s.profile.name);
  if (!accountsAvailable()) return (
    <>
      <T v="title">{tr('Your account', 'మీ ఖాతా', 'आपका खाता')}</T>
      <Banner tone="info" icon="info.circle.fill" text={tr('Accounts are not set up in this build. Everything works as a guest: SOS, contacts, Sakhi and the map stay on this phone.', 'ఈ బిల్డ్‌లో ఖాతాలు లేవు. అన్నీ అతిథిగా పనిచేస్తాయి.', 'इस बिल्ड में खाते नहीं हैं। सब कुछ अतिथि के रूप में चलता है।')} />
      <Button title={t('next')} onPress={next} />
    </>
  );
  return (
    <>
      <T v="title">{tr('Create your account', 'మీ ఖాతా సృష్టించండి', 'अपना खाता बनाएँ')}</T>
      <T muted>{tr('Optional. With an account, your SOS is linked to you, and contacts who accept your invitation can follow it live. SOS never waits for sign-in.', 'ఐచ్ఛికం. ఖాతా ఉంటే మీ SOS మీకు లింక్ అవుతుంది, మీ ఆహ్వానం అంగీకరించిన వారు దాన్ని లైవ్‌లో చూడగలరు.', 'वैकल्पिक। खाते से आपका SOS आपसे जुड़ता है और आमंत्रण स्वीकार करने वाले संपर्क उसे लाइव देख सकते हैं।')}</T>
      {session ? (
        <Card><ListRow icon="person.crop.circle.badge.checkmark" tint="#12a06a" title={tr('Signed in', 'సైన్ ఇన్ అయ్యారు', 'साइन इन हैं')} sub={session.user.email} /></Card>
      ) : <AccountForm defaultName={name} onSignedIn={() => { const st = getState(); saveProfile({ name: st.profile.name, lang: st.settings.lang }).catch(() => {}); }} />}
      <Button title={session ? t('next') : tr('Continue as guest', 'అతిథిగా కొనసాగించు', 'अतिथि के रूप में आगे बढ़ें')} kind={session ? 'primary' : 'ghost'} onPress={next} />
    </>
  );
}

function OfflineStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const router = useRouter();
  const [voiceCount, setVoiceCount] = useState<Record<string, number>>({});
  useEffect(() => { Promise.all(i18n.LANGS.map(async (l) => [l.code, (await voicesFor(l.code).catch(() => [])).length] as const)).then((r) => setVoiceCount(Object.fromEntries(r))).catch(() => {}); }, []);
  return (
    <>
      <Eyebrow>{tr('Offline safety', 'ఆఫ్‌లైన్ భద్రత', 'ऑफ़लाइन सुरक्षा')}</Eyebrow>
      <T v="title">{tr('What works with no internet', 'ఇంటర్నెట్ లేకున్నా ఏవి పనిచేస్తాయి', 'बिना इंटरनेट क्या चलता है')}</T>
      <Card>
        <ListRow icon="checkmark.circle.fill" tint="#12a06a" title="SOS" sub={tr('Starts on the phone at once; SMS and calls go over the mobile network. Server updates wait on the phone and are sent again when you are back online.', 'వెంటనే ఫోన్‌లో మొదలవుతుంది; SMS, కాల్స్ మొబైల్ నెట్‌వర్క్‌లో. సర్వర్ అప్‌డేట్లు ఆన్‌లైన్ అయ్యాక వెళ్తాయి.', 'फ़ोन पर तुरंत शुरू; SMS और कॉल मोबाइल नेटवर्क से। सर्वर अपडेट ऑनलाइन होने पर जाते हैं।')} />
        <ListRow icon="checkmark.circle.fill" tint="#12a06a" title={tr('Sakhi, rights library, helplines, help points', 'సఖి, హక్కుల సమాచారం, హెల్ప్‌లైన్లు', 'सखी, अधिकार जानकारी, हेल्पलाइन')} sub={tr('Built into the app — nothing to download.', 'యాప్‌లోనే ఉన్నాయి — డౌన్‌లోడ్ అవసరం లేదు.', 'ऐप में ही हैं — कुछ डाउनलोड नहीं करना।')} />
        {i18n.LANGS.map((l) => (
          <ListRow key={l.code} icon={voiceCount[l.code] ? 'checkmark.circle.fill' : 'circle.dashed'} tint={voiceCount[l.code] ? '#12a06a' : '#94949c'} title={`${tr('Sakhi’s voice', 'సఖి గొంతు', 'सखी की आवाज़')} · ${l.name}`}
            sub={voiceCount[l.code] === undefined ? '…' : voiceCount[l.code] ? tr('Installed on this phone', 'ఈ ఫోన్‌లో ఉంది', 'इस फ़ोन पर है') : tr('Not installed — add it in the phone’s speech settings', 'లేదు — ఫోన్ స్పీచ్ సెట్టింగ్స్‌లో జోడించండి', 'नहीं है — फ़ोन की स्पीच सेटिंग्स में जोड़ें')} />
        ))}
        <ListRow icon="xmark.circle" tint="#94949c" title={tr('Needs the internet', 'ఇంటర్నెట్ అవసరం', 'इंटरनेट चाहिए')} sub={tr('Place search, live traffic, directions and live tracking for your contacts.', 'ప్రదేశాల వెతుకులాట, లైవ్ ట్రాఫిక్, దారులు, కాంటాక్టులకు లైవ్ ట్రాకింగ్.', 'जगह खोजना, लाइव ट्रैफ़िक, रास्ते और संपर्कों के लिए लाइव ट्रैकिंग।')} />
      </Card>
      <Button title={tr('Offline map packs', 'ఆఫ్‌లైన్ మ్యాప్ ప్యాక్‌లు', 'ऑफ़लाइन मैप पैक')} kind="soft" icon="map.fill" onPress={() => router.push('/(tabs)/more/account/downloads' as never)} />
      <Button title={t('next')} onPress={next} />
    </>
  );
}

/** Two choices that use the microphone beyond a tap: both start off and are explained before she decides. */
function ListeningStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  return (
    <>
      <T v="title">{tr('When you cannot touch the phone', 'ఫోన్ తాకలేనప్పుడు', 'जब आप फ़ोन न छू सकें')}</T>
      <T muted>{tr('Both are off until you switch them on. You can change them any time under Protect → Scream & Voice Alert.', 'మీరు ఆన్ చేసే వరకు రెండూ ఆఫ్. ఎప్పుడైనా మార్చవచ్చు.', 'दोनों तब तक बंद हैं जब तक आप चालू न करें। कभी भी बदल सकती हैं।')}</T>
      <ListeningCard />
      <EvidenceCard />
      <Button title={t('next')} onPress={next} />
    </>
  );
}

function PrefsStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const st = useStore((s) => s.settings);
  const speakOn = useStore((s) => s.sakhi.speak);
  return (
    <>
      <Eyebrow>{tr('Safety preferences', 'భద్రతా ప్రాధాన్యాలు', 'सुरक्षा पसंद')}</Eyebrow>
      <T v="title">{tr('Make it fit you', 'మీకు తగినట్లు', 'अपने हिसाब से')}</T>
      <T v="small" w="semi">{tr('Alert sensitivity (shake, fall, sounds)', 'అలర్ట్ సున్నితత్వం (షేక్, పడిపోవడం, శబ్దాలు)', 'अलर्ट संवेदनशीलता (हिलाना, गिरना, आवाज़ें)')}</T>
      <Row>{([['low', tr('Fewer alerts', 'తక్కువ', 'कम')], ['normal', tr('Balanced', 'సమతుల్యం', 'संतुलित')], ['high', tr('More alerts', 'ఎక్కువ', 'ज़्यादा')]] as const).map(([k, label]) => (
        <Button key={k} small style={{ flex: 1 }} kind={st.sensitivity === k ? 'primary' : 'soft'} title={label} onPress={() => setSettings({ sensitivity: k })} />
      ))}</Row>
      <T v="caption" muted>{tr('Higher notices more, and also asks “Are you okay?” by mistake more often.', 'ఎక్కువ అంటే ఎక్కువ గుర్తిస్తుంది, పొరపాటుగా ఎక్కువసార్లు “మీరు బాగున్నారా?” అడుగుతుంది.', 'ज़्यादा पर ज़्यादा पकड़ता है, और गलती से ज़्यादा बार “आप ठीक हैं?” पूछता है।')}</T>
      <Card>
        <Row><T style={{ flex: 1 }}>{tr('Arrival check-ins on journeys', 'ప్రయాణంలో చేరిక చెక్-ఇన్', 'सफ़र में पहुँच चेक-इन')}</T><Switch value={st.triggers.arrival} onValueChange={(v) => setSettings({ triggers: { ...st.triggers, arrival: v } })} /></Row>
        <Row><T style={{ flex: 1 }}>{tr('Sakhi reads answers aloud', 'సఖి జవాబులు చదువుతుంది', 'सखी जवाब पढ़कर सुनाए')}</T><Switch value={speakOn} onValueChange={(v) => update((s) => ({ sakhi: { ...s.sakhi, speak: v } }))} /></Row>
        <Row><T style={{ flex: 1 }}>{tr('Loud siren during an SOS', 'SOSలో సైరన్', 'SOS में सायरन')}</T><Switch value={st.siren} onValueChange={(v) => setSettings({ siren: v, hapticOnly: v ? false : st.hapticOnly })} /></Row>
        <Row><T style={{ flex: 1 }}>{tr('Vibration only, no sound', 'వైబ్రేషన్ మాత్రమే', 'सिर्फ़ कंपन')}</T><Switch value={st.hapticOnly} onValueChange={(v) => setSettings({ hapticOnly: v, siren: v ? false : st.siren })} /></Row>
      </Card>
      <Button title={t('next')} onPress={next} />
    </>
  );
}

/** Honest readiness: what is set up, what is not, and what each missing piece means. No percentage. */
function SummaryStep({ finish }: { finish: () => void }) {
  const { tr, lang } = useT();
  const contacts = useStore((x) => x.contacts.length);
  const pins = useStore((x) => Boolean(x.pins.real && x.pins.duress));
  const drilled = useStore((x) => x.history.some((h) => h.source === 'drill'));
  const session = useSession();
  const [perm, setPerm] = useState<{ location: boolean; notifications: boolean } | null>(null);
  const [voice, setVoice] = useState<boolean | null>(null);
  useEffect(() => {
    Promise.all([Location.getForegroundPermissionsAsync().then((p) => p.granted).catch(() => false), Notifications.getPermissionsAsync().then((p) => p.granted).catch(() => false)])
      .then(([location, notifications]) => setPerm({ location, notifications }));
    voicesFor(lang).then((v) => setVoice(v.length > 0)).catch(() => setVoice(false));
  }, [lang]);
  const items: { ok: boolean | null; title: string; missing: string; core?: boolean }[] = [
    { ok: contacts > 0, core: true, title: tr('Trusted contact', 'నమ్మకమైన కాంటాక్ట్', 'भरोसेमंद संपर्क'), missing: tr('No one you know is alerted in an SOS.', 'SOSలో మీకు తెలిసిన ఎవరికీ తెలియదు.', 'SOS में किसी जानने वाले को खबर नहीं होगी।') },
    { ok: pins, core: true, title: tr('Normal + SOS PIN', 'సాధారణ + SOS PIN', 'सामान्य + SOS PIN'), missing: tr('No silent SOS, and no PIN to stop an SOS.', 'నిశ్శబ్ద SOS, ఆపే PIN లేదు.', 'साइलेंट SOS और रोकने का PIN नहीं।') },
    { ok: perm ? perm.location : null, core: true, title: tr('Location', 'లొకేషన్', 'लोकेशन'), missing: tr('SOS messages will say “location unknown”.', 'SOSలో “స్థానం తెలియదు” అని ఉంటుంది.', 'SOS में “लोकेशन अज्ञात” होगा।') },
    { ok: perm ? perm.notifications : null, title: tr('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ'), missing: tr('Check-ins can’t reach you when the app is closed.', 'యాప్ మూసి ఉంటే చెక్-ఇన్లు రావు.', 'ऐप बंद होने पर चेक-इन नहीं आएँगे।') },
    { ok: Boolean(session), title: tr('Account', 'ఖాతా', 'खाता'), missing: tr('Guest: SOS works; contacts can’t follow it live in the app.', 'అతిథి: SOS పనిచేస్తుంది; కాంటాక్టులు యాప్‌లో లైవ్‌గా చూడలేరు.', 'अतिथि: SOS चलता है; संपर्क ऐप में लाइव नहीं देख सकते।') },
    { ok: voice, title: tr('Sakhi’s voice', 'సఖి గొంతు', 'सखी की आवाज़'), missing: tr('Sakhi answers in text only.', 'సఖి అక్షరాల్లో మాత్రమే జవాబిస్తుంది.', 'सखी सिर्फ़ लिखकर जवाब देगी।') },
    { ok: drilled, title: tr('Practice drill', 'ప్రాక్టీస్ డ్రిల్', 'अभ्यास ड्रिल'), missing: tr('You haven’t tried an SOS safely yet.', 'సురక్షిత SOS ఇంకా ప్రయత్నించలేదు.', 'आपने अभी सुरक्षित SOS नहीं आज़माया।') },
  ];
  const ready = items.filter((x) => x.ok).length;
  const coreReady = items.filter((x) => x.core).every((x) => x.ok);
  return (
    <>
      <Hero g={coreReady ? 'mint' : 'rose'}>
        <T v="title" color="#fff">{coreReady ? tr('Ready for an emergency', 'అత్యవసరానికి సిద్ధం', 'आपात स्थिति के लिए तैयार') : tr('Almost ready', 'దాదాపు సిద్ధం', 'लगभग तैयार')}</T>
        <T color="#ffffffd9">{tr(`${ready} of ${items.length} set up. This is about setup, not a measure of how safe you are.`, `${items.length}లో ${ready} సిద్ధం. ఇది సెటప్ గురించి మాత్రమే, మీరు ఎంత సురక్షితమో కాదు.`, `${items.length} में से ${ready} तैयार। यह सिर्फ़ सेटअप के बारे में है, आप कितनी सुरक्षित हैं इसका माप नहीं।`)}</T>
      </Hero>
      {items.map((it) => <ListRow key={it.title} icon={it.ok ? 'checkmark.circle.fill' : it.ok === null ? 'circle.dotted' : 'exclamationmark.circle.fill'} tint={it.ok ? '#12a06a' : it.ok === null ? '#94949c' : '#c2185b'} title={it.title} sub={it.ok ? undefined : it.ok === null ? '…' : it.missing} />)}
      <Button title={tr('Open MOTHER:001', 'MOTHER:001 తెరువు', 'MOTHER:001 खोलें')} onPress={finish} />
      <T v="caption" muted center>{tr('You can change all of this later in Settings.', 'ఇవన్నీ తర్వాత సెట్టింగ్స్‌లో మార్చవచ్చు.', 'यह सब बाद में सेटिंग्स में बदल सकती हैं।')} · {data.EMERGENCY.police} · {data.EMERGENCY.women} · {data.EMERGENCY.ambulance}</T>
    </>
  );
}
