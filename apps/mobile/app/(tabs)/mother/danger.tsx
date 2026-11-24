// Danger-sign check (6.6): free text or speech → the 20 MCP-card danger signs. The trained parser and the
// keyword rules are combined (over-warn on purpose). Any sign → red card, Call 108 / 102, nearest 24×7 PHC,
// tell the ASHA. Never a diagnosis.
import { useState } from 'react';
import { TextInput, Linking, View } from 'react-native';
import { Stack } from 'expo-router';
import { models, data } from '@mother/core';
import { Screen, T, Card, Button, Hero, Row, Tag, Banner, Icon } from '../../../src/ui';
import { useStore } from '../../../src/state/store';
import { trigger } from '../../../src/sos/engine';
import { useT, useTheme } from '../../../src/theme';

export default function Danger() {
  const { t, tr, L } = useT();
  const { c } = useTheme();
  const [text, setText] = useState('');
  const [res, setRes] = useState<ReturnType<typeof models.parseDangerSigns> | null>(null);
  const pregnant = useStore((s) => s.medical.pregnant);
  const kids = useStore((s) => s.children.length > 0);
  const demo = useStore((s) => s.settings.demo);
  const asha = useStore((s) => s.asha);
  const check = () => setRes(models.parseDangerSigns(text, { pregnantOrInfant: pregnant || kids }));
  const call = (n: string) => (demo ? alert(`Demo mode: ${n} is never dialled.`) : Linking.openURL(`tel:${n}`));
  return (
    <>
      <Stack.Screen options={{ title: tr('Danger signs', 'ప్రమాద సంకేతాలు', 'खतरे के संकेत'), headerLargeTitle: false }} />
      <Screen>
        <TextInput value={text} onChangeText={setText} multiline placeholder={tr('e.g. bleeding since morning / baby not feeding / రక్తం వస్తోంది', 'ఉదా: రక్తం వస్తోంది / బిడ్డ పాలు తాగడం లేదు', 'जैसे: खून आ रहा है / बच्चा दूध नहीं पी रहा')} placeholderTextColor={c.muted}
          style={{ minHeight: 110, backgroundColor: c.surface, color: c.ink, borderRadius: 18, padding: 14, fontSize: 17, textAlignVertical: 'top' }} accessibilityLabel="Describe the problem" />
        <Button title={tr('Check', 'తనిఖీ', 'जाँचें')} icon="stethoscope" onPress={check} disabled={!text.trim()} />
        {res ? (res.red ? (
          <>
            <Hero g="rose">
              <Row><Icon name="exclamationmark.octagon.fill" color="#fff" /><T v="h2" color="#fff">{t('dangerSign')}</T></Row>
              {res.signs.map((s) => <T key={s.id} color="#fff">• {L(s.text)}</T>)}
            </Hero>
            {res.actions.map((a) => <Row key={a}><Icon name="arrow.right.circle.fill" color={c.accent} size={16} /><T style={{ flex: 1 }}>{a}</T></Row>)}
            <Button title={`${tr('Call', 'కాల్', 'कॉल')} ${res.call}`} kind="accent" icon="phone.fill" onPress={() => call(res.call!)} />
            <Button title={t('medicalSos')} kind="primary" icon="cross.case.fill" onPress={() => trigger('danger-sign', { kind: 'medical' })} />
            {asha.phone ? <Button title={`${tr('Tell ASHA', 'ఆశాకు చెప్పండి', 'आशा को बताएँ')} · ${asha.name}`} kind="soft" icon="person.fill" onPress={() => Linking.openURL(`sms:${asha.phone}&body=${encodeURIComponent(`Danger sign: ${res.signs.map((s) => s.text.en).join('; ')}`)}`)} /> : null}
          </>
        ) : <Card><T>{res.actions[0]}</T></Card>) : null}
        {res ? <Row>{res.signs.map((s) => <Tag key={s.id} text={`${s.id} · ${s.via}`} tone="muted" />)}</Row> : null}
        <Banner tone="info" text={t('notDiagnosis')} />
        <T v="caption" muted>{tr('Source: MCP card (MoHFW / MWCD). Clinical review pending.', 'మూలం: MCP కార్డు. వైద్య సమీక్ష పెండింగ్.', 'स्रोत: MCP कार्ड। चिकित्सा समीक्षा बाकी।')} {(data.DANGER_SIGNS_SOURCE as { verified_on: string }).verified_on}</T>
        <View />
      </Screen>
    </>
  );
}
