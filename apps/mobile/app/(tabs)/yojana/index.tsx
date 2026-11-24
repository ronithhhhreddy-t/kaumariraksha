// Yojana: answer a few questions → schemes you are eligible for / may be eligible for, with the official
// link and verification status on every card. Rules from packages/core (tested), works offline.
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { data } from '@mother/core';
import { Screen, T, Card, Row, Tag, Button, Section, Icon } from '../../../src/ui';
import { useT, useTheme } from '../../../src/theme';
import { create } from '../../../src/state/answers';

type LT = { en: string; te: string; hi: string };
type Q = { id: string; q: LT; type: 'yn' | 'choice'; options?: [string, LT][] };
export default function Yojana() {
  const router = useRouter();
  const { tr, L } = useT();
  const { c } = useTheme();
  const [a, setA] = useState<Record<string, string>>(create());
  const qs = data.QUESTIONS as Q[];
  const set = (k: string, v: string) => { const n = { ...a, [k]: v }; setA(n); create(n); };
  const results = useMemo(() => [...(data.evaluate(a) as { scheme: { id: string; name: LT; short: LT; level: string; verified?: boolean | string }; status: string; reasons: string[] }[]), ...(data.evaluateExtra(a) as never[])], [a]);
  const groups = { eligible: results.filter((r) => r.status === 'eligible'), maybe: results.filter((r) => r.status === 'maybe') };
  return (
    <>
      <Stack.Screen options={{ title: tr('Yojana', 'యోజన', 'योजना') }} />
      <Screen>
        <Card>
          <T w="bold">{tr('Tell us a little', 'కొంచెం చెప్పండి', 'थोड़ा बताइए')}</T>
          {qs.map((q) => (
            <View key={q.id} style={{ gap: 6, paddingVertical: 4 }}>
              <T v="small">{L(q.q)}</T>
              <Row style={{ flexWrap: 'wrap' }}>
                {(q.type === 'yn' ? [['yes', { en: 'Yes', te: 'అవును', hi: 'हाँ' }], ['no', { en: 'No', te: 'కాదు', hi: 'नहीं' }]] as [string, LT][] : q.options!).map(([v, label]) => <Button key={v} small kind={a[q.id] === v ? 'primary' : 'soft'} title={L(label)} onPress={() => set(q.id, v)} />)}
              </Row>
            </View>
          ))}
        </Card>
        {(['eligible', 'maybe'] as const).map((g) => groups[g].length ? (
          <Section key={g} title={g === 'eligible' ? tr('You are likely eligible', 'మీకు అర్హత ఉండవచ్చు', 'आप पात्र हो सकती हैं') : tr('Check — you may be eligible', 'తనిఖీ చేయండి', 'जाँचें — शायद पात्र')}>
            {groups[g].map(({ scheme, reasons }) => (
              <Card key={scheme.id} onPress={() => router.push({ pathname: '/(tabs)/yojana/[id]', params: { id: scheme.id } })}>
                <Row><Tag text={scheme.level} tone="muted" />{scheme.verified === true ? <Tag text="verified" tone="ok" icon="checkmark.seal.fill" /> : scheme.verified === 'partial' ? <Tag text="partly verified" tone="warn" /> : <Tag text="unverified" tone="bad" />}</Row>
                <T w="bold">{L(scheme.name)}</T>
                <T v="small" muted>{L(scheme.short)}</T>
                {reasons[0] ? <T v="caption" color={c.ink2}>{reasons[0]}</T> : null}
              </Card>
            ))}
          </Section>
        ) : null)}
        <T v="caption" muted>{tr('Amounts and rules change. Always confirm on the official page before applying.', 'మొత్తాలు, నియమాలు మారుతాయి. అధికారిక పేజీలో నిర్ధారించండి.', 'राशि और नियम बदलते हैं। आवेदन से पहले आधिकारिक पेज पर पुष्टि करें।')} {String(data.LAST_REVIEWED)}</T>
        <Icon name="building.columns" color={c.muted} />
      </Screen>
    </>
  );
}
