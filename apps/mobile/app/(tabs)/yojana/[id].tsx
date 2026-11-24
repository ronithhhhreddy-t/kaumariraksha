// Scheme detail: benefits, document checklist (ticks saved on the phone), how to apply, official link,
// verification status with date and source — and the reason when it is not verified.
import { useState } from 'react';
import { Linking } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { data } from '@mother/core';
import { Screen, T, Card, Row, Tag, Button, ListRow, Banner } from '../../../src/ui';
import { useT, useTheme } from '../../../src/theme';

type S = { id: string; name: { en: string; te: string; hi: string }; short: { en: string; te: string; hi: string }; benefits: string[]; documents?: string[]; apply?: string[]; link: string; verified?: boolean | string; verified_on?: string | null; sources?: string[]; source?: string; unverified?: string[]; reason?: string; status?: string };
export default function SchemeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tr, L } = useT();
  const { c } = useTheme();
  const s = ([...(data.SCHEMES as unknown as S[]), ...(data.EXTRA_SCHEMES as unknown as S[])]).find((x) => x.id === id);
  const [have, setHave] = useState<Record<string, boolean>>({});
  if (!s) return <Screen><T>Not found</T></Screen>;
  return (
    <>
      <Stack.Screen options={{ title: L(s.name), headerLargeTitle: false }} />
      <Screen>
        <Row>{s.verified === true ? <Tag text={`verified ${s.verified_on ?? ''}`} tone="ok" icon="checkmark.seal.fill" /> : s.verified === 'partial' ? <Tag text={`partly verified ${s.verified_on ?? ''}`} tone="warn" /> : <Tag text="unverified" tone="bad" />}{s.status && s.status !== 'active' ? <Tag text={s.status} tone="bad" /> : null}</Row>
        {s.reason ? <Banner tone="warn" text={s.reason} /> : null}
        {s.unverified?.length ? <Banner tone="warn" text={`Not yet confirmed: ${s.unverified.join('; ')}`} /> : null}
        <T muted>{L(s.short)}</T>
        <Card><T w="bold">{tr('Benefits', 'ప్రయోజనాలు', 'लाभ')}</T>{s.benefits.map((b) => <T key={b} v="small">• {b}</T>)}</Card>
        {s.documents?.length ? <Card><T w="bold">{tr('Documents', 'పత్రాలు', 'दस्तावेज़')}</T>{s.documents.map((d) => <ListRow key={d} icon={have[d] ? 'checkmark.square.fill' : 'square'} tint={have[d] ? c.success : c.muted} title={d} onPress={() => setHave({ ...have, [d]: !have[d] })} />)}</Card> : null}
        {s.apply?.length ? <Card><T w="bold">{tr('How to apply', 'ఎలా దరఖాస్తు చేయాలి', 'आवेदन कैसे करें')}</T>{s.apply.map((a, i) => <T key={a} v="small">{i + 1}. {a}</T>)}</Card> : null}
        <Button title={tr('Open the official page', 'అధికారిక పేజీ', 'आधिकारिक पेज')} icon="safari" onPress={() => Linking.openURL(s.link)} />
        <T v="caption" muted>{(s.sources ?? [s.source]).filter(Boolean).join('\n')}</T>
      </Screen>
    </>
  );
}
