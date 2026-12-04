import { Linking } from 'react-native';
import { Stack } from 'expo-router';
import { data } from '@mother/core';
import { Screen, Card, ListRow, Banner } from '../../../src/ui';
import { useStore } from '../../../src/state/store';
import { useT } from '../../../src/theme';

type H = { number: string; name: { en: string; te: string; hi: string }; purpose: { en: string; te: string; hi: string } };
export default function Helplines() {
  const { L, tr, t } = useT();
  const demo = useStore((s) => s.settings.demo);
  return (
    <>
      <Stack.Screen options={{ title: tr('Helplines', 'హెల్ప్‌లైన్లు', 'हेल्पलाइन'), headerLargeTitle: false }} />
      <Screen>
        {demo ? <Banner text={t('demoBanner')} tone="warn" /> : null}
        <Card>{(data.HELPLINES as H[]).map((h) => <ListRow key={h.number} icon="phone.fill" title={`${h.number} · ${L(h.name)}`} sub={L(h.purpose)} onPress={() => (demo ? alert(tr(`Demo mode: ${h.number} is not dialled.`, `డెమో మోడ్: ${h.number}కి కాల్ వెళ్లదు.`, `डेमो मोड: ${h.number} पर कॉल नहीं जाती।`)) : Linking.openURL(`tel:${h.number}`))} />)}</Card>
      </Screen>
    </>
  );
}
