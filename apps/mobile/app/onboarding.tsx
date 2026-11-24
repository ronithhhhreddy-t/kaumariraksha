// First-run setup. Two paths chosen on screen 2:
//   Quick (≈ 2 min): language → 1 trusted contact → normal + SOS PIN → permissions → done
//   Full: all 15 steps. Every step except PINs can be skipped; progress dots; back works;
//   each step is saved (encrypted) so killing the app resumes at the same step.
import { useEffect, useState } from 'react';
import { View, TextInput, ScrollView, Pressable, KeyboardAvoidingView, Platform, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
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
import { readinessScore, trigger } from '../src/sos/engine';
import { watch, listener } from '../modules/mother-native';

type Step = 'language' | 'intro' | 'path' | 'permissions' | 'about' | 'medical' | 'contacts' | 'asha' | 'children' | 'wearable' | 'voice' | 'pins' | 'disguise' | 'triggers' | 'drill' | 'done';
const FULL: Step[] = ['language', 'path', 'intro', 'permissions', 'about', 'medical', 'contacts', 'asha', 'children', 'wearable', 'voice', 'pins', 'disguise', 'triggers', 'drill', 'done'];
const QUICK: Step[] = ['language', 'path', 'contacts', 'pins', 'permissions', 'done'];

export default function Onboarding() {
  const router = useRouter();
  const { c } = useTheme();
  const { tr, t } = useT();
  const ob = useStore((s) => s.onboarding);
  const steps = ob.path === 'quick' ? QUICK : FULL;
  const i = Math.min(ob.step, steps.length - 1);
  const step = steps[i];
  const go = (d: number) => update((s) => ({ onboarding: { ...s.onboarding, step: Math.max(0, Math.min(steps.length - 1, s.onboarding.step + d)) } }), { now: true });
  const skip = () => { update((s) => ({ onboarding: { ...s.onboarding, skipped: [...new Set([...s.onboarding.skipped, step])] } })); go(1); };
  const finish = () => { update((s) => ({ onboarding: { ...s.onboarding, done: true } }), { now: true }); router.replace('/(tabs)/shield'); };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingTop: 64, paddingHorizontal: 20, gap: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          {i > 0 ? <Pressable onPress={() => go(-1)} hitSlop={14} accessibilityRole="button" accessibilityLabel={t('back')}><Icon name="chevron.left" /></Pressable> : <View style={{ width: 20 }} />}
          <Row gap={5}>{steps.map((s, k) => <View key={s} style={{ width: k === i ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: k <= i ? c.accent : c.surface3 }} />)}</Row>
          {step !== 'pins' && step !== 'done' && step !== 'language' && step !== 'path' ? <Pressable onPress={skip} hitSlop={14} accessibilityRole="button"><T v="small" w="semi" color={c.muted}>{t('skip')}</T></Pressable> : <View style={{ width: 30 }} />}
        </Row>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {step === 'language' && <LanguageStep next={() => go(1)} />}
        {step === 'path' && <PathStep choose={(p) => update((s) => ({ onboarding: { ...s.onboarding, path: p, step: 2 } }), { now: true })} />}
        {step === 'intro' && <IntroStep next={() => go(1)} />}
        {step === 'permissions' && <PermissionsStep next={() => go(1)} />}
        {step === 'about' && <AboutStep next={() => go(1)} />}
        {step === 'medical' && <MedicalStep next={() => go(1)} />}
        {step === 'contacts' && <ContactsStep next={() => go(1)} />}
        {step === 'asha' && <AshaStep next={() => go(1)} />}
        {step === 'children' && <ChildrenStep next={() => go(1)} />}
        {step === 'wearable' && <WearableStep next={() => go(1)} />}
        {step === 'voice' && <VoiceStep next={() => go(1)} />}
        {step === 'pins' && <PinsStep next={() => go(1)} />}
        {step === 'disguise' && <DisguiseStep next={() => go(1)} />}
        {step === 'triggers' && <TriggersStep next={() => go(1)} />}
        {step === 'drill' && <DrillStep next={() => go(1)} />}
        {step === 'done' && <DoneStep finish={finish} />}
        {ob.path === 'quick' && step === 'done' ? <T v="small" muted center>{tr('Finish the rest later from the “Finish setting up” card on the dashboard.', 'మిగతావి తర్వాత డాష్‌బోర్డ్‌లోని “సెటప్ పూర్తి చేయండి” కార్డ్ నుండి పూర్తి చేయండి.', 'बाकी बाद में डैशबोर्ड के “सेटअप पूरा करें” कार्ड से पूरा करें।')}</T> : null}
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
  return (
    <>
      <Hero g="rose"><T v="title" color="#fff">MOTHER:001</T><T color="#ffd6de">Choose your language · భాష ఎంచుకోండి · भाषा चुनें</T></Hero>
      {i18n.LANGS.map((l) => (
        <Card key={l.code} onPress={() => { setSettings({ lang: l.code }); update((s) => ({ profile: { ...s.profile, sosLang: l.code } })); }} a11y={l.name}>
          <Row>
            <T v="h2" style={{ flex: 1 }}>{l.name}</T>
            <Pressable onPress={() => Speech.speak(l.code === 'te' ? 'తెలుగు' : l.code === 'hi' ? 'हिन्दी' : 'English', { language: l.speech })} hitSlop={12} accessibilityLabel={`Hear ${l.name}`}><Icon name="speaker.wave.2.fill" /></Pressable>
            {lang === l.code ? <Icon name="checkmark.circle.fill" color="#12a06a" /> : null}
          </Row>
        </Card>
      ))}
      <Button title="Next · తర్వాత · आगे" onPress={next} />
    </>
  );
}

function PathStep({ choose }: { choose: (p: 'quick' | 'full') => void }) {
  const { tr } = useT();
  return (
    <>
      <T v="title">{tr('How much time do you have?', 'మీకు ఎంత సమయం ఉంది?', 'आपके पास कितना समय है?')}</T>
      <Card onPress={() => choose('quick')}><Tag text="≈ 2 min" tone="bad" /><T v="h2">{tr('Quick setup', 'త్వరిత సెటప్', 'जल्दी सेटअप')}</T><T muted>{tr('One trusted contact, your two PINs, location. Protected right away — finish the rest later.', 'ఒక నమ్మకమైన వ్యక్తి, రెండు PINలు, లొకేషన్. వెంటనే రక్షణ — మిగతావి తర్వాత.', 'एक भरोसेमंद व्यक्ति, दो PIN, लोकेशन। तुरंत सुरक्षा — बाकी बाद में।')}</T></Card>
      <Card onPress={() => choose('full')}><Tag text="≈ 10 min" tone="info" /><T v="h2">{tr('Full setup', 'పూర్తి సెటప్', 'पूरा सेटअप')}</T><T muted>{tr('Medical ID, children, ASHA worker, Apple Watch, voice, disguise, triggers and a practice drill.', 'వైద్య ID, పిల్లలు, ఆశా వర్కర్, ఆపిల్ వాచ్, వాయిస్, మారువేషం, ట్రిగ్గర్లు, ప్రాక్టీస్.', 'मेडिकल ID, बच्चे, आशा कार्यकर्ता, ऐपल वॉच, आवाज़, भेस, ट्रिगर और अभ्यास।')}</T></Card>
    </>
  );
}

function IntroStep({ next }: { next: () => void }) {
  const { tr, lang } = useT();
  const cards = [
    { g: 'rose' as const, icon: 'shield.lefthalf.filled' as const, t: tr('Protect', 'రక్షణ', 'सुरक्षा'), d: tr('Hold for SOS, silent SOS with a second PIN, works with no signal.', 'SOS కోసం నొక్కి ఉంచండి, రెండో PINతో నిశ్శబ్ద SOS, సిగ్నల్ లేకున్నా పనిచేస్తుంది.', 'SOS के लिए दबाएँ, दूसरे PIN से साइलेंट SOS, बिना सिग्नल भी काम करता है।') },
    { g: 'mint' as const, icon: 'heart.text.square.fill' as const, t: tr('Nurture', 'సంరక్షణ', 'देखभाल'), d: tr('Pregnancy danger signs, vaccine reminders, mood check-ins.', 'గర్భ ప్రమాద సంకేతాలు, టీకా గుర్తింపులు, మనసు చెక్-ఇన్.', 'गर्भावस्था के खतरे के संकेत, टीका याद, मन की जाँच।') },
    { g: 'dusk' as const, icon: 'building.columns.fill' as const, t: tr('Empower', 'సాధికారత', 'सशक्तिकरण'), d: tr('Schemes you qualify for, your legal rights, scam checks.', 'మీకు అర్హమైన పథకాలు, మీ హక్కులు, మోసాల తనిఖీ.', 'आपकी योजनाएँ, आपके कानूनी अधिकार, धोखे की जाँच।') },
  ];
  return (
    <>
      {cards.map((c) => (
        <Hero key={c.t} g={c.g}>
          <Row><Icon name={c.icon} color="#fff" size={26} /><T v="h2" color="#fff" style={{ flex: 1 }}>{c.t}</T><Pressable onPress={() => Speech.speak(`${c.t}. ${c.d}`, { language: lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN' })} accessibilityLabel="Read aloud"><Icon name="speaker.wave.2.fill" color="#fff" /></Pressable></Row>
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
  const items = [
    { id: 'location', icon: 'location.fill' as const, title: tr('Location', 'లొకేషన్', 'लोकेशन'), why: tr('Shows the nearest help and sends your position to your contacts only during an SOS or a trip you start. Choose “Always” so it keeps working when the phone is locked.', 'దగ్గరి సహాయం చూపడానికి, SOS లేదా మీరు మొదలుపెట్టిన ప్రయాణంలో మాత్రమే మీ స్థానం పంపడానికి.', 'नज़दीकी मदद दिखाने और सिर्फ़ SOS या आपकी यात्रा में आपकी लोकेशन भेजने के लिए।'), off: tr('Without it, SOS messages say “location unknown”.', 'లేకపోతే SOSలో “స్థానం తెలియదు” అని ఉంటుంది.', 'इसके बिना SOS में “लोकेशन अज्ञात” होगा।'), ask: async () => { const f = await Location.requestForegroundPermissionsAsync(); if (f.granted) await Location.requestBackgroundPermissionsAsync(); return f.granted; } },
    { id: 'mic', icon: 'mic.fill' as const, title: tr('Microphone', 'మైక్రోఫోన్', 'माइक्रोफ़ोन'), why: tr('Hears “Kapadandi”, “Bachao”, “Help me” or your code word in Safe Mode, and records encrypted evidence in an SOS. Audio stays on this phone.', 'సేఫ్ మోడ్‌లో SOS పదాలు వినడానికి, SOSలో సాక్ష్యం రికార్డ్ చేయడానికి.', 'सेफ़ मोड में SOS शब्द सुनने और SOS में सबूत रिकॉर्ड करने के लिए।'), off: tr('Voice SOS and evidence recording won’t work.', 'వాయిస్ SOS, రికార్డింగ్ పనిచేయవు.', 'आवाज़ SOS और रिकॉर्डिंग काम नहीं करेंगे।'), ask: async () => (await requestRecordingPermissionsAsync()).granted && (await listener.requestPermissions()).microphone !== false },
    { id: 'notifications', icon: 'bell.badge.fill' as const, title: tr('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ'), why: tr('“Are you okay?” check-ins, vaccine reminders and arrival-timer alerts.', 'చెక్-ఇన్లు, టీకా గుర్తింపులు, ప్రయాణ టైమర్.', 'चेक-इन, टीका याद और यात्रा टाइमर।'), off: tr('You won’t get check-ins when the app is closed.', 'యాప్ మూసి ఉంటే చెక్-ఇన్లు రావు.', 'ऐप बंद होने पर चेक-इन नहीं आएँगे।'), ask: async () => (await Notifications.requestPermissionsAsync()).granted },
    { id: 'contacts', icon: 'person.2.fill' as const, title: tr('Contacts', 'కాంటాక్టులు', 'संपर्क'), why: tr('Pick trusted people from your phonebook. They stay on this phone.', 'ఫోన్‌బుక్ నుండి నమ్మకమైన వ్యక్తులను ఎంచుకోవడానికి.', 'फ़ोनबुक से भरोसेमंद लोगों को चुनने के लिए।'), off: tr('You can still type numbers.', 'నంబర్లు టైప్ చేయవచ్చు.', 'आप नंबर टाइप कर सकती हैं।'), ask: async () => (await Contacts.requestPermissionsAsync()).granted },
    { id: 'motion', icon: 'figure.fall' as const, title: tr('Motion', 'కదలిక', 'गति'), why: tr('Detects a fall or a hard shake so we can ask “Are you okay?”.', 'పడిపోవడం లేదా గట్టిగా ఊపడం గుర్తించడానికి.', 'गिरने या ज़ोर से हिलाने का पता लगाने के लिए।'), off: tr('Shake and fall triggers won’t work.', 'షేక్, ఫాల్ ట్రిగ్గర్లు పనిచేయవు.', 'शेक और गिरने के ट्रिगर काम नहीं करेंगे।'), ask: async () => (await DeviceMotion.requestPermissionsAsync()).granted },
  ];
  const it = items[k];
  if (!it) return <><T v="title">{tr('All set', 'అంతా సిద్ధం', 'सब तैयार')}</T>{items.map((x) => <ListRow key={x.id} icon={x.icon} title={x.title} sub={results[x.id] ? '✓' : x.off} />)}<Button title={t('next')} onPress={next} /></>;
  const ask = async () => { let ok = false; try { ok = await it.ask(); } catch { ok = false; } setResults((r) => ({ ...r, [it.id]: ok })); setK(k + 1); };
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
      <Button title={tr('Use my current location as Home', 'ప్రస్తుత స్థానాన్ని ఇల్లుగా', 'मौजूदा जगह को घर बनाएँ')} kind="ghost" icon="house.fill" onPress={async () => { const { currentFix } = await import('../src/platform/location'); const f = await currentFix(); set('home', { lat: f.lat, lng: f.lng, label: 'Home' }); }} />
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
    else alert('SMS is not available on this device (simulator).');
  };
  return (
    <>
      {contacts.map((cn, i) => (
        <Card key={cn.id}>
          <Row><Bloom name={cn.name} size={40} hue={(['rose', 'dusk', 'mint', 'sky', 'ember'] as const)[i % 5]} /><View style={{ flex: 1 }}><T w="bold">{i + 1}. {cn.name}</T><T v="small" muted>{cn.phone}{cn.relation ? ` · ${cn.relation}` : ''}</T></View>
            <Pressable onPress={() => test(cn)} accessibilityLabel="Send test message" hitSlop={10}><Icon name="paperplane.fill" /></Pressable>
            <Pressable onPress={() => update((s) => ({ contacts: s.contacts.filter((x) => x.id !== cn.id).map((x, k) => ({ ...x, order: k + 1 })) }))} accessibilityLabel="Remove" hitSlop={10}><Icon name="trash" color="#e5254f" /></Pressable></Row>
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
      <T v="caption" muted>{tr('Order = escalation ladder: contact 1 first, then 2, then 3, then 112. At least 2 recommended.', 'క్రమం: మొదట 1, తర్వాత 2, 3, తర్వాత 112. కనీసం 2 మంచిది.', 'क्रम: पहले 1, फिर 2, 3, फिर 112। कम से कम 2 अच्छे हैं।')}</T>
    </>
  );
}
function ContactsStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const n = useStore((s) => s.contacts.length);
  return <><T v="title">{tr('Trusted contacts', 'నమ్మకమైన వ్యక్తులు', 'भरोसेमंद लोग')}</T><ContactsEditor /><Button title={t('next')} onPress={next} disabled={n === 0} /></>;
}

function AshaStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const a = useStore((s) => s.asha);
  const set = (k: keyof typeof a, v: unknown) => update((s) => ({ asha: { ...s.asha, [k]: v } }));
  return (
    <>
      <T v="title">{tr('ASHA / Anganwadi worker', 'ఆశా / అంగన్‌వాడీ', 'आशा / आंगनवाड़ी')}</T>
      <Field label={tr('Name', 'పేరు', 'नाम')} value={a.name} onChange={(v) => set('name', v)} />
      <Field label={tr('Phone', 'ఫోన్', 'फ़ोन')} value={a.phone} onChange={(v) => set('phone', v)} keyboard="phone-pad" />
      <Row><T style={{ flex: 1 }}>{tr('Share my status with my ASHA (vaccines, danger-sign checks). You can stop any time.', 'నా స్థితిని ఆశాతో పంచుకో (ఎప్పుడైనా ఆపవచ్చు).', 'मेरी स्थिति आशा से साझा करें (कभी भी बंद कर सकती हैं)।')}</T><Switch value={a.share} onValueChange={(v) => set('share', v)} /></Row>
      <Button title={t('next')} onPress={next} />
    </>
  );
}

function ChildrenStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const kids = useStore((s) => s.children);
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  return (
    <>
      <T v="title">{tr('Children', 'పిల్లలు', 'बच्चे')}</T>
      {kids.map((k) => <ListRow key={k.id} icon="figure.child" title={k.name} sub={`${k.dob} · QR tag ${k.qrToken.slice(0, 6)}…`} />)}
      <Field label={tr('Child’s name', 'బిడ్డ పేరు', 'बच्चे का नाम')} value={name} onChange={setName} />
      <Field label={tr('Birth date (YYYY-MM-DD)', 'పుట్టిన తేదీ', 'जन्म तिथि')} value={dob} onChange={setDob} placeholder="2026-08-01" />
      <Button title={tr('Add child + lost-child QR tag', 'బిడ్డను జోడించు + QR', 'बच्चा जोड़ें + QR')} kind="soft" icon="qrcode" onPress={() => { if (name && /^\d{4}-\d\d-\d\d$/.test(dob)) { update((s) => ({ children: [...s.children, { id: uid('k_'), name, dob, qrToken: C.token(12) }] })); setName(''); setDob(''); } }} />
      <T v="caption" muted>{tr('The QR tag holds only a random code — no name or number.', 'QRలో యాదృచ్ఛిక కోడ్ మాత్రమే — పేరు/నంబర్ ఉండదు.', 'QR में सिर्फ़ एक रैंडम कोड — कोई नाम या नंबर नहीं।')}</T>
      <Button title={t('next')} onPress={next} />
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
      <T muted>{tr('On the watch: hold the SOS ring 3 s, silent SOS, “Are you okay?” replies, fake call, Walk Home with heart rate. Bluetooth heart-rate bands come with the Android build.', 'వాచ్‌లో: SOS రింగ్, నిశ్శబ్ద SOS, చెక్-ఇన్, నకిలీ కాల్, హార్ట్ రేట్‌తో నడక.', 'वॉच पर: SOS रिंग, साइलेंट SOS, चेक-इन, नकली कॉल, हृदय गति के साथ पैदल।')}</T>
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
      <T>{tr('In Safe Mode, saying any of these starts the 10-second countdown:', 'సేఫ్ మోడ్‌లో ఇవి చెప్తే 10 సెకన్ల కౌంట్‌డౌన్ మొదలవుతుంది:', 'सेफ़ मोड में इनमें से कुछ भी बोलने पर 10 सेकंड की गिनती शुरू:')}</T>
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
      <TextInput value={val} onChangeText={(v) => setVal(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry autoFocus maxLength={6} accessibilityLabel={title} onSubmitEditing={submit}
        style={{ fontSize: 34, letterSpacing: 14, textAlign: 'center', padding: 16, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: '#ddd' }} />
      {err ? <T color="#e5254f">{err}</T> : null}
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
  return (
    <>
      {DECOYS.map((d) => (
        <Card key={d.id} onPress={() => setSettings({ disguise: d.id })} a11y={d.name}>
          <Row><Icon name={d.icon} size={26} /><View style={{ flex: 1 }}><T w="bold">{d.name}</T><T v="small" muted>{d.how}</T></View>{cur === d.id ? <Icon name="checkmark.circle.fill" color="#12a06a" /> : null}</Row>
        </Card>
      ))}
      <Banner tone="info" text="SOS PIN on any decoy: the decoy opens normally while a silent SOS runs. iOS can't rename the app on the home screen; changing the icon shows a system alert, so pick it now." />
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
  return <Card>{rows.map(([k, label, icon]) => <ListRow key={k} icon={icon as never} title={label} right={<Switch value={tg[k]} onValueChange={(v) => setSettings({ triggers: { ...tg, [k]: v } })} />} />)}</Card>;
}
function TriggersStep({ next }: { next: () => void }) {
  const { tr, t } = useT();
  const sens = useStore((s) => s.settings.sensitivity);
  return (
    <>
      <T v="title">{tr('Emergency triggers', 'అత్యవసర ట్రిగ్గర్లు', 'आपात ट्रिगर')}</T>
      <TriggerToggles />
      <Row>{(['low', 'normal', 'high'] as const).map((s) => <Button key={s} small kind={sens === s ? 'primary' : 'soft'} title={s} onPress={() => setSettings({ sensitivity: s })} />)}</Row>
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
      <T>{tr('A safe, fake SOS in demo mode: watch the steps tick, cancel with your normal PIN, then try the SOS PIN on the decoy.', 'డెమో మోడ్‌లో సురక్షిత నకిలీ SOS: దశలు చూడండి, సాధారణ PINతో రద్దు చేయండి.', 'डेमो मोड में नकली SOS: चरण देखें, सामान्य PIN से रद्द करें।')}</T>
      <Button title={tr('Start drill', 'డ్రిల్ మొదలు', 'अभ्यास शुरू')} icon="play.fill" onPress={() => { setSettings({ demo: true }); trigger('drill'); router.push('/sos'); }} />
      <Button title={useT().t('next')} kind="ghost" onPress={next} />
    </>
  );
}

function DoneStep({ finish }: { finish: () => void }) {
  const { tr } = useT();
  const r = useStore((s) => readinessScore(s));
  return (
    <>
      <Hero g="mint"><T v="title" color="#fff">{tr('You’re protected', 'మీరు రక్షణలో ఉన్నారు', 'आप सुरक्षित हैं')}</T><T color="#d9fff0">{tr('Readiness', 'సన్నద్ధత', 'तैयारी')} {Math.round(r.score * 100)}%</T></Hero>
      {r.items.map((it) => <ListRow key={it.key} icon={it.ok ? 'checkmark.circle.fill' : 'circle.dashed'} tint={it.ok ? '#12a06a' : '#94949c'} title={it.label} />)}
      <Button title={tr('Open MOTHER:001', 'MOTHER:001 తెరువు', 'MOTHER:001 खोलें')} onPress={finish} />
      <T v="caption" muted center>{data.EMERGENCY.police} · {data.EMERGENCY.women} · {data.EMERGENCY.child} · {data.EMERGENCY.ambulance}</T>
    </>
  );
}
