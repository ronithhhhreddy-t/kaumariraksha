// Online Abuse Protection: morphed / intimate images, blackmail, fake profiles, stalking online. What to do now,
// in order: save evidence (encrypted vault), report on the platform, report to the National Cybercrime portal /
// 1930, and draft a complaint. Links go to the vault and complaint drafter that already exist.
import { Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, T, Row, Button } from '../../../../src/ui';
import { Page, Steps, Note, Line, useDial } from '../../../../src/nav/kit';
import { useT } from '../../../../src/theme';

export default function OnlineHarm() {
  const router = useRouter();
  const { tr } = useT();
  const dial = useDial();
  return (
    <Page title={tr('Online Abuse Protection', 'ఆన్‌లైన్ వేధింపుల రక్షణ', 'ऑनलाइन उत्पीड़न सुरक्षा')} intro={tr('It is not your fault. You can get photos taken down and the person punished.', 'ఇది మీ తప్పు కాదు. ఫోటోలు తొలగించవచ్చు, నిందితుడికి శిక్ష పడుతుంది.', 'यह आपकी गलती नहीं है। फ़ोटो हटवाए जा सकते हैं और दोषी को सज़ा मिलती है।')}>
      <Card>
        <T w="bold">{tr('Do this now', 'ఇప్పుడే ఇలా చేయండి', 'अभी यह करें')}</T>
        <Steps items={[
          tr('Do not pay and do not reply to threats — payment only brings more demands.', 'డబ్బు ఇవ్వొద్దు, బెదిరింపులకు జవాబు ఇవ్వొద్దు.', 'पैसे न दें और धमकी का जवाब न दें।'),
          tr('Screenshot the profile, messages, links and dates before anything is deleted.', 'ఏదీ తొలగించేలోపు ప్రొఫైల్, మెసేజ్‌లు, లింకులు స్క్రీన్‌షాట్ తీయండి.', 'कुछ मिटने से पहले प्रोफ़ाइल, मैसेज, लिंक का स्क्रीनशॉट लें।'),
          tr('Report the post / account on the platform (Instagram, WhatsApp, Facebook, X) as non-consensual or impersonation.', 'ప్లాట్‌ఫామ్‌లో పోస్ట్ / అకౌంట్‌ను రిపోర్ట్ చేయండి.', 'प्लेटफ़ॉर्म पर पोस्ट / अकाउंट रिपोर्ट करें।'),
          tr('Report on cybercrime.gov.in or call 1930. Intimate images: choose the women / child category for faster removal.', 'cybercrime.gov.inలో ఫిర్యాదు లేదా 1930కు కాల్.', 'cybercrime.gov.in पर शिकायत करें या 1930 पर कॉल करें।'),
        ]} />
      </Card>
      <Row><Button kind="accent" title={tr('Call 1930', '1930కు కాల్', '1930 पर कॉल')} icon="phone.fill" onPress={() => dial('1930')} style={{ flex: 1 }} /><Button kind="soft" title="cybercrime.gov.in" icon="safari" onPress={() => Linking.openURL('https://cybercrime.gov.in/')} style={{ flex: 1 }} /></Row>
      <Line boxed icon="lock.shield.fill" title={tr('Save evidence in the vault', 'సాక్ష్యం వాల్ట్‌లో సేవ్', 'सबूत वॉल्ट में रखें')} sub={tr('Encrypted, with time and SHA-256 hash', 'ఎన్‌క్రిప్ట్, సమయం, హాష్‌తో', 'एन्क्रिप्टेड, समय और हैश के साथ')} onPress={() => router.navigate('/(tabs)/sakhi/vault', { withAnchor: true })} />
      <Line boxed icon="doc.text.fill" title={tr('Draft a cyber complaint', 'సైబర్ ఫిర్యాదు ముసాయిదా', 'साइबर शिकायत का मसौदा')} onPress={() => router.navigate('/(tabs)/sakhi/complaint?kind=cyber', { withAnchor: true })} />
      <Line boxed icon="sparkles" title={tr('Ask Sakhi what the law says', 'చట్టం ఏమంటుందో సఖిని అడగండి', 'कानून क्या कहता है, सखी से पूछें')} onPress={() => router.navigate('/(tabs)/sakhi', { withAnchor: true })} />
      <Note text={tr('IT Act s.66E / 67 / 67A and BNS s.77–79 cover capturing or sharing intimate images and stalking. Plain-language summaries need lawyer review; free legal aid: 15100.', 'IT చట్టం 66E / 67 / 67A, BNS 77–79 వర్తిస్తాయి. ఉచిత న్యాయ సహాయం: 15100.', 'IT एक्ट 66E / 67 / 67A और BNS 77–79 लागू होते हैं। मुफ़्त कानूनी मदद: 15100।')} />
    </Page>
  );
}
