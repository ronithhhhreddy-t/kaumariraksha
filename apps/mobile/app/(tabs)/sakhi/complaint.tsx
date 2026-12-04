// Complaint drafter: a template the user fills and reviews. Marked "Draft — check before submitting".
import { useState } from 'react';
import { TextInput, Share } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Screen, T, Card, Button, Row, Banner } from '../../../src/ui';
import { useStore } from '../../../src/state/store';
import { useT, useTheme } from '../../../src/theme';

const TO: Record<string, string> = { police: 'The Station House Officer, ____ Police Station', posh: 'The Presiding Officer, Internal Committee (POSH Act 2013, s.9), ____', dv: 'The Protection Officer, ____ District (PWDVA 2005, s.12)', cyber: 'National Cyber Crime Reporting Portal (cybercrime.gov.in) / 1930', ncw: 'National Commission for Women' };
export default function Complaint() {
  const { kind: k0, what: what0 } = useLocalSearchParams<{ kind?: string; what?: string }>();
  const { tr } = useT();
  const { c } = useTheme();
  const name = useStore((s) => s.profile.name);
  const phone = useStore((s) => s.profile.phone);
  const [kind, setKind] = useState(k0 ?? 'police');
  const [what, setWhat] = useState(what0 ?? '');
  const [when, setWhen] = useState('');
  const [where, setWhere] = useState('');
  const [who, setWho] = useState('');
  const draft = `DRAFT — check before submitting\n\nTo: ${TO[kind]}\nFrom: ${name || '____'}, phone ${phone || '____'}\nDate: ${new Date().toLocaleDateString('en-IN')}\n\nSubject: Complaint regarding ${kind === 'posh' ? 'sexual harassment at the workplace' : kind === 'dv' ? 'domestic violence' : kind === 'cyber' ? 'cyber crime' : 'an offence against me'}\n\n1. What happened: ${what || '____'}\n2. When: ${when || '____'}\n3. Where: ${where || '____'}\n4. Person(s) involved: ${who || '____'}\n5. Evidence: listed in my MOTHER:001 dossier (SHA-256 hashes attached).\n\nI request you to register my complaint${kind === 'police' ? ' (a Zero FIR can be registered at any police station, BNSS s.173)' : ''} and take action under the law.\n\nSignature: ________`;
  const field = (label: string, v: string, set: (s: string) => void) => <TextInput value={v} onChangeText={set} placeholder={label} placeholderTextColor={c.muted} multiline style={{ backgroundColor: c.surface2, color: c.ink, borderRadius: 12, padding: 12, fontSize: 16 }} />;
  return (
    <>
      <Stack.Screen options={{ title: tr('Complaint drafter', 'ఫిర్యాదు డ్రాఫ్ట్', 'शिकायत ड्राफ़्ट'), headerLargeTitle: false }} />
      <Screen>
        <Row style={{ flexWrap: 'wrap' }}>{Object.keys(TO).map((x) => <Button key={x} small kind={kind === x ? 'primary' : 'soft'} title={x.toUpperCase()} onPress={() => setKind(x)} />)}</Row>
        <Card>{field(tr('What happened', 'ఏం జరిగింది', 'क्या हुआ'), what, setWhat)}{field(tr('When', 'ఎప్పుడు', 'कब'), when, setWhen)}{field(tr('Where', 'ఎక్కడ', 'कहाँ'), where, setWhere)}{field(tr('Who', 'ఎవరు', 'कौन'), who, setWho)}</Card>
        <Card><T v="small" style={{ fontFamily: 'Menlo' }}>{draft}</T></Card>
        <Button title={tr('Share draft', 'డ్రాఫ్ట్ షేర్', 'ड्राफ़्ट साझा करें')} icon="square.and.arrow.up" onPress={() => Share.share({ message: draft })} />
        <Banner tone="warn" text={tr('Draft only. Free legal aid: 15100 (NALSA). Legal review pending.', 'డ్రాఫ్ట్ మాత్రమే. ఉచిత న్యాయ సహాయం: 15100.', 'सिर्फ़ ड्राफ़्ट। मुफ़्त कानूनी सहायता: 15100।')} />
      </Screen>
    </>
  );
}
