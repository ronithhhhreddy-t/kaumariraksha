// Manasu weekly check-in. Not a screening tool. A high score or a "yes" to the self-harm question shows
// Tele-MANAS 14416 and offers to tell the first trusted contact.
import { useState } from 'react';
import { Linking } from 'react-native';
import { Stack } from 'expo-router';
import { data } from '@mother/core';
import { Screen, T, Card, Button, Row, Hero, Banner } from '../../../src/ui';
import { useStore, update } from '../../../src/state/store';
import { useT } from '../../../src/theme';

type Q = { id: string; crisis?: boolean; text: { en: string; te: string; hi: string } };
export default function Manasu() {
  const { tr, L } = useT();
  const first = useStore((s) => s.contacts[0]);
  const [ans, setAns] = useState<Record<string, number>>({});
  const qs = data.MANASU_QUESTIONS as Q[];
  const opts = data.MANASU_OPTIONS as { v: number; label: { en: string; te: string; hi: string } }[];
  const done = qs.every((q) => ans[q.id] != null);
  const score = Object.values(ans).reduce((a, b) => a + b, 0);
  const crisis = qs.some((q) => q.crisis && (ans[q.id] ?? 0) > 0);
  const high = score >= 12 || crisis;
  return (
    <>
      <Stack.Screen options={{ title: 'Manasu', headerLargeTitle: false }} />
      <Screen>
        {qs.map((q, i) => (
          <Card key={q.id}>
            <T w="semi">{i + 1}. {L(q.text)}</T>
            <Row style={{ flexWrap: 'wrap' }}>{opts.map((o) => <Button key={o.v} small kind={ans[q.id] === o.v ? 'primary' : 'soft'} title={L(o.label)} onPress={() => setAns({ ...ans, [q.id]: o.v })} />)}</Row>
          </Card>
        ))}
        {done ? (high ? (
          <Hero g="violet">
            <T v="h2" color="#fff">{tr('Please talk to someone today', 'ఈ రోజే ఎవరితోనైనా మాట్లాడండి', 'आज ही किसी से बात करें')}</T>
            <T color="#eee">{tr('You don’t have to carry this alone. Tele-MANAS is free and confidential, 24×7.', 'మీరు ఒంటరిగా భరించాల్సిన అవసరం లేదు. టెలీ-మనస్ ఉచితం, 24×7.', 'आपको यह अकेले नहीं सहना है। टेली-मानस मुफ़्त और गोपनीय है, 24×7।')}</T>
            <Button title="Call Tele-MANAS 14416" kind="primary" icon="phone.fill" onPress={() => Linking.openURL('tel:14416')} />
            {first ? <Button title={`${tr('Message', 'సందేశం', 'संदेश')} ${first.name}`} kind="soft" onPress={() => Linking.openURL(`sms:${first.phone}&body=${encodeURIComponent('I am not feeling okay. Can you call me?')}`)} /> : null}
          </Hero>
        ) : <Card><T>{tr('Thank you for checking in. Small steps — rest, food, talking to someone — help.', 'చెక్-ఇన్ చేసినందుకు ధన్యవాదాలు.', 'जाँच के लिए धन्यवाद।')}</T></Card>) : null}
        {done ? <Button title={tr('Save (only “follow-up suggested” is ever shared)', 'సేవ్', 'सहेजें')} kind="ghost" onPress={() => update((s) => ({ manasu: [...s.manasu, { at: Date.now(), score, crisis }] }))} /> : null}
        <Banner tone="info" text={tr('Not a screening or diagnostic tool. Written for this app; professional review pending.', 'ఇది స్క్రీనింగ్ సాధనం కాదు.', 'यह जाँच या निदान उपकरण नहीं है।')} />
      </Screen>
    </>
  );
}
