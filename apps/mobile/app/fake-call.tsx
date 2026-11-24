// Fake incoming call — an excuse to leave. Rings with vibration; "accept" shows a call timer and plays a voice.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { T, Bloom, Icon, PressScale } from '../src/ui';
import { useStore } from '../src/state/store';
import { playPrompt } from '../src/sos/engine';
import { useT } from '../src/theme';

export default function FakeCall() {
  const router = useRouter();
  const { t, lang } = useT();
  const caller = useStore((s) => s.contacts[0]?.name ?? 'Amma');
  const [accepted, setAccepted] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const iv = setInterval(() => { setNow(Date.now()); if (!accepted) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }, 1200);
    return () => clearInterval(iv);
  }, [accepted]);
  const secs = accepted ? Math.floor((now - accepted) / 1000) : 0;
  return (
    <View style={{ flex: 1, backgroundColor: '#101017', alignItems: 'center', paddingTop: 120, gap: 14 }}>
      <Bloom name={caller} size={96} hue="dusk" />
      <T v="title" color="#fff">{caller}</T>
      <T color="#aaa">{accepted ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : t('wIncomingCall')}</T>
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: 'row', gap: 80, marginBottom: 90 }}>
        <PressScale onPress={() => router.back()} accessibilityLabel="Decline" accessibilityRole="button"><View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: '#ff3b30', alignItems: 'center', justifyContent: 'center' }}><Icon name="phone.down.fill" size={30} color="#fff" /></View></PressScale>
        {!accepted ? <PressScale onPress={() => { setAccepted(Date.now()); playPrompt('sending-location', lang); }} accessibilityLabel="Accept" accessibilityRole="button"><View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: '#34c759', alignItems: 'center', justifyContent: 'center' }}><Icon name="phone.fill" size={30} color="#fff" /></View></PressScale> : null}
      </View>
    </View>
  );
}
