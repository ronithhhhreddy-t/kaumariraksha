// R3: Offline Rights Q&A & One-Tap Helplines (50 curated trilingual pairs, zero internet required).
import { useMemo, useState } from 'react';
import { View, TextInput, Linking } from 'react-native';
import { Stack } from 'expo-router';
import { matchRightsQuestion, data } from '@mother/core';
type RightsCategory = (typeof data.RIGHTS_QA)[number]['category'];
import { Screen, Card, T, Button, Row, Tag } from '../../../src/ui';
import { SpeakButton } from '../../../src/ui/speak-button';
import { useDictation } from '../../../src/sakhi/voice';
import { useDial } from '../../../src/nav/kit';
import { useT, useTheme } from '../../../src/theme';

const CATS: { id: 'all' | RightsCategory; en: string; te: string; hi: string }[] = [
  { id: 'all', en: 'All (50)', te: 'అన్నీ (50)', hi: 'सभी (50)' },
  { id: 'dv_act', en: 'DV Act', te: 'గృహ హింస', hi: 'घरेलू हिंसा' },
  { id: 'maternity_benefit', en: 'Maternity', te: 'ప్రసూతి సెలవు', hi: 'मातृत्व लाभ' },
  { id: 'posh_act', en: 'POSH', te: 'POSH', hi: 'POSH' },
  { id: 'cybercrime', en: 'Cyber', te: 'సైబర్', hi: 'साइबर' },
  { id: 'child_protection', en: 'Child', te: 'పిల్లల రక్షణ', hi: 'बाल सुरक्षा' },
  { id: 'police_aid', en: 'Police', te: 'పోలీస్', hi: 'पुलिस' },
];

export default function OfflineRightsScreen() {
  const { tr, lang } = useT();
  const { c } = useTheme();
  const dial = useDial();
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<'all' | RightsCategory>('all');
  const mic = useDictation(lang, (spoken) => setQuery(spoken));

  const match = useMemo(() => {
    if (!query.trim()) return null;
    return matchRightsQuestion(query, { category: cat === 'all' ? undefined : cat });
  }, [query, cat]);

  const list = useMemo(() => {
    const all = data.RIGHTS_QA;
    return cat === 'all' ? all : all.filter((q) => q.category === cat);
  }, [cat]);

  return (
    <>
      <Stack.Screen options={{ title: tr('Offline Rights Q&A', 'ఆఫ్‌లైన్ హక్కుల Q&A', 'ऑफ़लाइन अधिकार Q&A') }} />
      <Screen>
        {/* One-tap core helplines (R3.2) */}
        <Card>
          <T w="bold">{tr('One-tap Helplines (offline info)', 'ఒక-ట్యాప్ హెల్ప్‌లైన్లు', 'एक-टैप हेल्पलाइन')}</T>
          <Row>
            <Button small kind="accent" icon="phone.fill" title="181" onPress={() => dial('181')} />
            <Button small kind="accent" icon="phone.fill" title="112" onPress={() => dial('112')} />
            <Button small kind="primary" icon="phone.fill" title="1098" onPress={() => dial('1098')} />
            <Button small kind="soft" icon="phone.fill" title="1930" onPress={() => dial('1930')} />
          </Row>
        </Card>

        {/* Search / Ask box */}
        <Card>
          <T w="bold">{tr('Ask a rights question (works offline)', 'హక్కుల గురించి ప్రశ్న అడగండి (ఆఫ్‌లైన్)', 'अधिकारों पर सवाल पूछें (ऑफ़लाइन)')}</T>
          <Row>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={tr('e.g. workplace harassment, పని చేసే చోట వేధింపు...', 'ఉదా: పని చేసే చోట నన్ను ఎవరైనా వేధిస్తే...', 'जैसे: ऑफिस में उत्पीड़न हो तो क्या करूँ?')}
              placeholderTextColor={c.muted}
              style={{ flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.bg, paddingHorizontal: 12, color: c.ink, fontSize: 15 }}
            />
            {mic.available ? (
              <Button
                small
                kind={mic.state === 'listening' ? 'accent' : 'soft'}
                icon={mic.state === 'listening' ? 'stop.fill' : 'mic.fill'}
                title={mic.state === 'listening' ? tr('Stop', 'ఆపండి', 'रोकें') : tr('Speak', 'మాట్లాడండి', 'बोलें')}
                onPress={() => (mic.state === 'listening' ? mic.stop() : mic.start())}
              />
            ) : null}
          </Row>
          {mic.partial ? <T v="caption" muted>{mic.partial}</T> : null}
          {mic.error ? <T v="caption" color={c.accent}>{mic.error}</T> : null}
          <Row style={{ flexWrap: 'wrap' }}>
            {CATS.map((x) => (
              <Button key={x.id} small kind={cat === x.id ? 'primary' : 'soft'} title={x[lang]} onPress={() => setCat(x.id)} />
            ))}
          </Row>
        </Card>

        {/* Offline matcher result */}
        {match ? (
          <Card>
            {match.confident && match.best ? (
              <View style={{ gap: 6 }}>
                <Row>
                  <Tag text={match.best.legalProvision} tone="ok" />
                  <Tag text={`${Math.round(match.confidence * 100)}%`} tone="info" />
                </Row>
                <T w="bold">{match.best.question[lang]}</T>
                <T v="small">{match.best.answer[lang]}</T>
                <T v="caption" muted>{tr(`Verified: ${match.best.verifiedOn}`, `ధృవీకరించబడింది: ${match.best.verifiedOn}`, `सत्यापित: ${match.best.verifiedOn}`)}</T>
                <Row>
                  <SpeakButton text={match.best.answer[lang]} />
                  <Button small kind="soft" title={tr('Source', 'మూలం', 'स्रोत')} onPress={() => Linking.openURL(match.best!.source)} />
                </Row>
                <T v="caption" muted>{match.best.disclaimer[lang]}</T>
              </View>
            ) : (
              <View style={{ gap: 6 }}>
                <Tag text={tr('Low confidence', 'తక్కువ ఖచ్చితత్వం', 'कम विश्वसनीयता')} tone="warn" />
                <T v="small">{match.message[lang]}</T>
                <SpeakButton text={match.message[lang]} />
                {match.related.map((rel) => (
                  <Button key={rel.id} small kind="soft" title={rel.question[lang]} onPress={() => setQuery(rel.question[lang])} />
                ))}
              </View>
            )}
          </Card>
        ) : null}

        {/* Curated offline Q&A browse list */}
        {list.slice(0, 15).map((item) => (
          <Card key={item.id}>
            <Tag text={item.legalProvision} tone="info" />
            <T w="bold">{item.question[lang]}</T>
            <T v="small">{item.answer[lang]}</T>
            <Row>
              <SpeakButton text={item.answer[lang]} />
              <Button small kind="soft" title={tr('Official source', 'అధికారిక మూలం', 'आधिकारिक स्रोत')} onPress={() => Linking.openURL(item.source)} />
            </Row>
          </Card>
        ))}
      </Screen>
    </>
  );
}
