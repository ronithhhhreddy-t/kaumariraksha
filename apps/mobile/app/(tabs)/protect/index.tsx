// Protect tab home = Safety Shield: every protection capability with its REAL current state (permissions read from iOS, network,
// server sync, Safe Mode, watch). Nothing is shown green unless it actually works right now.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as Network from 'expo-network';
import { getRecordingPermissionsAsync } from 'expo-audio';
import { Card, T, Row, Ring } from '../../../src/ui';
import { HoldToSOS } from '../../../src/ui/sos-accessory';
import { Rise } from '../../../src/ui/motion';
import { Page, Line, Pill, Divider } from '../../../src/nav/kit';
import { NavGroupCard } from '../../../src/nav/nav-list';
import { NAV } from '../../../src/nav/config';
import { useStore } from '../../../src/state/store';
import { readinessScore } from '../../../src/sos/engine';
import { safeModeState } from '../../../src/sos/safemode';
import { syncIndicator } from '../../../src/platform/sync';
import { watch } from '../../../modules/mother-native';
import { useT, useTheme } from '../../../src/theme';

type Perm = 'granted' | 'denied' | 'undetermined' | '…';
export default function ShieldStatus() {
  const router = useRouter();
  const { tr } = useT();
  const { c } = useTheme();
  const s = useStore((x) => x);
  const ready = readinessScore(s);
  const [perm, setPerm] = useState<{ loc: Perm; notif: Perm; mic: Perm }>({ loc: '…', notif: '…', mic: '…' });
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => {
    (async () => {
      const [l, n, m] = await Promise.all([Location.getForegroundPermissionsAsync(), Notifications.getPermissionsAsync(), getRecordingPermissionsAsync()]).catch(() => [null, null, null]);
      setPerm({ loc: (l?.status as Perm) ?? 'undetermined', notif: (n?.status as Perm) ?? 'undetermined', mic: (m?.status as Perm) ?? 'undetermined' });
      const net = await Network.getNetworkStateAsync().catch(() => null);
      setOnline(net ? Boolean(net.isConnected && net.isInternetReachable !== false) : null);
    })();
  }, []);
  const p = (v: Perm) => (v === 'granted' ? <Pill tone="ok" text={tr('Allowed', 'అనుమతి ఉంది', 'अनुमति है')} /> : v === 'denied' ? <Pill tone="bad" text={tr('Blocked', 'నిరోధించబడింది', 'बंद')} /> : <Pill tone="muted" text={v === '…' ? '…' : tr('Not asked', 'అడగలేదు', 'नहीं पूछा')} />);
  const sync = syncIndicator(Boolean(online));
  const w = watch.state();
  const sm = safeModeState();
  return (
    <Page title={tr('Safety Shield', 'సేఫ్టీ షీల్డ్', 'सेफ़्टी शील्ड')} intro={tr('What protects you right now — checked live on this phone.', 'ఇప్పుడు మిమ్మల్ని ఏవి రక్షిస్తున్నాయో — ఈ ఫోన్‌లో ఇప్పుడే తనిఖీ.', 'अभी आपकी सुरक्षा क्या कर रहा है — इसी फ़ोन पर अभी जाँचा गया।')}>
      <Rise i={0}><View style={{ backgroundColor: c.darkCard, borderRadius: 28, padding: 22, gap: 14, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', right: -40, top: -40, width: 170, height: 170, borderRadius: 85, borderWidth: 18, borderColor: 'rgba(255,255,255,0.05)' }} />
        <View style={{ position: 'absolute', right: -10, top: -10, width: 110, height: 110, borderRadius: 55, borderWidth: 12, borderColor: 'rgba(255,255,255,0.05)' }} />
        <Row>
          <Ring value={ready.score} size={68} color="#ffb8d4" track="rgba(255,255,255,0.12)"><T w="bold" color="#fff">{Math.round(ready.score * 100)}</T></Ring>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="h2" color="#fff">{tr('Readiness', 'సిద్ధత', 'तैयारी')}</T>
            <T v="small" color="rgba(255,255,255,0.65)">{ready.items.filter((i) => !i.ok).map((i) => tr(i.label, i.te, i.hi)).join(' · ') || tr('Everything is set up', 'అన్నీ సిద్ధం', 'सब तैयार')}</T>
          </View>
          <HoldToSOS size={64} />
        </Row>
      </View></Rise>
      <Rise i={1}><Card>
        <Line icon="person.2.fill" title={tr('Trusted contacts', 'నమ్మకమైన కాంటాక్టులు', 'भरोसेमंद संपर्क')} sub={s.contacts.map((x) => x.name).join(', ') || tr('None yet', 'ఇంకా లేరు', 'अभी कोई नहीं')} right={<Pill tone={s.contacts.length ? 'ok' : 'bad'} text={String(s.contacts.length)} />} onPress={() => router.navigate('/(tabs)/protect/contacts', { withAnchor: true })} />
        <Divider />
        <Line icon="key.fill" title={tr('Normal + SOS PIN', 'సాధారణ + SOS PIN', 'सामान्य + SOS PIN')} right={<Pill tone={s.pins.real && s.pins.duress ? 'ok' : 'warn'} text={s.pins.real && s.pins.duress ? tr('Set', 'సెట్', 'सेट') : tr('Missing', 'లేదు', 'नहीं')} />} />
        <Divider />
        <Line icon="location.fill" title={tr('Location', 'లొకేషన్', 'लोकेशन')} sub={s.settings.demo && s.settings.useDemoLocation ? tr('Demo: simulated Visakhapatnam position', 'డెమో: అనుకరణ స్థానం', 'डेमो: नकली स्थान') : undefined} right={p(perm.loc)} />
        <Divider />
        <Line icon="bell.fill" title={tr('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ')} right={p(perm.notif)} />
        <Divider />
        <Line icon="mic.fill" title={tr('Microphone', 'మైక్', 'माइक')} right={p(perm.mic)} />
      </Card></Rise>
      <Rise i={2}><Card>
        <Line icon="ear.fill" title={tr('Safe Mode listening', 'సేఫ్ మోడ్', 'सेफ़ मोड')} sub={tr('Only while the app is open', 'యాప్ తెరిచి ఉన్నప్పుడే', 'सिर्फ़ ऐप खुला होने पर')} right={<Pill tone={sm.running ? 'ok' : 'muted'} text={sm.running ? tr('Listening', 'వింటోంది', 'सुन रहा है') : tr('Off', 'ఆఫ్', 'बंद')} />} onPress={() => router.navigate('/(tabs)/protect/safe-mode', { withAnchor: true })} />
        <Divider />
        <Line icon="wifi" title={tr('Network', 'నెట్‌వర్క్', 'नेटवर्क')} sub={tr('SOS by SMS works without data', 'డేటా లేకుండా SMS SOS పనిచేస్తుంది', 'बिना डेटा SMS SOS चलता है')} right={<Pill tone={online ? 'ok' : online === false ? 'warn' : 'muted'} text={online ? tr('Online', 'ఆన్‌లైన్', 'ऑनलाइन') : online === false ? tr('Offline', 'ఆఫ్‌లైన్', 'ऑफ़लाइन') : '…'} />} />
        <Divider />
        <Line icon="arrow.triangle.2.circlepath" title={tr('Server sync', 'సర్వర్ సింక్', 'सर्वर सिंक')} sub={sync.text} right={<Pill tone={sync.level === 'ok' ? 'ok' : sync.level === 'off' ? 'muted' : 'warn'} text={{ ok: 'Live', off: 'Off', pending: 'Pending', retrying: 'Retrying', offline: 'Waiting' }[sync.level]} />} onPress={() => router.navigate('/(tabs)/protect/offline', { withAnchor: true })} />
        <Divider />
        <Line icon="applewatch" title="Apple Watch" right={<Pill tone={w.reachable ? 'ok' : w.paired ? 'warn' : 'muted'} text={w.reachable ? tr('Connected', 'కనెక్ట్', 'जुड़ा') : w.paired ? tr('Not reachable', 'అందుబాటులో లేదు', 'पहुँच में नहीं') : tr('None', 'లేదు', 'नहीं')} />} onPress={() => router.navigate('/(tabs)/protect/watch', { withAnchor: true })} />
      </Card></Rise>
      {s.settings.demo ? <Card style={{ backgroundColor: c.warningSoft, borderColor: 'transparent' }}><T v="small" color={c.ink}>{tr('Demo mode is on: emergency numbers and real contacts are never called or messaged.', 'డెమో మోడ్ ఆన్‌లో ఉంది: అత్యవసర నంబర్లకు, మీ కాంటాక్టులకు కాల్/మెసేజ్ వెళ్లదు.', 'डेमो मोड चालू है: आपात नंबरों और संपर्कों को कॉल/मैसेज नहीं जाता।')}</T></Card> : null}
      <Rise i={3}><NavGroupCard group={{ ...NAV.find((g) => g.id === 'emergency')!, title: { en: 'Emergency tools', te: 'అత్యవసర సాధనాలు', hi: 'आपात साधन' } }} /></Rise>
      <Rise i={4}><NavGroupCard group={NAV.find((g) => g.id === 'private')!} /></Rise>
    </Page>
  );
}
