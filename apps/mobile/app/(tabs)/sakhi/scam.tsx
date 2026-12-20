// Scam checker (6.5): trained classifier label + explainable red-flag rules + "Call 1930".
// She sees the exact phrases that raised the warning (highlighted in her own text) and, for each red flag,
// why it matters, in her language. Everything runs on this phone; the text is not sent anywhere.
import { useState } from 'react';
import { TextInput, Linking, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { models, highlightScam, scamText } from '@mother/core';
import { Screen, T, Card, Button, Row, Hero } from '../../../src/ui';
import { AskSakhi, useDial } from '../../../src/nav/kit';
import { useT, useTheme } from '../../../src/theme';

export default function Scam() {
  const { text: initial } = useLocalSearchParams<{ text?: string }>();
  const { tr, lang } = useT();
  const dial = useDial();
  const { c } = useTheme();
  const [text, setText] = useState(initial ?? '');
  const [checked, setChecked] = useState(initial ?? '');
  const [r, setR] = useState<ReturnType<typeof models.classifyScam> | null>(initial ? models.classifyScam(initial) : null);
  const g = r ? (r.verdict === 'scam' ? 'rose' : r.verdict === 'likely' ? 'ember' : r.verdict === 'careful' ? 'peach' : 'mint') : 'mint';
  const check = () => { setChecked(text); setR(models.classifyScam(text)); };
  const sure = r ? (r.p >= 0.85 ? tr('High confidence', 'ఎక్కువ నమ్మకం', 'ज़्यादा भरोसा') : r.p >= 0.6 ? tr('Medium confidence', 'మధ్యస్థ నమ్మకం', 'मध्यम भरोसा') : tr('Low confidence', 'తక్కువ నమ్మకం', 'कम भरोसा')) : '';
  return (
    <>
      <Stack.Screen options={{ title: tr('Scam checker', 'మోసం తనిఖీ', 'धोखा जाँच'), headerLargeTitle: false }} />
      <Screen>
        <TextInput value={text} onChangeText={setText} multiline placeholder={tr('Paste the SMS / WhatsApp message, or type what the caller said', 'SMS / వాట్సాప్ సందేశం పేస్ట్ చేయండి, లేదా కాలర్ చెప్పింది టైప్ చేయండి', 'SMS / व्हाट्सऐप संदेश चिपकाएँ, या कॉल करने वाले की बात लिखें')} placeholderTextColor={c.muted}
          accessibilityLabel={tr('Message to check', 'తనిఖీ చేయాల్సిన సందేశం', 'जाँचने वाला संदेश')}
          style={{ minHeight: 120, backgroundColor: c.surface, color: c.ink, borderRadius: 18, padding: 14, fontSize: 16, textAlignVertical: 'top' }} />
        <Button title={tr('Check', 'తనిఖీ', 'जाँचें')} icon="checkmark.shield.fill" onPress={check} disabled={!text.trim()} />
        <T v="caption" muted>{tr('Checked on this phone. The message is not sent anywhere.', 'ఈ ఫోన్‌లోనే తనిఖీ. సందేశం ఎక్కడికీ పంపబడదు.', 'इसी फ़ोन पर जाँच। संदेश कहीं नहीं भेजा जाता।')}</T>
        {r ? (
          <>
            <Hero g={g as never}>
              <T v="h2" color="#fff">{scamText(r.title, lang)}</T>
              <T color="#fff">{scamText(r.advice, lang)}</T>
              <T v="caption" color="#fff">{sure} · {r.source === 'model' ? tr('model + red-flag rules', 'మోడల్ + హెచ్చరిక నియమాలు', 'मॉडल + चेतावनी नियम') : tr('red-flag rules', 'హెచ్చరిక నియమాలు', 'चेतावनी नियम')}</T>
            </Hero>
            {r.phrases.length ? (
              <Card>
                <T w="bold">{tr('What raised the warning', 'హెచ్చరికకు కారణమైన మాటలు', 'चेतावनी किन शब्दों से')}</T>
                <T>{highlightScam(checked, r.phrases).map((p, i) => p.group
                  ? <T key={i} w="bold" color={c.accent} style={{ backgroundColor: c.surface3 }}>{p.text}</T>
                  : <T key={i}>{p.text}</T>)}</T>
              </Card>
            ) : null}
            {r.flags.length ? (
              <Card>
                <T w="bold">{tr('Red flags', 'హెచ్చరిక సంకేతాలు', 'खतरे के संकेत')}</T>
                {r.flags.map((f) => (
                  <View key={f.key} style={{ gap: 2 }}>
                    <T v="small" w="semi">• {f.labelL[lang]} <T v="caption" muted>“{f.words.slice(0, 3).join('”, “')}”</T></T>
                    <T v="small" muted>{f.why[lang]}</T>
                  </View>
                ))}
              </Card>
            ) : null}
            <Row><Button title={tr('Call 1930', '1930కి కాల్', '1930 पर कॉल')} kind="accent" icon="phone.fill" onPress={() => dial('1930')} /><Button title="cybercrime.gov.in" kind="soft" onPress={() => Linking.openURL('https://cybercrime.gov.in')} /></Row>
            <T v="caption" muted>{tr('This is a warning tool, not proof. If you already paid or shared an OTP, call 1930 now: the sooner, the better the chance of stopping the money.', 'ఇది హెచ్చరిక మాత్రమే, రుజువు కాదు. ఇప్పటికే డబ్బు పంపినా, OTP చెప్పినా వెంటనే 1930కి కాల్ చేయండి.', 'यह चेतावनी है, सबूत नहीं। पैसे भेज दिए या OTP बता दिया हो तो अभी 1930 पर कॉल करें।')}</T>
          </>
        ) : null}
        <AskSakhi feature="scam" />
      </Screen>
    </>
  );
}
