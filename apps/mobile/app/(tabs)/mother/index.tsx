// Mother: pregnancy week, children and vaccines (ring calendar), danger-sign check, Manasu, ASHA.
import { View, Linking } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { data } from '@mother/core';
import { Screen, T, Card, Hero, Row, Icon, RingCalendar, BigNumber, Tag, Button, Section, ListRow, Banner } from '../../../src/ui';
import { useStore } from '../../../src/state/store';
import { pregnancyWeek } from '../../../src/sos/engine';
import { useT, useTheme } from '../../../src/theme';

type Visit = { id: string; label: { en: string; te: string; hi: string }; doses: string[] };
export default function Mother() {
  const router = useRouter();
  const { t, tr, L } = useT();
  const { c } = useTheme();
  const medical = useStore((s) => s.medical);
  const kids = useStore((s) => s.children);
  const given = useStore((s) => s.vaccineGiven);
  const asha = useStore((s) => s.asha);
  const week = pregnancyWeek(medical.dueDate);
  return (
    <>
      <Stack.Screen options={{ title: t('tabMother') }} />
      <Screen>
        <Hero g="mint" onPress={() => router.push('/(tabs)/mother/danger')}>
          <Row><Icon name="exclamationmark.triangle.fill" color="#fff" /><T v="h2" color="#fff">{tr('Check danger signs', 'ప్రమాద సంకేతాలు తనిఖీ', 'खतरे के संकेत जाँचें')}</T></Row>
          <T color="#d9fff0">{tr('Type or say what is happening — e.g. “baby is not drinking milk since morning”.', 'ఏం జరుగుతోందో టైప్ చేయండి లేదా చెప్పండి.', 'क्या हो रहा है लिखें या बोलें।')}</T>
        </Hero>
        {medical.pregnant ? (
          <Card>
            <Row><View style={{ flex: 1 }}><T v="caption" muted>{tr('Pregnancy', 'గర్భం', 'गर्भावस्था')}</T>{week ? <BigNumber value={week} suffix={` / 40 ${tr('weeks', 'వారాలు', 'सप्ताह')}`} size="title" /> : <T>{tr('Add your due date in Medical ID', 'వైద్య IDలో ప్రసవ తేదీ ఇవ్వండి', 'मेडिकल ID में प्रसव तिथि डालें')}</T>}</View><Icon name="figure.and.child.holdinghands" size={34} color={c.success} /></Row>
            <T v="small" muted>{tr('Free check-up on the 9th of every month (PMSMA). Free delivery and transport: call 102 (JSSK).', 'ప్రతి నెల 9న ఉచిత పరీక్ష (PMSMA). ఉచిత ప్రసవం, రవాణా: 102.', 'हर महीने 9 तारीख को मुफ़्त जाँच (PMSMA)। मुफ़्त प्रसव और वाहन: 102।')}</T>
          </Card>
        ) : null}
        <Section title={tr('Vaccines', 'టీకాలు', 'टीके')} action={tr('Schedule', 'షెడ్యూల్', 'शेड्यूल')} onAction={() => router.push('/(tabs)/mother/vaccines')}>
          {kids.length ? kids.map((k) => {
            const st = (data.vaccineStatus(k, given) as { visit: Visit; status: string; days: number; done: boolean }[]);
            const next = st.find((v) => !v.done);
            return (
              <Card key={k.id} onPress={() => router.push('/(tabs)/mother/vaccines')}>
                <Row>
                  <RingCalendar size={92} items={st.map((v) => ({ done: v.done, due: v.status === 'due', overdue: v.status === 'overdue' }))} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <T w="bold">{k.name}</T>
                    {next ? <><T v="small">{t('wNextVaccine')}: {L(next.visit.label)}</T><Tag text={next.days < 0 ? `${-next.days} ${tr('days late', 'రోజులు ఆలస్యం', 'दिन देर')}` : `${tr('in', 'లో', 'में')} ${next.days} ${tr('days', 'రోజులు', 'दिन')}`} tone={next.status === 'overdue' ? 'bad' : next.status === 'due' ? 'warn' : 'info'} /></> : <Tag text="All done" tone="ok" />}
                  </View>
                </Row>
              </Card>
            );
          }) : <Card><T muted>{tr('Add a child in Settings → Setup to track vaccines.', 'టీకాల కోసం బిడ్డను జోడించండి.', 'टीकों के लिए बच्चा जोड़ें।')}</T></Card>}
        </Section>
        <Section title={tr('Wellbeing', 'మనసు', 'मन')}>
          <Card>
            <ListRow icon="heart.circle.fill" title={tr('Manasu weekly check-in', 'మనసు వారపు చెక్-ఇన్', 'मनसु साप्ताहिक जाँच')} sub={tr('7 questions · not a screening tool', '7 ప్రశ్నలు · స్క్రీనింగ్ కాదు', '7 प्रश्न · जाँच उपकरण नहीं')} onPress={() => router.push('/(tabs)/mother/manasu')} />
            <ListRow icon="phone.fill" tint={c.info} title="Tele-MANAS 14416" sub={tr('Free mental-health support, 24×7', 'ఉచిత మానసిక సహాయం', 'मुफ़्त मानसिक स्वास्थ्य सहायता')} onPress={() => Linking.openURL('tel:14416')} />
          </Card>
        </Section>
        <Section title="ASHA">
          <Card>
            {asha.name ? <ListRow icon="person.crop.circle.badge.checkmark" title={asha.name} sub={`${asha.phone}${asha.share ? ' · status shared' : ''}`} onPress={() => asha.phone && Linking.openURL(`tel:${asha.phone}`)} /> : <T muted>{tr('Add your ASHA worker in Settings.', 'సెట్టింగ్స్‌లో ఆశా వర్కర్‌ను జోడించండి.', 'सेटिंग्स में आशा कार्यकर्ता जोड़ें।')}</T>}
          </Card>
        </Section>
        <Banner tone="info" text={t('notDiagnosis')} />
      </Screen>
    </>
  );
}
