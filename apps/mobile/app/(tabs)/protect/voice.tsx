// Voice Safety: the SOS words, her secret code word, sensitivity and what the on-device listener can and cannot
// do. Listening itself runs in Safe Mode (app open or audio session active — an iOS rule).
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, T, Row, Button } from '../../../src/ui';
import { Page, Toggle, Divider, Note, Pill } from '../../../src/nav/kit';
import { useStore, setSettings, getState } from '../../../src/state/store';
import { safeModeState } from '../../../src/sos/safemode';
import { listener } from '../../../modules/mother-native';
import { useT, useTheme, radii } from '../../../src/theme';
import { IOS } from '../../../src/platform/os';

export default function VoiceSafety() {
  const router = useRouter();
  const { tr } = useT();
  const { c } = useTheme();
  const st = useStore((x) => x.settings);
  const [code, setCode] = useState(st.codeWord);
  const info = listener.info() as { kwsModel?: boolean; builtinClassifier?: boolean };
  const setTrig = (k: keyof typeof st.triggers, v: boolean) => setSettings({ triggers: { ...getState().settings.triggers, [k]: v } });
  return (
    <Page title={tr('Voice Safety', 'వాయిస్ భద్రత', 'वॉइस सुरक्षा')} intro={tr('Say a help word or your secret sentence — the phone starts a 10-second countdown you can cancel.', 'సహాయ పదం లేదా మీ రహస్య వాక్యం చెప్పండి — రద్దు చేయగల 10 సెకన్ల కౌంట్‌డౌన్ మొదలవుతుంది.', 'मदद का शब्द या अपना गुप्त वाक्य बोलें — 10 सेकंड की उलटी गिनती शुरू होती है, जिसे आप रद्द कर सकती हैं।')}>
      <Card>
        <Toggle icon="waveform" title={tr('Voice SOS words', 'వాయిస్ SOS పదాలు', 'वॉइस SOS शब्द')} sub="Kapadandi · Bachao · Help me" value={st.triggers.voice} onChange={(v) => setTrig('voice', v)} />
        <Divider />
        <Toggle icon="text.quote" title={tr('Secret code word', 'రహస్య కోడ్ పదం', 'गुप्त कोड वर्ड')} sub={tr('Sends a SILENT SOS', 'నిశ్శబ్ద SOS పంపుతుంది', 'साइलेंट SOS भेजता है')} value={st.triggers.codeWord} onChange={(v) => setTrig('codeWord', v)} />
        {st.triggers.codeWord ? (
          <View style={{ gap: 8 }}>
            <TextInput value={code} onChangeText={setCode} onEndEditing={() => code.trim().length >= 6 && setSettings({ codeWord: code.trim().slice(0, 80) })} placeholder={tr('An everyday sentence', 'రోజువారీ వాక్యం', 'रोज़ का एक वाक्य')}
              placeholderTextColor={c.muted} style={{ backgroundColor: c.surface2, borderRadius: radii.md, padding: 12, color: c.ink, fontSize: 16 }} accessibilityLabel="Code word" />
            <T v="caption" muted>{tr('At least 6 letters. Kept only on this phone.', 'కనీసం 6 అక్షరాలు. ఈ ఫోన్‌లోనే ఉంటుంది.', 'कम से कम 6 अक्षर। सिर्फ़ इसी फ़ोन पर।')}</T>
          </View>
        ) : null}
      </Card>
      <Card>
        <T w="bold">{tr('Sensitivity', 'సున్నితత్వం', 'संवेदनशीलता')}</T>
        <Row>{(['low', 'normal', 'high'] as const).map((k) => (
          <Button key={k} small kind={st.sensitivity === k ? 'primary' : 'soft'} title={{ low: tr('Fewer false alarms', 'తక్కువ పొరపాట్లు', 'कम झूठे अलार्म'), normal: tr('Balanced', 'సమతుల్యం', 'संतुलित'), high: tr('Catch more', 'ఎక్కువ పట్టుకో', 'ज़्यादा पकड़े') }[k]} onPress={() => setSettings({ sensitivity: k })} style={{ flex: 1 }} />
        ))}</Row>
      </Card>
      <Card>
        <Row><T w="bold" style={{ flex: 1 }}>{tr('On this phone', 'ఈ ఫోన్‌లో', 'इस फ़ोन पर')}</T><Pill tone={safeModeState().running ? 'ok' : 'muted'} text={safeModeState().running ? tr('Listening', 'వింటోంది', 'सुन रहा है') : tr('Not listening', 'వినడం లేదు', 'नहीं सुन रहा')} /></Row>
        <T v="small" muted>{tr('Keyword model', 'కీవర్డ్ మోడల్', 'कीवर्ड मॉडल')}: {info.kwsModel ? '✓' : '—'} · {tr('Sound classifier', 'శబ్ద వర్గీకరణ', 'ध्वनि वर्गीकरण')}: {info.builtinClassifier ? '✓' : '—'}</T>
        <Button title={tr('Open Safe Mode to start listening', 'వినడం మొదలుపెట్టడానికి సేఫ్ మోడ్', 'सुनना शुरू करने के लिए सेफ़ मोड')} icon="ear.fill" onPress={() => router.navigate('/(tabs)/protect/safe-mode', { withAnchor: true })} />
      </Card>
      <Note text={!IOS ? tr('Voice SOS and the code word need on-device speech models that are only built for iPhone so far. On this phone, use the hold button, shake, or the silent SOS PIN.', 'వాయిస్ SOS, కోడ్ వర్డ్ ఇప్పటికి iPhoneలో మాత్రమే. ఈ ఫోన్‌లో బటన్, ఊపడం లేదా SOS PIN వాడండి.', 'वॉइस SOS और कोड वर्ड अभी सिर्फ़ iPhone पर हैं। इस फ़ोन पर बटन, हिलाना या SOS PIN इस्तेमाल करें।') : tr('Listening works only while the app is open or its audio session is active (iOS rule). Audio is processed on the phone and never uploaded. The keyword model was trained on synthetic voices and can miss words — the hold button is always the surest way.', 'యాప్ తెరిచి ఉన్నప్పుడే వింటుంది (iOS నియమం). ఆడియో ఫోన్‌లోనే ప్రాసెస్ అవుతుంది. కీవర్డ్ మోడల్ కొన్ని పదాలను మిస్ కావచ్చు — నొక్కి ఉంచే బటన్ అత్యంత నమ్మకమైనది.', 'सुनना सिर्फ़ ऐप खुला होने पर काम करता है (iOS नियम)। आवाज़ फ़ोन पर ही प्रोसेस होती है। कीवर्ड मॉडल शब्द चूक सकता है — दबाने वाला बटन सबसे भरोसेमंद है।')} />
    </Page>
  );
}
