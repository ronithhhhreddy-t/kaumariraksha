// Phone Privacy Check: is someone watching her through her own phone (stalkerware, a shared account, location
// sharing she did not choose)? Automatic read-only checks where the OS allows them (screen lock everywhere;
// accessibility services, device admins and USB debugging on Android), then guided checks she does herself with
// "Looks fine" / "Found something". It never deletes anything: removing stalkerware can warn the abuser, so the
// advice is to plan first (181, evidence in the vault).
import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import { Card, T, Row, Button, Hero, Icon } from '../../../../src/ui';
import { Page, Pill, Note, Line, AskSakhi, useDial } from '../../../../src/nav/kit';
import { useT, useTheme } from '../../../../src/theme';
import { androidPrivacyChecks, type AndroidPrivacyReport } from '../../../../modules/mother-native';

type L3 = [string, string, string];
type Auto = { id: string; ok: boolean | null; title: string; detail: string };
type Manual = { id: string; title: L3; where: L3; look: L3 };
type Answer = 'fine' | 'found';

// Screen readers, password managers and the phone maker's own tools are normal; flag what is not on this list.
const KNOWN_OK = /talkback|google|samsung|bitwarden|1password|lastpass|dashlane|keepass|proton|microsoft|switchaccess|selecttospeak|voiceaccess|miui|xiaomi|oneplus|oppo|vivo|realme|motorola|nothing/i;

const IOS: Manual[] = [
  { id: 'safety-check', title: ['Run Apple Safety Check', 'Apple Safety Check చేయండి', 'Apple Safety Check चलाएँ'], where: ['Settings → Privacy & Security → Safety Check → Manage Sharing & Access', 'సెట్టింగ్స్ → గోప్యత & భద్రత → Safety Check', 'सेटिंग्स → प्राइवेसी और सिक्योरिटी → Safety Check'], look: ['People or apps you did not choose that can see your location, photos or notes.', 'మీరు ఎంచుకోని వ్యక్తులు లేదా యాప్‌లు మీ లొకేషన్, ఫోటోలు చూడగలుగుతున్నాయా.', 'ऐसे लोग या ऐप जिन्हें आपने नहीं चुना पर आपकी लोकेशन, फ़ोटो देख सकते हैं।'] },
  { id: 'profiles', title: ['Device management profiles', 'డివైస్ మేనేజ్‌మెంట్ ప్రొఫైల్స్', 'डिवाइस मैनेजमेंट प्रोफ़ाइल'], where: ['Settings → General → VPN & Device Management', 'సెట్టింగ్స్ → జనరల్ → VPN & Device Management', 'सेटिंग्स → जनरल → VPN और Device Management'], look: ['Any profile you did not install yourself (work or school ones are fine if you know them).', 'మీరు ఇన్‌స్టాల్ చేయని ప్రొఫైల్ ఏదైనా.', 'कोई प्रोफ़ाइल जो आपने ख़ुद इंस्टॉल नहीं की।'] },
  { id: 'find-my', title: ['Find My location sharing', 'Find My లొకేషన్ షేరింగ్', 'Find My लोकेशन शेयरिंग'], where: ['Find My app → People', 'Find My యాప్ → People', 'Find My ऐप → People'], look: ['Anyone you share your location with that you did not choose.', 'మీరు ఎంచుకోకుండా మీ లొకేషన్ చూసేవారు.', 'कोई जिसे आपने ख़ुद लोकेशन शेयर नहीं की।'] },
  { id: 'apple-id', title: ['Devices signed in to your Apple Account', 'మీ Apple ఖాతాలో ఉన్న పరికరాలు', 'आपके Apple अकाउंट में डिवाइस'], where: ['Settings → your name → scroll to the device list', 'సెట్టింగ్స్ → మీ పేరు → పరికరాల జాబితా', 'सेटिंग्स → आपका नाम → डिवाइस सूची'], look: ['An iPad, Mac or phone that is not yours. Also: does anyone else know your Apple Account password?', 'మీది కాని iPad, Mac లేదా ఫోన్. మీ Apple పాస్‌వర్డ్ ఇంకెవరికైనా తెలుసా?', 'कोई iPad, Mac या फ़ोन जो आपका नहीं। क्या किसी और को आपका Apple पासवर्ड पता है?'] },
  { id: 'passcode', title: ['Who knows your passcode?', 'మీ పాస్‌కోడ్ ఎవరికి తెలుసు?', 'आपका पासकोड किसे पता है?'], where: ['Settings → Face ID & Passcode → Change Passcode', 'సెట్టింగ్స్ → Face ID & Passcode', 'सेटिंग्स → Face ID और Passcode'], look: ['If someone else knows it or added their face, change it and reset Face ID.', 'ఇంకెవరికైనా తెలిస్తే లేదా వారి ముఖం చేర్చితే మార్చండి.', 'किसी और को पता है या उसका चेहरा जुड़ा है तो बदलें।'] },
];
const ANDROID: Manual[] = [
  { id: 'apps', title: ['Apps you do not recognise', 'మీకు తెలియని యాప్‌లు', 'अनजान ऐप'], where: ['Settings → Apps → See all apps', 'సెట్టింగ్స్ → యాప్స్ → అన్ని యాప్‌లు', 'सेटिंग्स → ऐप्स → सभी ऐप'], look: ['Names like "System Service", "Sync", "Update" with no icon, or apps you never installed.', '"System Service", "Sync" వంటి పేర్లు, మీరు ఇన్‌స్టాల్ చేయని యాప్‌లు.', '"System Service", "Sync" जैसे नाम या ऐप जो आपने इंस्टॉल नहीं किए।'] },
  { id: 'google-devices', title: ['Devices on your Google account', 'Google ఖాతాలో పరికరాలు', 'Google अकाउंट पर डिवाइस'], where: ['Settings → Google → Manage your Google Account → Security → Your devices', 'సెట్టింగ్స్ → Google → Security → Your devices', 'सेटिंग्स → Google → Security → Your devices'], look: ['A phone or computer that is not yours. Sign it out and change your password.', 'మీది కాని ఫోన్ లేదా కంప్యూటర్.', 'कोई फ़ोन या कंप्यूटर जो आपका नहीं।'] },
  { id: 'location-sharing', title: ['Google Maps location sharing', 'Google Maps లొకేషన్ షేరింగ్', 'Google Maps लोकेशन शेयरिंग'], where: ['Google Maps → your photo → Location sharing', 'Google Maps → మీ ఫోటో → Location sharing', 'Google Maps → आपकी फ़ोटो → Location sharing'], look: ['Anyone who can see where you are that you did not choose.', 'మీరు ఎంచుకోకుండా మీ స్థానం చూసేవారు.', 'कोई जो बिना आपकी मर्ज़ी आपकी जगह देख सके।'] },
  { id: 'play-protect', title: ['Play Protect scan', 'Play Protect స్కాన్', 'Play Protect स्कैन'], where: ['Play Store → your photo → Play Protect → Scan', 'Play Store → మీ ఫోటో → Play Protect → Scan', 'Play Store → आपकी फ़ोटो → Play Protect → Scan'], look: ['Any harmful app it reports, and whether Play Protect was turned off.', 'హానికరమైన యాప్ లేదా Play Protect ఆఫ్ చేయబడిందా.', 'कोई हानिकारक ऐप या Play Protect बंद तो नहीं।'] },
  { id: 'safety-check', title: ['Android Safety Check', 'Android Safety Check', 'Android Safety Check'], where: ['Settings → Safety & emergency → Safety Check (Android 15 and newer)', 'సెట్టింగ్స్ → Safety & emergency → Safety Check', 'सेटिंग्स → Safety & emergency → Safety Check'], look: ['Shared access to your location and accounts you want to stop.', 'మీరు ఆపాలనుకునే షేరింగ్.', 'शेयरिंग जो आप रोकना चाहती हैं।'] },
];

export default function PrivacyCheck() {
  const { tr } = useT();
  const { c } = useTheme();
  const router = useRouter();
  const dial = useDial();
  const [auto, setAuto] = useState<Auto[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const L = (x: L3) => tr(x[0], x[1], x[2]);
  const manual = Platform.OS === 'android' ? ANDROID : IOS;

  const run = async () => {
    const out: Auto[] = [];
    let lock: boolean | null = null;
    try { lock = (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE; } catch { lock = null; }
    let a: AndroidPrivacyReport | null = null;
    try { a = androidPrivacyChecks?.() ?? null; } catch { a = null; }
    if (a) lock = a.screenLock;
    out.push({ id: 'lock', ok: lock, title: tr('Screen lock', 'స్క్రీన్ లాక్', 'स्क्रीन लॉक'), detail: lock === false ? tr('No PIN or password. Anyone holding the phone can install spy apps. Set a PIN only you know.', 'PIN లేదు. ఫోన్ పట్టుకున్న ఎవరైనా స్పై యాప్ వేయవచ్చు.', 'कोई PIN नहीं। फ़ोन पकड़ने वाला कोई भी जासूसी ऐप डाल सकता है।') : tr('Set. Make sure only you know it.', 'సెట్ అయింది. మీకు మాత్రమే తెలియాలి.', 'सेट है। सिर्फ़ आपको पता होना चाहिए।') });
    if (a) {
      const odd = a.accessibilityServices.filter((s) => !KNOWN_OK.test(s.package));
      out.push({ id: 'access', ok: odd.length === 0, title: tr('Apps that can read your screen', 'స్క్రీన్ చదవగల యాప్‌లు', 'स्क्रीन पढ़ने वाले ऐप'),
        detail: a.accessibilityServices.length ? a.accessibilityServices.map((s) => s.label).join(', ') + (odd.length ? tr(' — check the ones you do not know (Settings → Accessibility).', ' — తెలియనివి చూడండి.', ' — अनजान ऐप देखें।') : '') : tr('None', 'ఏవీ లేవు', 'कोई नहीं') });
      const oddAdmins = a.deviceAdmins.filter((s) => !KNOWN_OK.test(s.package));
      out.push({ id: 'admins', ok: oddAdmins.length === 0, title: tr('Apps with device-admin control', 'డివైస్ అడ్మిన్ యాప్‌లు', 'डिवाइस-एडमिन ऐप'),
        detail: a.deviceAdmins.length ? a.deviceAdmins.map((s) => s.label).join(', ') + (oddAdmins.length ? tr(' — spy apps use this so they cannot be removed.', ' — స్పై యాప్‌లు దీన్ని వాడతాయి.', ' — जासूसी ऐप इसका इस्तेमाल करते हैं।') : '') : tr('None', 'ఏవీ లేవు', 'कोई नहीं') });
      out.push({ id: 'usb', ok: !a.usbDebugging, title: tr('USB debugging', 'USB డీబగ్గింగ్', 'USB डीबगिंग'), detail: a.usbDebugging ? tr('On. Someone with a computer can install apps silently. Turn it off unless you use it (Settings → Developer options).', 'ఆన్‌లో ఉంది. మీరు వాడకపోతే ఆఫ్ చేయండి.', 'चालू है। इस्तेमाल नहीं करतीं तो बंद करें।') : tr('Off', 'ఆఫ్', 'बंद') });
    }
    setAuto(out);
  };
  useEffect(() => { run(); }, []);

  const autoBad = (auto ?? []).filter((x) => x.ok === false).length;
  const found = Object.values(answers).filter((x) => x === 'found').length;
  const done = Object.keys(answers).length;
  const worry = autoBad + found > 0;

  return (
    <Page title={tr('Phone Privacy Check', 'ఫోన్ గోప్యత తనిఖీ', 'फ़ोन प्राइवेसी जाँच')} intro={tr('Checks for signs that someone is watching you through your phone.', 'మీ ఫోన్ ద్వారా ఎవరైనా గమనిస్తున్నారేమో తనిఖీ.', 'क्या कोई आपके फ़ोन से आप पर नज़र रख रहा है, जाँचें।')}>
      <Hero g={worry ? 'rose' : 'orchid'}>
        <Row>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#ffffff26', alignItems: 'center', justifyContent: 'center' }}><Icon name={worry ? 'exclamationmark.shield.fill' : 'checkmark.shield.fill'} size={20} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <T v="title" w="bold" color="#fff">{worry ? tr(`${autoBad + found} thing(s) to look at`, `${autoBad + found} విషయాలు చూడాలి`, `${autoBad + found} बातें देखनी हैं`) : tr('Nothing worrying yet', 'ఇప్పటివరకు ఆందోళన లేదు', 'अभी तक कुछ चिंताजनक नहीं')}</T>
            <T v="small" color="#ffffffcc">{tr(`${done} of ${manual.length} guided checks done`, `${manual.length}లో ${done} తనిఖీలు పూర్తి`, `${manual.length} में से ${done} जाँच पूरी`)}</T>
          </View>
        </Row>
      </Hero>

      <Card>
        <Row><T w="bold" style={{ flex: 1 }}>{tr('Checked automatically', 'ఆటోమేటిక్‌గా తనిఖీ', 'अपने-आप जाँचा')}</T><Button small kind="ghost" icon="arrow.clockwise" title={tr('Again', 'మళ్ళీ', 'फिर से')} onPress={run} /></Row>
        {(auto ?? []).map((x) => (
          <View key={x.id} style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.line2 }}>
            <Icon name={x.ok === false ? 'exclamationmark.circle.fill' : x.ok ? 'checkmark.circle.fill' : 'questionmark.circle'} size={18} color={x.ok === false ? c.accent : x.ok ? c.success : c.muted} />
            <View style={{ flex: 1, gap: 2 }}><T w="semi">{x.title}</T><T v="small" muted>{x.detail}</T></View>
          </View>
        ))}
        {Platform.OS === 'ios' ? <T v="small" muted>{tr('iPhone does not let apps look at other apps, so the rest is checked by you below.', 'iPhone ఇతర యాప్‌లను చూడనివ్వదు; మిగతావి కింద మీరే చూడండి.', 'iPhone दूसरे ऐप देखने नहीं देता; बाकी नीचे आप ख़ुद जाँचें।')}</T> : null}
      </Card>

      <T w="bold" style={{ marginTop: 4 }}>{tr('Check these yourself', 'ఇవి మీరే చూడండి', 'ये ख़ुद जाँचें')}</T>
      {manual.map((m) => {
        const a = answers[m.id];
        return (
          <Card key={m.id} style={a === 'found' ? { borderWidth: 1.5, borderColor: c.accent } : undefined}>
            <Row><T w="semi" style={{ flex: 1 }}>{L(m.title)}</T>{a ? <Pill tone={a === 'found' ? 'bad' : 'ok'} text={a === 'found' ? tr('Found something', 'ఏదో కనిపించింది', 'कुछ मिला') : tr('Looks fine', 'బాగుంది', 'ठीक है')} /> : null}</Row>
            <T v="small" color={c.info}>{L(m.where)}</T>
            <T v="small" muted>{L(m.look)}</T>
            <Row>
              <Button small kind={a === 'fine' ? 'primary' : 'soft'} title={tr('Looks fine', 'బాగుంది', 'ठीक है')} onPress={() => setAnswers({ ...answers, [m.id]: 'fine' })} style={{ flex: 1 }} />
              <Button small kind={a === 'found' ? 'accent' : 'soft'} title={tr('Found something', 'ఏదో కనిపించింది', 'कुछ मिला')} onPress={() => setAnswers({ ...answers, [m.id]: 'found' })} style={{ flex: 1 }} />
            </Row>
          </Card>
        );
      })}
      <Button small kind="ghost" icon="gearshape" title={tr('Open phone Settings', 'ఫోన్ సెట్టింగ్స్ తెరవండి', 'फ़ोन सेटिंग्स खोलें')} onPress={() => Linking.openSettings()} />

      {worry ? (
        <Card style={{ borderWidth: 1.5, borderColor: c.accent }}>
          <T w="bold" color={c.accent}>{tr('Before you remove anything', 'ఏదైనా తొలగించే ముందు', 'कुछ भी हटाने से पहले')}</T>
          <T v="small" color={c.ink2}>{tr('Removing a spy app or sharing can tell the person you found it. If they could react badly, make a safety plan first: screenshot what you found, keep it in the Vault, and talk to the 181 women helpline. If you are in danger now, call 112.', 'స్పై యాప్ తొలగిస్తే ఆ వ్యక్తికి తెలిసిపోవచ్చు. ముందు స్క్రీన్‌షాట్ తీసి వాల్ట్‌లో ఉంచండి, 181కి మాట్లాడండి. ప్రమాదంలో ఉంటే 112.', 'जासूसी ऐप हटाने से उस व्यक्ति को पता चल सकता है। पहले स्क्रीनशॉट लेकर वॉल्ट में रखें, 181 से बात करें। ख़तरे में हों तो 112।')}</T>
          <Row>
            <Button small kind="accent" icon="phone.fill" title="181" onPress={() => dial('181', 'Women helpline 181')} style={{ flex: 1 }} />
            <Button small kind="soft" icon="lock.shield" title={tr('Vault', 'వాల్ట్', 'वॉल्ट')} onPress={() => router.navigate('/(tabs)/sakhi/vault', { withAnchor: true })} style={{ flex: 1 }} />
          </Row>
        </Card>
      ) : null}

      <Line boxed icon="photo.badge.exclamationmark" title={tr('Online Abuse Help', 'ఆన్‌లైన్ వేధింపు సహాయం', 'ऑनलाइन उत्पीड़न मदद')} sub={tr('Hacked accounts, threats, photos', 'హ్యాక్, బెదిరింపులు, ఫోటోలు', 'हैक, धमकी, तस्वीरें')} onPress={() => router.navigate('/(tabs)/more/empower/online-harm', { withAnchor: true })} />
      <Line boxed icon="sensor.tag.radiowaves.forward" title={tr('Tracker Scan', 'ట్రాకర్ స్కాన్', 'ट्रैकर स्कैन')} sub={tr('Hidden AirTag or Tile?', 'దాచిన AirTag లేదా Tile?', 'छिपा AirTag या Tile?')} onPress={() => router.navigate('/(tabs)/more/private/tracker-scan', { withAnchor: true })} />
      <Note text={tr('No check can prove a phone is clean. If you still feel watched, a factory reset (after saving evidence) removes almost all spy apps.', 'ఏ తనిఖీ కూడా ఫోన్ పూర్తిగా సురక్షితం అని నిరూపించదు. సాక్ష్యం సేవ్ చేశాక ఫ్యాక్టరీ రీసెట్ దాదాపు అన్ని స్పై యాప్‌లను తొలగిస్తుంది.', 'कोई जाँच पक्का नहीं कह सकती कि फ़ोन साफ़ है। सबूत सेव करके फ़ैक्टरी रीसेट लगभग सभी जासूसी ऐप हटा देता है।')} />
      <AskSakhi feature="privacy-check" />
    </Page>
  );
}
