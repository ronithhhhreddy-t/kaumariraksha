// Settings. Demo mode is ON by default: 112 / 108 / 181 / 1098 are never dialled; actions go to the test
// number or are simulated. DPDP Act 2023: export your data, erase everything.
import { useState } from 'react';
import { Switch, TextInput, Share, Alert } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { i18n } from '@mother/core';
import { Screen, T, Card, Row, Button, ListRow, Banner, Section } from '../../src/ui';
import { useStore, setSettings, exportData, eraseAll, update } from '../../src/state/store';
import { setUnlocked } from '../../src/state/session';
import { DisguisePicker, TriggerToggles, PinSetup } from '../onboarding';
import { useT, useTheme } from '../../src/theme';
import { pushWatchContext } from '../../src/sos/engine';

export default function Settings() {
  const router = useRouter();
  const { t, tr } = useT();
  const { c } = useTheme();
  const s = useStore((x) => x.settings);
  const [pinMode, setPinMode] = useState(false);
  const input = (v: string, on: (x: string) => void, ph: string) => <TextInput value={v} onChangeText={on} placeholder={ph} placeholderTextColor={c.muted} autoCapitalize="none" style={{ backgroundColor: c.surface2, color: c.ink, borderRadius: 12, padding: 12, fontSize: 16 }} />;
  return (
    <>
      <Stack.Screen options={{ title: t('settings'), headerRight: () => <Button small kind="ghost" title={t('done')} onPress={() => router.back()} /> }} />
      <Screen>
        <Section title={t('wLanguage')}>
          <Row>{i18n.LANGS.map((l) => <Button key={l.code} small kind={s.lang === l.code ? 'primary' : 'soft'} title={l.name} onPress={() => setSettings({ lang: l.code })} />)}</Row>
          <Row>{(['auto', 'light', 'dark'] as const).map((m) => <Button key={m} small kind={s.theme === m ? 'primary' : 'soft'} title={m} onPress={() => setSettings({ theme: m })} />)}</Row>
          <Row>{(['normal', 'large', 'xlarge'] as const).map((m) => <Button key={m} small kind={s.textScale === m ? 'primary' : 'soft'} title={m === 'normal' ? 'A' : m === 'large' ? 'A+' : 'A++'} onPress={() => setSettings({ textScale: m })} />)}</Row>
          <ListRow icon="figure.walk.motion" title={tr('Reduce motion', 'కదలిక తగ్గించు', 'गति कम करें')} right={<Switch value={s.reduceMotion} onValueChange={(v) => setSettings({ reduceMotion: v })} />} />
          <ListRow icon="iphone.radiowaves.left.and.right" title={tr('Vibration-only alerts', 'కంపనం మాత్రమే', 'सिर्फ़ कंपन वाले अलर्ट')} right={<Switch value={s.hapticOnly} onValueChange={(v) => setSettings({ hapticOnly: v })} />} />
          <ListRow icon="speaker.wave.3.fill" title={tr('Loud siren when nothing can be sent', 'ఏమీ పంపలేనప్పుడు సైరన్', 'कुछ न भेज पाने पर तेज़ सायरन')} right={<Switch value={s.siren} onValueChange={(v) => setSettings({ siren: v })} />} />
        </Section>
        <Section title={t('demoMode')}>
          <Card>
            <ListRow icon="theatermasks.fill" title={t('demoMode')} sub={tr('No real emergency number is ever dialled or messaged', 'నిజమైన అత్యవసర నంబర్‌కు కాల్/సందేశం వెళ్లదు', 'कोई असली आपात नंबर नहीं लगेगा')} right={<Switch value={s.demo} onValueChange={(v) => v ? setSettings({ demo: true }) : Alert.alert(tr('Turn off demo mode?', 'డెమో ఆపాలా?', 'डेमो बंद करें?'), tr('Real SMS and calls (including 112) will be used.', 'నిజమైన SMS, కాల్స్ (112 సహా) వాడతాం.', 'असली SMS और कॉल (112 भी) होंगे।'), [{ text: t('cancel') }, { text: 'OK', style: 'destructive', onPress: () => setSettings({ demo: false }) }])} />} />
            <ListRow icon="bolt.fill" title={tr('Fast demo timers (ladder 20 s)', 'వేగవంతమైన డెమో', 'तेज़ डेमो')} right={<Switch value={s.fastDemo} onValueChange={(v) => setSettings({ fastDemo: v })} />} />
            <ListRow icon="location.circle" title={tr('Simulated location in Visakhapatnam', 'విశాఖలో అనుకరణ స్థానం', 'विशाखापत्तनम में नकली लोकेशन')} right={<Switch value={s.useDemoLocation} onValueChange={(v) => setSettings({ useDemoLocation: v })} />} />
            <T v="small" w="semi">{tr('Test number (all demo SMS / calls go here)', 'టెస్ట్ నంబర్', 'टेस्ट नंबर')}</T>
            {input(s.demoPhone, (v) => setSettings({ demoPhone: v.replace(/[^\d+]/g, '') }), '+91…')}
          </Card>
        </Section>
        <Section title={tr('SOS', 'SOS', 'SOS')}>
          <Card>
            <ListRow icon="phone.arrow.up.right" title={tr('Call first', 'ముందు కాల్', 'पहले कॉल')} sub={s.callTarget === '112' ? '112' : tr('Contact 1', 'కాంటాక్ట్ 1', 'संपर्क 1')} right={<Switch value={s.callTarget === '112'} onValueChange={(v) => setSettings({ callTarget: v ? '112' : 'contact1' })} />} />
            <ListRow icon="speaker.wave.3.fill" title={t('wSiren')} sub={tr('Only when nothing can be sent', 'ఏదీ పంపలేనప్పుడు మాత్రమే', 'जब कुछ न भेजा जा सके')} right={<Switch value={s.siren} onValueChange={(v) => setSettings({ siren: v })} />} />
            <ListRow icon="iphone.radiowaves.left.and.right" title={t('wHapticOnly')} right={<Switch value={s.hapticOnly} onValueChange={(v) => setSettings({ hapticOnly: v })} />} />
          </Card>
          <TriggerToggles />
        </Section>
        <Section title={tr('PINs', 'PINలు', 'PIN')}>
          {pinMode ? <PinSetup done={() => { setPinMode(false); pushWatchContext(); }} /> : <Button title={tr('Set / change normal + SOS PIN', 'PINలు మార్చు', 'PIN बदलें')} kind="soft" icon="lock.rotation" onPress={() => setPinMode(true)} />}
        </Section>
        <Section title={tr('Disguise', 'మారువేషం', 'भेस')}>
          <DisguisePicker />
          {s.disguise !== 'none' ? <Button title={tr('Lock now (show the decoy)', 'ఇప్పుడే లాక్', 'अभी लॉक करें')} icon="eye.slash.fill" onPress={() => { setUnlocked(false); router.replace('/disguise'); }} /> : null}
        </Section>
        <Section title={tr('Server (optional)', 'సర్వర్ (ఐచ్ఛికం)', 'सर्वर (वैकल्पिक)')}>
          <Card>
            <T v="small" muted>{tr('Supabase project URL. Without it the app works fully on this phone; with it, contacts get a live-tracking link and escalation runs even if the phone dies.', 'Supabase URL. లేకపోయినా యాప్ పూర్తిగా పనిచేస్తుంది.', 'Supabase URL। इसके बिना भी ऐप पूरा काम करता है।')}</T>
            {input(s.backendUrl, (v) => setSettings({ backendUrl: v.trim() }), 'https://xxxx.supabase.co')}
          </Card>
        </Section>
        <Section title={tr('Your data (DPDP Act 2023)', 'మీ డేటా', 'आपका डेटा')}>
          <Card>
            <ListRow icon="square.and.arrow.up" title={tr('Export my data', 'నా డేటా ఎగుమతి', 'मेरा डेटा निर्यात')} onPress={() => Share.share({ message: JSON.stringify(exportData(), null, 1) })} />
            <ListRow icon="info.circle" title={tr('About, limitations & privacy', 'పరిమితులు, గోప్యత', 'सीमाएँ और निजता')} onPress={() => router.push('/settings/about')} />
            <ListRow icon="arrow.counterclockwise" title={tr('Run onboarding again', 'మళ్లీ సెటప్', 'फिर से सेटअप')} onPress={() => { update((x) => ({ onboarding: { ...x.onboarding, done: false, step: 0, path: null } })); router.replace('/onboarding'); }} />
            <ListRow icon="trash.fill" tint={c.accent} title={tr('Erase everything on this phone', 'అన్నీ తొలగించు', 'सब कुछ मिटाएँ')} onPress={() => Alert.alert(tr('Erase all data?', 'అన్నీ తొలగించాలా?', 'सारा डेटा मिटाएँ?'), tr('Contacts, PINs, vault, recordings and settings are deleted. This cannot be undone.', 'ఇది వెనక్కి తీసుకోలేరు.', 'यह वापस नहीं होगा।'), [{ text: t('cancel') }, { text: 'Erase', style: 'destructive', onPress: async () => { await eraseAll(); router.replace('/onboarding'); } }])} />
          </Card>
        </Section>
        <Banner tone="info" text="MOTHER:001 3.0.0 · iOS build · Android build planned" />
      </Screen>
    </>
  );
}
