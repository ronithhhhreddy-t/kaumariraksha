// Safety Triggers: every way an SOS can start, with its real on/off state. Automatic triggers always get the
// cancellable countdown (5 s for spoken words, 10 s for the rest); presses start at once.
import { Card, Button, T } from '../../../src/ui';
import { Page, Toggle, Divider, Note } from '../../../src/nav/kit';
import { useStore, setSettings, getState } from '../../../src/state/store';
import { useT } from '../../../src/theme';
import { IOS } from '../../../src/platform/os';
import { powerButtonHelper, voiceSosNative } from '../../../modules/mother-native';

export default function Triggers() {
  const { tr } = useT();
  const st = useStore((x) => x.settings);
  const set = (k: keyof typeof st.triggers) => (v: boolean) => setSettings({ triggers: { ...getState().settings.triggers, [k]: v } });
  return (
    <Page title={tr('Safety Triggers', 'భద్రత ట్రిగ్గర్లు', 'सुरक्षा ट्रिगर')} intro={tr('Spoken words start a 5-second countdown, the other automatic triggers 10 seconds. Cancelling needs your PIN.', 'మాటలతో మొదలైతే 5 సెకన్ల కౌంట్‌డౌన్, మిగతా ఆటోమేటిక్ ట్రిగ్గర్లకు 10 సెకన్లు. రద్దుకు PIN కావాలి.', 'बोले गए शब्दों पर 5 सेकंड की उलटी गिनती, बाकी स्वचालित ट्रिगर पर 10 सेकंड। रद्द करने को PIN चाहिए।')}>
      <Card>
        <Toggle icon="hand.tap.fill" title={tr('Hold SOS for 3 s, or tap it 5 times', 'SOS 3 సెకన్లు నొక్కి ఉంచండి, లేదా 5 సార్లు ట్యాప్ చేయండి', 'SOS 3 सेकंड दबाएँ, या 5 बार टैप करें')} sub={tr('Starts at once', 'వెంటనే మొదలవుతుంది', 'तुरंत शुरू')} value={st.triggers.hold} onChange={set('hold')} />
        <Divider />
        <Toggle icon="waveform" title={tr('Voice SOS words', 'వాయిస్ SOS పదాలు', 'वॉइस SOS शब्द')} sub={tr('While Safe Mode listens (te/hi/en)', 'సేఫ్ మోడ్ వింటున్నప్పుడు', 'सेफ़ मोड सुनते समय')} value={st.triggers.voice} onChange={set('voice')} />
        <Divider />
        <Toggle icon="text.quote" title={tr('Secret code word', 'రహస్య కోడ్ పదం', 'गुप्त कोड वर्ड')} sub={tr('Silent SOS', 'నిశ్శబ్ద SOS', 'साइलेंट SOS')} value={st.triggers.codeWord} onChange={set('codeWord')} />
        <Divider />
        <Toggle icon="iphone.radiowaves.left.and.right" title={tr('Shake 3 times', '3 సార్లు ఊపండి', '3 बार हिलाएँ')} value={st.triggers.shake} onChange={set('shake')} />
        <Divider />
        <Toggle icon="figure.fall" title={tr('Fall detection', 'పడిపోవడం గుర్తింపు', 'गिरने की पहचान')} sub={tr('Asks “Are you okay?” first', 'ముందు “బాగున్నారా?” అని అడుగుతుంది', 'पहले “ठीक हैं?” पूछता है')} value={st.triggers.fall} onChange={set('fall')} />
        <Divider />
        {IOS ? (<>
          <Toggle icon="ear.fill" title={tr('Sound detection (Safe Mode)', 'శబ్ద గుర్తింపు', 'आवाज़ पहचान')} sub={tr('TV and speaker sounds are filtered', 'టీవీ శబ్దాలు ఫిల్టర్', 'टीवी की आवाज़ छाँटी जाती है')} value={st.triggers.safeMode} onChange={set('safeMode')} />
          <Divider />
        </>) : null}
        <Toggle icon="timer" title={tr('Missed arrival timer', 'చేరిక టైమర్ మిస్', 'पहुँच टाइमर चूका')} value={st.triggers.arrival} onChange={set('arrival')} />
        <Divider />
        {IOS ? (<>
          <Toggle icon="applewatch" title={tr('Apple Watch / wearable', 'ఆపిల్ వాచ్', 'ऐपल वॉच')} value={st.triggers.wearable} onChange={set('wearable')} />
          <Divider />
        </>) : null}
        <Toggle icon="sparkles" title={tr('Festival mode', 'పండుగ మోడ్', 'त्योहार मोड')} sub={tr('Crackers alone never count', 'బాణసంచా మాత్రమే లెక్కకు రాదు', 'सिर्फ़ पटाखे नहीं गिने जाते')} value={st.festivalMode} onChange={(v) => setSettings({ festivalMode: v })} />
      </Card>
      <Card>
        <T w="bold">{tr('5× Power-Button Emergency SOS', '5× పవర్ బటన్ అత్యవసర SOS', '5× पावर बटन आपातकालीन SOS')}</T>
        {IOS ? <T v="small" muted>{powerButtonHelper.status().recommendedAction}</T> : (<>
          <Toggle icon="power" title={tr('Press the power button 5 times', 'పవర్ బటన్‌ను 5 సార్లు నొక్కండి', 'पावर बटन 5 बार दबाएँ')} sub={tr('5-second countdown, also with the screen off', '5 సెకన్ల కౌంట్‌డౌన్, స్క్రీన్ ఆఫ్‌లో కూడా', '5 सेकंड की गिनती, स्क्रीन बंद होने पर भी')} value={Boolean(st.triggers.power)} onChange={set('power')} />
          <T v="small" muted>{tr('Your phone may have its own 5-press Emergency SOS, which can call 112 by itself. Turn that off in the phone’s settings first, otherwise the phone’s own one starts instead of, or together with, this one.', 'మీ ఫోన్‌లో సొంత 5-ప్రెస్ ఎమర్జెన్సీ SOS ఉండవచ్చు; అది తానే 112 కి కాల్ చేయవచ్చు. ముందు ఫోన్ సెట్టింగ్స్‌లో దాన్ని ఆపండి, లేకపోతే దీని బదులు అదే మొదలవుతుంది.', 'आपके फ़ोन में अपना 5-बार वाला इमरजेंसी SOS हो सकता है, जो ख़ुद 112 पर कॉल कर सकता है। पहले फ़ोन की सेटिंग में उसे बंद करें, वरना इसकी जगह वही शुरू होगा।')}</T>
        </>)}
        {!IOS ? (
          <Button small kind="soft" title={tr('Open Android Emergency SOS Settings', 'Android అత్యవసర SOS సెట్టింగ్‌లు తెరవండి', 'Android आपातकालीन SOS सेटिंग्स खोलें')} onPress={() => powerButtonHelper.openSettings()} />
        ) : null}
        {voiceSosNative ? (
          <T v="caption" muted>{tr(
            'Android offline voice engine ready (SpeechRecognizer EXTRA_PREFER_OFFLINE; Vosk/Sherpa-ONNX pluggable interface).',
            'Android ఆఫ్‌లైన్ వాయిస్ ఇంజిన్ సిద్ధంగా ఉంది.',
            'Android ऑफ़लाइन वॉइस इंजन तैयार है।',
          )}</T>
        ) : null}
      </Card>
      <Note text={tr('Shake and fall use the motion sensor while the app is open. The hold button works even with every other trigger off.', 'ఊపడం, పడిపోవడం యాప్ తెరిచి ఉన్నప్పుడు పనిచేస్తాయి. మిగతావి ఆఫ్ అయినా నొక్కే బటన్ పనిచేస్తుంది.', 'हिलाना और गिरना ऐप खुला होने पर काम करते हैं। बाकी सब बंद हों तो भी दबाने वाला बटन चलता है।')} />
    </Page>
  );
}
