// Walk With Me + arrival timer ("dead man's switch", zero-signal layer 1): check in by ETA + 10 min
// (20 s in fast demo) or your contacts are alerted. The timer keeps running across app restarts.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, Stack } from 'expo-router';
import { startArrival, tickArrival, checkInArrival, remainingMs } from '@mother/core';
import { Screen, T, Card, Button, Row, Ring, Hero, BigNumber, Banner } from '../../../src/ui';
import { useStore, update, getState } from '../../../src/state/store';
import { trigger } from '../../../src/sos/engine';
import { useT, useTheme } from '../../../src/theme';
import { watch } from '../../../modules/mother-native';

let iv: ReturnType<typeof setInterval> | null = null;
export function ensureArrivalTicking() {
  if (iv) return;
  iv = setInterval(() => {
    const s = getState();
    if (!s.arrival || s.arrival.status !== 'running') { if (iv) clearInterval(iv); iv = null; return; }
    const r = tickArrival(s.arrival, Date.now(), s.settings.demo && s.settings.fastDemo);
    if (r.timer !== s.arrival) update(() => ({ arrival: r.timer }), { now: true });
    if (r.action === 'alert') trigger('arrival-timer', { origin: 'system' });
  }, 1000);
}

export default function Walk() {
  const { t, tr } = useT();
  const { c } = useTheme();
  const params = useLocalSearchParams<{ mode?: string }>();
  const arrival = useStore((s) => s.arrival);
  const fast = useStore((s) => s.settings.demo && s.settings.fastDemo);
  const [now, setNow] = useState(Date.now());
  const [mins, setMins] = useState(15);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); ensureArrivalTicking(); return () => clearInterval(i); }, []);
  const running = arrival?.status === 'running';
  const left = arrival ? remainingMs(arrival, now) : 0;
  const total = arrival ? arrival.endsAt - arrival.startedAt : 1;
  return (
    <>
      <Stack.Screen options={{ title: params.mode === 'arrival' ? tr('Arrival timer', 'చేరిక టైమర్', 'पहुँच टाइमर') : t('walkWithMe'), headerLargeTitle: false }} />
      <Screen>
        {fast ? <Banner tone="warn" text={tr('Fast demo: 1 minute of ETA = 6 seconds; grace 20 s.', 'ఫాస్ట్ డెమో: 1 నిమిషం = 6 సెకన్లు.', 'फ़ास्ट डेमो: 1 मिनट = 6 सेकंड।')} /> : null}
        {running ? (
          <Hero g="plum">
            <Row style={{ justifyContent: 'space-between' }}>
              <View><T color="#f6d6e6">{tr('Arrive by', 'చేరాల్సిన సమయం', 'पहुँचने का समय')}</T><BigNumber value={Math.ceil(left / 1000 / (fast ? 6 : 60))} suffix=" min" color="#fff" /></View>
              <Ring value={left / total} size={90} color="#fff" track="rgba(255,255,255,0.25)"><T v="h2" color="#fff">{Math.ceil(left / 1000)}s</T></Ring>
            </Row>
            <T color="#f6d6e6">{tr('If you don’t check in, your contacts get your location.', 'చెక్-ఇన్ చేయకపోతే మీ వాళ్లకు స్థానం వెళ్తుంది.', 'चेक-इन न करने पर आपके अपनों को लोकेशन जाएगी।')}</T>
            <Button title={tr('I\'ve arrived safely', 'సురక్షితంగా చేరాను', 'सुरक्षित पहुँच गई')} kind="primary" onPress={() => update((s) => ({ arrival: s.arrival ? checkInArrival(s.arrival, Date.now()) : null }), { now: true })} />
            <Button title={t('cancel')} kind="soft" onPress={() => update(() => ({ arrival: null }))} />
          </Hero>
        ) : (
          <Card>
            <T v="h2">{tr('How long until you reach?', 'చేరడానికి ఎంత సమయం?', 'पहुँचने में कितना समय?')}</T>
            <Row style={{ flexWrap: 'wrap' }}>{[5, 10, 15, 20, 30, 45, 60].map((m) => <Button key={m} small kind={mins === m ? 'primary' : 'soft'} title={`${m} min`} onPress={() => setMins(m)} />)}</Row>
            <Button title={t('start')} icon="figure.walk" onPress={() => { update(() => ({ arrival: startArrival(mins, 'Home', Date.now(), fast) }), { now: true }); ensureArrivalTicking(); watch.send({ type: 'walk.start', id: String(Date.now()) }); }} />
          </Card>
        )}
        {arrival && arrival.status !== 'running' ? <T muted center>{arrival.status === 'arrived' ? tr('Checked in — safe.', 'చెక్-ఇన్ అయింది — సురక్షితం.', 'चेक-इन हो गया — सुरक्षित।') : arrival.status === 'alerted' ? tr('Contacts were alerted.', 'మీ వాళ్లకు సమాచారం వెళ్ళింది.', 'आपके अपनों को सूचना गई।') : ''}</T> : null}
        <Card><T w="bold">{tr('On Apple Watch', 'ఆపిల్ వాచ్‌లో', 'ऐपल वॉच पर')}</T><T v="small" muted>{tr('Start “Walk Home” on the watch for live heart rate and fall detection during the walk.', 'నడక సమయంలో హార్ట్ రేట్, పడిపోవడం గుర్తింపు కోసం వాచ్‌లో “Walk Home” మొదలుపెట్టండి.', 'चलते समय हृदय गति और गिरने की पहचान के लिए वॉच पर “Walk Home” शुरू करें।')}</T></Card>
        <View style={{ height: 1, backgroundColor: c.line }} />
      </Screen>
    </>
  );
}
