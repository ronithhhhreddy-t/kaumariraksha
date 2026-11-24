// Scam checker (6.5): trained classifier label + explainable red-flag rules + "Call 1930".
import { useState } from 'react';
import { TextInput, Linking } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { models } from '@mother/core';
import { Screen, T, Card, Button, Tag, Row, Hero } from '../../../src/ui';
import { useT, useTheme } from '../../../src/theme';

export default function Scam() {
  const { text: initial } = useLocalSearchParams<{ text?: string }>();
  const { tr } = useT();
  const { c } = useTheme();
  const [text, setText] = useState(initial ?? '');
  const [r, setR] = useState<ReturnType<typeof models.classifyScam> | null>(initial ? models.classifyScam(initial) : null);
  const g = r ? (r.verdict === 'scam' ? 'rose' : r.verdict === 'likely' ? 'ember' : r.verdict === 'careful' ? 'peach' : 'mint') : 'mint';
  return (
    <>
      <Stack.Screen options={{ title: tr('Scam checker', 'మోసం తనిఖీ', 'धोखा जाँच'), headerLargeTitle: false }} />
      <Screen>
        <TextInput value={text} onChangeText={setText} multiline placeholder={tr('Paste the SMS / WhatsApp message, or type what the caller said', 'SMS / వాట్సాప్ సందేశం పేస్ట్ చేయండి', 'SMS / व्हाट्सऐप संदेश चिपकाएँ')} placeholderTextColor={c.muted}
          style={{ minHeight: 120, backgroundColor: c.surface, color: c.ink, borderRadius: 18, padding: 14, fontSize: 16, textAlignVertical: 'top' }} />
        <Button title={tr('Check', 'తనిఖీ', 'जाँचें')} icon="checkmark.shield.fill" onPress={() => setR(models.classifyScam(text))} disabled={!text.trim()} />
        {r ? (
          <>
            <Hero g={g as never}><T v="h2" color="#fff">{r.title}</T><T color="#fff">{r.advice}</T><Tag text={`${r.label} · ${Math.round(r.p * 100)}% · ${r.source}`} tone="muted" /></Hero>
            {r.flags.length ? <Card><T w="bold">{tr('Red flags', 'హెచ్చరిక సంకేతాలు', 'खतरे के संकेत')}</T>{r.flags.map((f) => <T key={f.key} v="small">• {f.label} <T v="caption" muted>({f.words.slice(0, 3).join(', ')})</T></T>)}</Card> : null}
            <Row><Button title="Call 1930" kind="accent" icon="phone.fill" onPress={() => Linking.openURL('tel:1930')} /><Button title="cybercrime.gov.in" kind="soft" onPress={() => Linking.openURL('https://cybercrime.gov.in')} /></Row>
          </>
        ) : null}
      </Screen>
    </>
  );
}
