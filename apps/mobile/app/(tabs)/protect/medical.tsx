// Medical ID for responders: shown in an SOS (and on the Apple Watch card), only to the people she picked.
import { Stack } from 'expo-router';
import { TextInput, Switch, View } from 'react-native';
import { Screen, T, Card, Row, Banner } from '../../../src/ui';
import { useStore, update, type Medical } from '../../../src/state/store';
import { useT, useTheme } from '../../../src/theme';

export default function MedicalScreen() {
  const { t, tr } = useT();
  const { c } = useTheme();
  const m = useStore((s) => s.medical);
  const set = (k: keyof Medical, v: unknown) => update((s) => ({ medical: { ...s.medical, [k]: v } }));
  const f = (k: keyof Medical, label: string) => (
    <View style={{ gap: 4 }}>
      <T v="small" w="semi">{label}</T>
      <TextInput value={String(m[k] ?? '')} onChangeText={(v) => set(k, v)} accessibilityLabel={label} style={{ backgroundColor: c.surface2, color: c.ink, padding: 12, borderRadius: 12, fontSize: 16 }} />
    </View>
  );
  return (
    <>
      <Stack.Screen options={{ title: t('wMedicalCard'), headerLargeTitle: false }} />
      <Screen>
        <Banner tone="info" icon="lock.fill" text={tr('Shared only during an SOS, only with your trusted contacts and responders.', 'SOS సమయంలో మాత్రమే పంచుకుంటాం.', 'सिर्फ़ SOS के दौरान साझा होता है।')} />
        <Card>
          {f('blood', t('wBlood'))}{f('conditions', t('wConditions'))}{f('allergies', t('wAllergies'))}{f('medicines', t('wMedicines'))}{f('access', tr('Accessibility needs', 'ప్రత్యేక అవసరాలు', 'विशेष ज़रूरतें'))}{f('doctor', tr('Doctor / hospital', 'డాక్టర్ / ఆసుపత్రి', 'डॉक्टर / अस्पताल'))}
          <Row><T style={{ flex: 1 }}>{tr('Pregnant', 'గర్భవతి', 'गर्भवती')}</T><Switch value={m.pregnant} onValueChange={(v) => set('pregnant', v)} /></Row>
          {m.pregnant ? f('dueDate', tr('Due date (YYYY-MM-DD)', 'ప్రసవ తేదీ', 'प्रसव तिथि')) : null}
        </Card>
      </Screen>
    </>
  );
}
