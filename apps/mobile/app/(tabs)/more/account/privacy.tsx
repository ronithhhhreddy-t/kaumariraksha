// Privacy & Security: what is kept, where, and the controls — PINs, disguise, Sakhi history, export and erase
// (the same functions as Settings, not a second copy). Everything is on this phone, AES-256-GCM encrypted.
import { Share } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, T } from '../../../../src/ui';
import { Page, Line, Pill, Toggle, Divider, Note } from '../../../../src/nav/kit';
import { useStore, update, exportData } from '../../../../src/state/store';
import { useT } from '../../../../src/theme';

export default function Privacy() {
  const router = useRouter();
  const { tr } = useT();
  const s = useStore((x) => ({ pins: x.pins, disguise: x.settings.disguise, sakhi: x.sakhi, vault: x.vault.length, contacts: x.contacts.length, history: x.history.length }));
  return (
    <Page title={tr('Privacy & Permissions', 'గోప్యత & అనుమతులు', 'गोपनीयता और अनुमतियाँ')} intro={tr('Everything stays on this phone, encrypted. No ads, no analytics, no AI in the cloud.', 'అన్నీ ఈ ఫోన్‌లోనే, ఎన్‌క్రిప్ట్ చేసి. ప్రకటనలు లేవు, క్లౌడ్ AI లేదు.', 'सब इसी फ़ोन पर, एन्क्रिप्टेड। कोई विज्ञापन नहीं, क्लाउड AI नहीं।')}>
      <Card>
        <Line icon="key.fill" title={tr('Normal PIN + SOS (duress) PIN', 'సాధారణ + SOS PIN', 'सामान्य + SOS PIN')} sub={tr('Stored only as a salted hash', 'హాష్‌గా మాత్రమే', 'सिर्फ़ हैश के रूप में')} right={<Pill tone={s.pins.real && s.pins.duress ? 'ok' : 'warn'} text={s.pins.real && s.pins.duress ? tr('Set', 'సెట్', 'सेट') : tr('Set them', 'సెట్ చేయండి', 'सेट करें')} />} onPress={() => router.push('/settings')} />
        <Divider />
        <Line icon="theatermasks.fill" title={tr('Disguise', 'మారువేషం', 'भेस')} sub={tr('The app opens as a calculator or another decoy', 'యాప్ కాలిక్యులేటర్‌లా తెరుచుకుంటుంది', 'ऐप कैलकुलेटर जैसा खुलता है')} right={<Pill tone={s.disguise !== 'none' ? 'ok' : 'muted'} text={s.disguise !== 'none' ? s.disguise : tr('Off', 'ఆఫ్', 'बंद')} />} onPress={() => router.push('/settings')} />
        <Divider />
        <Line icon="hand.raised.fill" title={tr('App permissions', 'యాప్ అనుమతులు', 'ऐप अनुमतियाँ')} sub={tr('Location, microphone, notifications — what each is used for', 'లొకేషన్, మైక్, నోటిఫికేషన్లు — ఎందుకు', 'लोकेशन, माइक, सूचनाएँ — किसलिए')} onPress={() => router.navigate('/(tabs)/more/account/permissions', { withAnchor: true })} />
      </Card>
      <Card>
        <Toggle icon="bubble.left.and.bubble.right.fill" title={tr('Save Sakhi conversations', 'సఖి సంభాషణలు సేవ్', 'सखी की बातचीत सेव')} sub={tr('Encrypted on this phone only', 'ఈ ఫోన్‌లోనే, ఎన్‌క్రిప్ట్', 'सिर्फ़ इसी फ़ोन पर, एन्क्रिप्टेड')} value={s.sakhi.save} onChange={(v) => update((x) => ({ sakhi: { ...x.sakhi, save: v, log: v ? x.sakhi.log : [] } }), { now: true })} />
        <Divider />
        <Toggle icon="brain" title={tr('Sakhi remembers facts I tell her', 'నేను చెప్పినవి సఖి గుర్తుంచుకోవాలి', 'सखी मेरी बताई बातें याद रखे')} sub={tr('e.g. that you are pregnant', 'ఉదా: గర్భిణి అని', 'जैसे गर्भवती हैं')} value={s.sakhi.remember} onChange={(v) => update((x) => ({ sakhi: { ...x.sakhi, remember: v, session: v ? x.sakhi.session : null } }), { now: true })} />
      </Card>
      <Card>
        <T w="bold">{tr('On this phone', 'ఈ ఫోన్‌లో', 'इस फ़ोन पर')}</T>
        <T v="small" muted>{tr(`${s.contacts} contacts · ${s.vault} vault items · ${s.history} SOS records · Sakhi: ${s.sakhi.log.length} messages`, `${s.contacts} కాంటాక్టులు · ${s.vault} వాల్ట్ · ${s.history} SOS`, `${s.contacts} संपर्क · ${s.vault} वॉल्ट · ${s.history} SOS`)}</T>
        <Line icon="square.and.arrow.up" title={tr('Export my data', 'నా డేటా ఎగుమతి', 'मेरा डेटा निर्यात')} sub={tr('A copy you control (DPDP Act 2023)', 'మీ నియంత్రణలో కాపీ', 'आपके नियंत्रण में कॉपी')} onPress={() => Share.share({ message: JSON.stringify(exportData(), null, 1) })} />
        <Line icon="trash.fill" title={tr('Erase everything', 'అన్నీ తొలగించు', 'सब मिटाएँ')} sub={tr('In Settings, with a confirmation', 'సెట్టింగ్స్‌లో, నిర్ధారణతో', 'सेटिंग्स में, पुष्टि के साथ')} onPress={() => router.push('/settings')} />
      </Card>
      <Note text={tr('The vault locks after 60 s in the background; biometrics never open it. During an SOS only your location, the SOS message and (with the server) a tracking link leave the phone.', 'బ్యాక్‌గ్రౌండ్‌లో 60 సెకన్లకు వాల్ట్ లాక్. SOS సమయంలో మీ స్థానం, SOS మెసేజ్ మాత్రమే బయటకు వెళ్తాయి.', 'बैकग्राउंड में 60 सेकंड बाद वॉल्ट लॉक। SOS में सिर्फ़ जगह और SOS मैसेज बाहर जाते हैं।')} />
    </Page>
  );
}
