// Silent SOS: hold 3 s — no sound, no vibration, no screen change. Contacts are alerted in the background.
import { Stack } from 'expo-router';
import { View } from 'react-native';
import { Screen, T, Card, Banner } from '../../../src/ui';
import { HoldToSOS } from '../../../src/ui/sos-accessory';
import { useT } from '../../../src/theme';

export default function Silent() {
  const { t, tr } = useT();
  return (
    <>
      <Stack.Screen options={{ title: t('silentSos'), headerLargeTitle: false }} />
      <Screen>
        <Card style={{ alignItems: 'center', paddingVertical: 36 }}>
          <HoldToSOS size={150} silent label={t('wSilentHold')} />
          <T v="small" muted center>{t('wSilentHold')}</T>
        </Card>
        <Banner tone="info" text={tr('Nothing on screen changes. On iPhone, SMS can’t be sent silently: the server sends it if configured; otherwise the Apple Watch and the SOS sheet keep it ready.', 'స్క్రీన్‌పై ఏదీ మారదు. iPhoneలో SMS నిశ్శబ్దంగా వెళ్లదు: సర్వర్ ఉంటే అది పంపుతుంది.', 'स्क्रीन पर कुछ नहीं बदलता। iPhone चुपचाप SMS नहीं भेज सकता: सर्वर हो तो वह भेजता है।')} />
        <View />
      </Screen>
    </>
  );
}
