// Demo Mode: on by default. While it is on, 112 / 108 / 181 / 1098 and real contacts are NEVER called or messaged:
// every action goes to her test number or is simulated. Turning it off is a deliberate, confirmed step.
import { useState } from 'react';
import { Alert, TextInput } from 'react-native';
import { Card, T, Row } from '../../../../src/ui';
import { Page, Toggle, Divider, Note, Pill } from '../../../../src/nav/kit';
import { useStore, setSettings } from '../../../../src/state/store';
import { useT, useTheme, radii } from '../../../../src/theme';

export default function Demo() {
  const { tr } = useT();
  const { c } = useTheme();
  const st = useStore((x) => x.settings);
  const [phone, setPhone] = useState(st.demoPhone);
  const toggleDemo = (on: boolean) => {
    if (on) { setSettings({ demo: true }); return; }
    Alert.alert(tr('Turn off demo mode?', 'డెమో మోడ్ ఆపాలా?', 'डेमो मोड बंद करें?'), tr('Real emergency numbers and your real contacts will be called and messaged in an SOS. Only do this on your own phone, for real use.', 'SOSలో నిజమైన అత్యవసర నంబర్లకు, మీ కాంటాక్టులకు కాల్/మెసేజ్ వెళ్తుంది.', 'SOS में असली आपात नंबरों और संपर्कों को कॉल/मैसेज जाएगा।'), [
      { text: tr('Keep demo on', 'డెమో ఉంచు', 'डेमो रखें'), style: 'cancel' },
      { text: tr('Turn off', 'ఆపు', 'बंद करें'), style: 'destructive', onPress: () => setSettings({ demo: false }) },
    ]);
  };
  return (
    <Page title={tr('Demo Mode', 'డెమో మోడ్', 'डेमो मोड')}>
      <Card>
        <Row><T w="bold" style={{ flex: 1 }}>{tr('Status', 'స్థితి', 'स्थिति')}</T><Pill tone={st.demo ? 'warn' : 'ok'} text={st.demo ? tr('DEMO — nothing real is sent', 'డెమో — నిజమైనది ఏదీ పంపదు', 'डेमो — कुछ असली नहीं जाता') : tr('Live — real calls and SMS', 'లైవ్ — నిజమైన కాల్స్', 'लाइव — असली कॉल')} /></Row>
        <Toggle icon="theatermasks.fill" title={tr('Demo mode', 'డెమో మోడ్', 'डेमो मोड')} value={st.demo} onChange={toggleDemo} />
        <Divider />
        <Toggle icon="hare.fill" title={tr('Fast timers', 'వేగవంతమైన టైమర్లు', 'तेज़ टाइमर')} sub={tr('Escalation every 20 s instead of 2 min', '2 నిమిషాలకు బదులు 20 సెకన్లు', '2 मिनट की जगह 20 सेकंड')} value={st.fastDemo} onChange={(v) => setSettings({ fastDemo: v })} disabled={!st.demo} />
        <Divider />
        <Toggle icon="location.fill" title={tr('Simulated location (Visakhapatnam)', 'అనుకరణ స్థానం (విశాఖ)', 'नकली स्थान (विशाखापत्तनम)')} value={st.useDemoLocation} onChange={(v) => setSettings({ useDemoLocation: v })} disabled={!st.demo} />
      </Card>
      <Card>
        <T w="bold">{tr('Test number', 'టెస్ట్ నంబర్', 'टेस्ट नंबर')}</T>
        <TextInput value={phone} onChangeText={setPhone} onEndEditing={() => setSettings({ demoPhone: phone.replace(/[^\d+]/g, '').slice(0, 15) })} keyboardType="phone-pad" placeholder={tr('Your own second phone (optional)', 'మీ సొంత రెండో ఫోన్ (ఐచ్ఛికం)', 'आपका अपना दूसरा फ़ोन (वैकल्पिक)')} placeholderTextColor={c.muted}
          style={{ backgroundColor: c.surface2, borderRadius: radii.md, padding: 12, color: c.ink, fontSize: 16 }} />
        <T v="caption" muted>{tr('Empty = every call and SMS is simulated. Never use someone else’s number.', 'ఖాళీగా ఉంటే అన్నీ అనుకరణ. ఇతరుల నంబర్ వాడవద్దు.', 'खाली = सब नकली। किसी और का नंबर न डालें।')}</T>
      </Card>
      <Note text={tr('Demo data (Sravani, Amma, Ravi, Lakshmi) is invented and uses numbers that are not real Indian mobiles.', 'డెమో డేటా కల్పితం; నంబర్లు నిజమైన మొబైల్ నంబర్లు కావు.', 'डेमो डेटा काल्पनिक है; नंबर असली मोबाइल नहीं हैं।')} />
    </Page>
  );
}
