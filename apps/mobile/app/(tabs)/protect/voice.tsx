// Voice Safety: the SOS words, her secret code word, sensitivity and what the on-device listener can and cannot
// do. Listening itself runs in Safe Mode (app open or audio session active — an iOS rule).
import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, T, Row, Button } from '../../../src/ui';
import { Page, Toggle, Divider, Note, Pill } from '../../../src/nav/kit';
import { useStore, setSettings, getState } from '../../../src/state/store';
import { onSafeMode, safeModeState, startSafeMode, stopSafeMode } from '../../../src/sos/safemode';
import { listener, voiceSosNative, deviceTools } from '../../../modules/mother-native';
import { useT, useTheme, radii } from '../../../src/theme';
import { IOS } from '../../../src/platform/os';

export default function VoiceSafety() {
  const router = useRouter();
  const { tr } = useT();
  const { c } = useTheme();
  const st = useStore((x) => x.settings);
  const [code, setCode] = useState(st.codeWord);
  const [codeSaved, setCodeSaved] = useState(false);
  const [live, setLive] = useState(safeModeState());
  useEffect(() => onSafeMode(setLive), []);
  const info = listener.info() as { kwsModel?: boolean; builtinClassifier?: boolean };
  const androidInfo = voiceSosNative ? voiceSosNative.info() : null;
  const setTrig = (k: keyof typeof st.triggers, v: boolean) => setSettings({ triggers: { ...getState().settings.triggers, [k]: v } });
  const saveCode = () => {
    const clean = code.trim().slice(0, 80);
    if (clean.length >= 6) {
      setSettings({ codeWord: clean });
      setCodeSaved(true);
      setTimeout(() => setCodeSaved(false), 2000);
    }
  };
  return (
    <Page title={tr('Voice Safety', 'వాయిస్ భద్రత', 'वॉइस सुरक्षा')} intro={tr('Say a help word and the phone starts a 5-second countdown you can stop with your PIN. Your secret sentence starts a silent SOS.', 'సహాయ పదం చెప్తే 5 సెకన్ల కౌంట్‌డౌన్ మొదలవుతుంది, PINతో ఆపవచ్చు. మీ రహస్య వాక్యం నిశ్శబ్ద SOS మొదలుపెడుతుంది.', 'मदद का शब्द बोलें तो 5 सेकंड की उलटी गिनती शुरू होती है, जिसे PIN से रोक सकती हैं। आपका गुप्त वाक्य चुपचाप SOS शुरू करता है।')}>
      <Card>
        <Toggle icon="waveform" title={tr('Voice SOS words', 'వాయిస్ SOS పదాలు', 'वॉइस SOS शब्द')} sub="Kapadandi · Bachao · Help me" value={st.triggers.voice} onChange={(v) => setTrig('voice', v)} />
        <Divider />
        <Toggle icon="text.quote" title={tr('Secret code word', 'రహస్య కోడ్ పదం', 'गुप्त कोड वर्ड')} sub={tr('Sends a SILENT SOS', 'నిశ్శబ్ద SOS పంపుతుంది', 'साइलेंट SOS भेजता है')} value={st.triggers.codeWord} onChange={(v) => setTrig('codeWord', v)} />
        {st.triggers.codeWord ? (
          <View style={{ gap: 8 }}>
            <Row>
              <TextInput value={code} onChangeText={(v) => { setCode(v); setCodeSaved(false); }} onEndEditing={saveCode} placeholder={tr('An everyday sentence', 'రోజువారీ వాక్యం', 'रोज़ का एक वाक्य')}
                placeholderTextColor={c.muted} style={{ flex: 1, backgroundColor: c.surface2, borderRadius: radii.md, padding: 12, color: c.ink, fontSize: 16 }} accessibilityLabel="Code word" />
              <Button small kind={codeSaved ? 'soft' : 'primary'} title={codeSaved ? tr('Saved', 'సేవ్ అయింది', 'सेव हुआ') : tr('Save', 'సేవ్', 'सेव')} disabled={code.trim().length < 6} onPress={saveCode} />
            </Row>
            <T v="caption" muted>{tr('At least 6 letters. Saying it in Voice SOS or to Sakhi triggers a SILENT SOS. Kept only on this phone.', 'కనీసం 6 అక్షరాలు. వాయిస్ SOS లేదా సఖిలో చెప్తే నిశ్శబ్ద SOS పంపుతుంది.', 'कम से कम 6 अक्षर। वॉइस SOS या सखी से बोलने पर साइलेंट SOS भेजता है।')}</T>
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
        <Row><T w="bold" style={{ flex: 1 }}>{tr('On this phone', 'ఈ ఫోన్‌లో', 'इस फ़ोन पर')}</T><Pill tone={live.running ? 'ok' : 'muted'} text={live.running ? tr('Listening', 'వింటోంది', 'सुन रहा है') : tr('Not listening', 'వినడం లేదు', 'नहीं सुन रहा')} /></Row>
        <T v="small" muted>
          {androidInfo
            ? `${tr('Engine', 'ఇంజిన్', 'इंजन')}: ${androidInfo.engine} · ${tr('On-device', 'ఫోన్‌లోనే', 'फ़ोन पर')}: ${androidInfo.onDeviceRecognitionAvailable ? '✓' : '—'}`
            : `${tr('Keyword model', 'కీవర్డ్ మోడల్', 'कीवर्ड मॉडल')}: ${info.kwsModel ? '✓' : '—'} · ${tr('Sound classifier', 'శబ్ద వర్గీకరణ', 'ध्वनि वर्गीकरण')}: ${info.builtinClassifier ? '✓' : '—'}`}
        </T>
        {live.transcript ? <T v="caption" muted>{tr('Last heard', 'చివరిగా విన్నది', 'अंतिम सुना')}: “{live.transcript}”</T> : null}
        {live.error ? <T v="caption" color={c.accent}>{live.error}</T> : null}
        <Row>
          <Button
            title={live.running ? tr('Stop Listening', 'వినడం ఆపండి', 'सुनना रोकें') : tr('Start Offline Voice SOS', 'ఆఫ్‌లైన్ వాయిస్ SOS మొదలుపెట్టండి', 'ऑफ़लाइन वॉइस SOS शुरू करें')}
            kind={live.running ? 'soft' : 'primary'}
            icon={live.running ? 'stop.fill' : 'mic.fill'}
            onPress={() => { if (st.triggers.codeWord) saveCode(); return live.running ? stopSafeMode() : startSafeMode(); }}
            style={{ flex: 1 }}
          />
        </Row>
        {!IOS ? (
          <Button small kind="soft" title={tr('Set Sakhi as Android Default Assistant', 'Android డిఫాల్ట్ అసిస్టెంట్‌గా సఖిని సెట్ చేయండి', 'सखी को Android डिफ़ॉल्ट सहायक बनाएँ')} icon="sparkles" onPress={() => deviceTools.openAssistantSettings()} />
        ) : null}
        <Button small kind="soft" title={tr('Open Safe Mode details', 'సేఫ్ మోడ్ వివరాలు', 'सेफ़ मोड विवरण')} icon="ear.fill" onPress={() => router.navigate('/(tabs)/protect/safe-mode', { withAnchor: true })} />
      </Card>
      <Note text={!IOS ? tr('Uses Android SpeechRecognizer with EXTRA_PREFER_OFFLINE=true (Telugu/Hindi/English). Download the te-IN and hi-IN offline speech packs in Android Settings for full airplane-mode recognition. Listening works while the app is open; the hold button is always the surest trigger.', 'Android SpeechRecognizer (EXTRA_PREFER_OFFLINE=true) ద్వారా తెలుగు/హిందీ/ఇంగ్లీష్ పదాలు వింటుంది. పూర్తి ఆఫ్‌లైన్ కోసం Android సెట్టింగ్స్‌లో te-IN, hi-IN ప్యాక్‌లను డౌన్‌లోడ్ చేయండి.', 'Android SpeechRecognizer (EXTRA_PREFER_OFFLINE=true) से तेलुगु/हिन्दी/अंग्रेज़ी शब्द सुनता है। पूर्ण ऑफ़लाइन उपयोग के लिए Android सेटिंग्स में te-IN और hi-IN पैक डाउनलोड करें।') : tr('Listening works only while the app is open or its audio session is active (iOS rule). Audio is processed on the phone and never uploaded. The keyword model was trained on synthetic voices and can miss words — the hold button is always the surest way.', 'యాప్ తెరిచి ఉన్నప్పుడే వింటుంది (iOS నియమం). ఆడియో ఫోన్‌లోనే ప్రాసెస్ అవుతుంది. కీవర్డ్ మోడల్ కొన్ని పదాలను మిస్ కావచ్చు — నొక్కి ఉంచే బటన్ అత్యంత నమ్మకమైనది.', 'सुनना सिर्फ़ ऐप खुला होने पर काम करता है (iOS नियम)। आवाज़ फ़ोन पर ही प्रोसेस होती है। कीवर्ड मॉडल शब्द चूक सकता है — दबाने वाला बटन सबसे भरोसेमंद है।')} />
    </Page>
  );
}
