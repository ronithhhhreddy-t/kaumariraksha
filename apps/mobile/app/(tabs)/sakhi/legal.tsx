// Legal library: plain-language summaries with act + section + official source and verification status.
import { useState } from 'react';
import { Linking } from 'react-native';
import { Stack } from 'expo-router';
import { data } from '@mother/core';
import { Screen, T, Card, Tag, Row, Banner } from '../../../src/ui';
import { useT } from '../../../src/theme';

type K = { id: string; act: string; sec: string; title: string; text: string; action: string; verified: boolean | string; source: string };
export default function Legal() {
  const { tr, t } = useT();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <Stack.Screen options={{ title: tr('Legal library', 'చట్టాల లైబ్రరీ', 'कानून लाइब्रेरी'), headerLargeTitle: false }} />
      <Screen>
        <Banner tone="warn" text={`${t('notLegalAdvice')} · ${t('needsReview')}`} />
        {(data.KB as unknown as K[]).map((k) => (
          <Card key={k.id} onPress={() => setOpen(open === k.id ? null : k.id)}>
            <Row><Tag text={`${k.act} ${k.sec}`} tone="info" />{k.verified === true ? <Tag text="checked on India Code" tone="ok" /> : k.verified === 'partial' ? <Tag text="partly checked" tone="warn" /> : <Tag text="not yet checked" tone="muted" />}</Row>
            <T w="bold">{k.title}</T>
            {open === k.id ? <><T v="small">{k.text}</T><T v="small" w="semi">{k.action}</T>{k.source?.startsWith('http') ? <T v="caption" color="#2f7bff" onPress={() => Linking.openURL(k.source)}>{k.source}</T> : null}</> : null}
          </Card>
        ))}
      </Screen>
    </>
  );
}
