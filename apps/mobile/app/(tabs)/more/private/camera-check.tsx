// Hidden Camera Check (hotel rooms, trial rooms, hostels, rentals): a guided sweep. On Android it starts with a live
// camera scan (src/ui/glint-scan.tsx) that circles torch-lit reflections; the rest is a guide. Three parts:
//   1. where cameras hide (a tick-off checklist),
//   2. the torch glint method (a lens reflects a torch beam as a tiny bright dot),
//   3. a magnetometer sweep: electronics and their magnets raise the magnetic reading when the phone passes close.
// The screen says plainly that this helps her look and is not a guarantee (metal, speakers and wiring also raise
// the reading; many phones' magnetometers are noisy).
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Magnetometer } from 'expo-sensors';
import * as Haptics from 'expo-haptics';
import { Card, T, Row, Button, Hero, Icon, Banner } from '../../../../src/ui';
import { Page, Pill, Steps, Note, AskSakhi, useDial } from '../../../../src/nav/kit';
import { useT, useTheme } from '../../../../src/theme';
import { deviceTools, type DeviceSensorInfo } from '../../../../modules/mother-native';
import { GlintScan } from '../../../../src/ui/glint-scan';

type L3 = [string, string, string];
const SPOTS: L3[] = [
  ['Smoke detectors, wall clocks and alarm clocks', 'స్మోక్ డిటెక్టర్లు, గోడ గడియారాలు', 'स्मोक डिटेक्टर, दीवार घड़ी, अलार्म घड़ी'],
  ['USB chargers, power sockets and extension boards', 'USB ఛార్జర్లు, సాకెట్లు, ఎక్స్‌టెన్షన్ బోర్డులు', 'USB चार्जर, सॉकेट, एक्सटेंशन बोर्ड'],
  ['Mirrors (fingernail test: no gap between nail and reflection can mean a two-way mirror)', 'అద్దాలు (గోరు పెట్టి చూడండి: గ్యాప్ లేకపోతే జాగ్రత్త)', 'आईने (नाख़ून टेस्ट: नाख़ून और परछाईं में गैप न हो तो सावधान)'],
  ['Photo frames, wall hooks, coat hangers and decorations', 'ఫోటో ఫ్రేములు, గోడ హుక్కులు, అలంకరణలు', 'फ़ोटो फ़्रेम, दीवार के हुक, सजावट'],
  ['TV, set-top box, AC unit, air purifier, speakers', 'TV, సెట్-టాప్ బాక్స్, AC, స్పీకర్లు', 'TV, सेट-टॉप बॉक्स, AC, स्पीकर'],
  ['Trial rooms: corners of the ceiling, behind the mirror, hooks', 'ట్రయల్ రూమ్: పైకప్పు మూలలు, అద్దం వెనుక, హుక్కులు', 'ट्रायल रूम: छत के कोने, आईने के पीछे, हुक'],
  ['Wi-Fi list: networks named like a camera ("IPC", "CAM", random letters)', 'Wi-Fi జాబితా: "IPC", "CAM" వంటి పేర్లు', 'Wi-Fi सूची: "IPC", "CAM" जैसे नाम'],
];

export default function CameraCheck() {
  const { tr } = useT();
  const { c } = useTheme();
  const router = useRouter();
  const dial = useDial();
  const [ticked, setTicked] = useState<Record<number, boolean>>({});
  const [sweep, setSweep] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [value, setValue] = useState(0);
  const [base, setBase] = useState<number | null>(null);
  const [peak, setPeak] = useState(0);
  const [sensorInfo, setSensorInfo] = useState<DeviceSensorInfo | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [torchErr, setTorchErr] = useState<string | null>(null);
  const lastBuzz = useRef(0);
  const L = (x: L3) => tr(x[0], x[1], x[2]);

  useEffect(() => {
    Magnetometer.isAvailableAsync().then(setAvailable).catch(() => setAvailable(false));
    const info = deviceTools.capabilities();
    setSensorInfo(info);
    setTorchOn(Boolean(info.torchOn));
    return () => { if (deviceTools.available) deviceTools.setTorch(false); };
  }, []);

  const toggleTorch = () => {
    const next = !torchOn;
    const res = deviceTools.setTorch(next);
    if (res.ok) { setTorchOn(res.torchOn); setTorchErr(null); }
    else { setTorchErr(res.error ?? tr('Torch unavailable here. Use Quick Settings.', 'టార్చ్ అందుబాటులో లేదు.', 'टॉर्च उपलब्ध नहीं है।')); }
  };
  useEffect(() => {
    if (!sweep) return;
    Magnetometer.setUpdateInterval(150);
    const samples: number[] = [];
    const sub = Magnetometer.addListener(({ x, y, z }) => {
      const m = Math.sqrt(x * x + y * y + z * z);
      setValue(m);
      if (samples.length < 12) { samples.push(m); if (samples.length === 12) setBase(samples.reduce((a, b) => a + b, 0) / 12); return; }
      setPeak((p) => Math.max(p, m));
    });
    return () => sub.remove();
  }, [sweep]);

  const rise = base != null ? Math.max(0, value - base) : 0;
  const level: 'calm' | 'raised' | 'high' = rise >= 60 ? 'high' : rise >= 25 ? 'raised' : 'calm';
  useEffect(() => {
    if (!sweep || level === 'calm') return;
    const now = Date.now();
    if (now - lastBuzz.current > 600) { lastBuzz.current = now; Haptics.impactAsync(level === 'high' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {}); }
  }, [sweep, level, value]);
  const barColor = level === 'high' ? c.accent : level === 'raised' ? c.warning : c.success;
  const pct = Math.min(1, rise / 100);
  const done = Object.values(ticked).filter(Boolean).length;

  return (
    <Page title={tr('Hidden Camera Check', 'దాచిన కెమెరా తనిఖీ', 'छिपा कैमरा जाँच')} intro={tr('A guided sweep for hotel rooms, trial rooms and hostels. It helps you look; it is not a guarantee.', 'హోటల్, ట్రయల్ రూమ్, హాస్టల్ కోసం. ఇది చూడటంలో సహాయం మాత్రమే, హామీ కాదు.', 'होटल, ट्रायल रूम, हॉस्टल के लिए। यह देखने में मदद है, गारंटी नहीं।')}>
      <Hero g="orchid">
        <Row>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#ffffff26', alignItems: 'center', justifyContent: 'center' }}><Icon name="video.slash.fill" size={20} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <T v="title" w="bold" color="#fff">{tr(`${done} of ${SPOTS.length} places checked`, `${SPOTS.length}లో ${done} చోట్లు చూశారు`, `${SPOTS.length} में से ${done} जगह देखीं`)}</T>
            <T v="small" color="#ffffffcc">{tr('Lights off, torch on, go slowly.', 'లైట్లు ఆపి, టార్చ్ వేసి, నెమ్మదిగా చూడండి.', 'लाइट बंद, टॉर्च चालू, धीरे-धीरे देखें।')}</T>
          </View>
        </Row>
      </Hero>

      <GlintScan />

      <Card>
        <Row><T w="bold" style={{ flex: 1 }}>{tr('1 · Torch glint', '1 · టార్చ్ మెరుపు', '1 · टॉर्च की चमक')}</T>{torchOn ? <Pill tone="ok" text={tr('Torch ON', 'టార్చ్ ఆన్', 'टॉर्च चालू')} /> : null}</Row>
        <Steps items={[
          tr('Turn off the room lights and close the curtains.', 'గది లైట్లు ఆపి, కర్టెన్లు వేయండి.', 'कमरे की लाइट बंद करें, पर्दे लगाएँ।'),
          tr('Turn on your phone torch below (or quick settings). Hold it next to your eye.', 'కింది బటన్‌తో ఫోన్ టార్చ్ ఆన్ చేసి కంటి పక్కన పట్టుకోండి.', 'नीचे से फ़ोन की टॉर्च चालू करें और आँख के पास पकड़ें।'),
          tr('Sweep slowly. A camera lens shows as a tiny sharp blue or purple dot that stays when you move a little.', 'నెమ్మదిగా తిప్పండి. కెమెరా లెన్స్ చిన్న నీలం/ఊదా చుక్కలా మెరుస్తుంది.', 'धीरे घुमाएँ। कैमरा लेंस छोटे नीले/बैंगनी बिंदु जैसा चमकता है।'),
          tr('Night cameras: open your front (selfie) camera in the dark. Some show their infrared lights as purple dots.', 'చీకటిలో సెల్ఫీ కెమెరా తెరవండి. నైట్ కెమెరాల IR లైట్లు ఊదా చుక్కలుగా కనిపిస్తాయి.', 'अंधेरे में सेल्फ़ी कैमरा खोलें। नाइट कैमरे की IR लाइट बैंगनी बिंदु दिखती है।'),
        ]} />
        {sensorInfo?.hasTorch ? (
          <Button small kind={torchOn ? 'accent' : 'primary'} icon={torchOn ? 'flashlight.on.fill' : 'flashlight.off.fill'} title={torchOn ? tr('Turn torch OFF', 'టార్చ్ ఆఫ్ చేయండి', 'टॉर्च बंद करें') : tr('Turn torch ON', 'టార్చ్ ఆన్ చేయండి', 'टॉर्च चालू करें')} onPress={toggleTorch} />
        ) : null}
        {torchErr ? <T v="caption" color={c.warning}>{torchErr}</T> : null}
      </Card>

      {sensorInfo ? (
        <Card>
          <Row><Icon name="sensor.tag.radiowaves.forward" size={16} color={c.info} /><T w="bold" style={{ flex: 1 }}>{tr('IR blaster sensor check', 'IR బ్లాస్టర్ సెన్సార్ తనిఖీ', 'IR ब्लास्टर सेंसर जाँच')}</T><Pill tone={sensorInfo.hasIrBlaster ? 'info' : 'muted'} text={sensorInfo.hasIrBlaster ? tr('TX only', 'ట్రాన్స్‌మిట్ మాత్రమే', 'केवल TX') : tr('None', 'లేదు', 'नहीं')} /></Row>
          <T v="small" muted>{sensorInfo.hasIrBlaster
            ? tr('Built-in IR blaster detected. Important: Android IR blasters (ConsumerIrManager) are transmit-only (for TV/AC remotes) and have NO receiver photodiode, so they cannot sense or detect hidden camera IR LEDs. Use the camera IR-dot test, torch glint, magnetic sweep, and Bluetooth Tracker Scan.',
              'ఈ ఫోన్‌లో IR బ్లాస్టర్ ఉంది. ముఖ్యం: Android IR బ్లాస్టర్ (TV/AC రిమోట్ కోసం) కేవలం ట్రాన్స్‌మిట్ మాత్రమే చేస్తుంది — కెమెరా IR లైట్లను గుర్తించలేదు. కెమెరా IR-డాట్ టెస్ట్, టార్చ్ మెరుపు, మాగ్నెటిక్ స్వీప్ మరియు బ్లూటూత్ ట్రాకర్ స్కాన్ వాడండి.',
              'इस फ़ोन में IR ब्लास्टर है। ज़रूरी बात: Android IR ब्लास्टर (TV/AC रिमोट के लिए) केवल सिग्नल भेजता है — इसमें रिसीवर नहीं होता, इसलिए यह छिपे कैमरे की IR लाइट नहीं पकड़ सकता। कैमरा IR-डॉट टेस्ट, टॉर्च ग्लिंट, मैग्नेटिक स्वीप और ब्लूटूथ ट्रैकर स्कैन इस्तेमाल करें।')
            : tr('No IR blaster on this device. Use the camera IR-dot test, torch glint, magnetic sweep, and Bluetooth Tracker Scan.',
              'ఈ పరికరంలో IR బ్లాస్టర్ లేదు. కెమెరా IR-డాట్ టెస్ట్, టార్చ్ మెరుపు, మాగ్నెటిక్ స్వీప్ మరియు బ్లూటూత్ ట్రాకర్ స్కాన్ వాడండి.',
              'इस डिवाइस में IR ब्लास्टर नहीं है। कैमरा IR-डॉट टेस्ट, टॉर्च ग्लिंट, मैग्नेटिक स्वीप और ब्लूटूथ ट्रैकर स्कैन इस्तेमाल करें।')}</T>
          <Button small kind="soft" icon="dot.radiowaves.left.and.right" title={tr('Open Bluetooth Tracker Scan', 'బ్లూటూత్ ట్రాకర్ స్కాన్ తెరవండి', 'ब्लूटूथ ट्रैकर स्कैन खोलें')} onPress={() => router.navigate('/(tabs)/more/private/tracker-scan', { withAnchor: true })} />
        </Card>
      ) : null}

      <Card>
        <T w="bold">{tr('2 · Where cameras hide', '2 · కెమెరాలు ఎక్కడ దాక్కుంటాయి', '2 · कैमरे कहाँ छिपते हैं')}</T>
        {SPOTS.map((s, i) => (
          <Pressable key={i} onPress={() => setTicked({ ...ticked, [i]: !ticked[i] })} accessibilityRole="checkbox" accessibilityState={{ checked: Boolean(ticked[i]) }} accessibilityLabel={L(s)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.line2, opacity: pressed ? 0.6 : 1 })}>
            <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: ticked[i] ? c.accent : 'transparent', borderWidth: ticked[i] ? 0 : 1.5, borderColor: c.line2 }}>
              {ticked[i] ? <Icon name="checkmark" size={13} color="#fff" /> : null}
            </View>
            <T v="small" style={{ flex: 1, textDecorationLine: ticked[i] ? 'line-through' : 'none' }} color={ticked[i] ? c.muted : c.ink}>{L(s)}</T>
          </Pressable>
        ))}
      </Card>

      <Card>
        <Row><T w="bold" style={{ flex: 1 }}>{tr('3 · Magnetic sweep', '3 · మాగ్నెటిక్ స్వీప్', '3 · मैग्नेटिक स्वीप')}</T>{sweep ? <Pill tone={level === 'high' ? 'bad' : level === 'raised' ? 'warn' : 'ok'} text={level === 'high' ? tr('High', 'ఎక్కువ', 'ज़्यादा') : level === 'raised' ? tr('Raised', 'పెరిగింది', 'बढ़ा') : tr('Calm', 'సాధారణం', 'सामान्य')} /> : null}</Row>
        {available === false ? <Banner tone="info" text={tr('This device has no magnetometer. Use the torch and checklist.', 'ఈ పరికరంలో మాగ్నెటోమీటర్ లేదు.', 'इस डिवाइस में मैग्नेटोमीटर नहीं है।')} /> : (
          <>
            <T v="small" muted>{tr('Hold the phone in open air for 2 seconds to set a baseline, then move its top edge slowly over the object (1–3 cm away). The phone buzzes when the reading jumps.', 'ఫోన్‌ను 2 సెకన్లు గాలిలో పట్టుకోండి, తర్వాత వస్తువు దగ్గర నెమ్మదిగా కదిలించండి. రీడింగ్ పెరిగితే వైబ్రేట్ అవుతుంది.', 'फ़ोन 2 सेकंड हवा में रखें, फिर वस्तु के पास धीरे घुमाएँ। रीडिंग बढ़ने पर कंपन होगा।')}</T>
            {sweep ? (
              <View style={{ gap: 6 }}>
                <View style={{ height: 14, borderRadius: 7, backgroundColor: c.surface3, overflow: 'hidden' }}><View style={{ width: `${Math.round(pct * 100)}%`, height: '100%', backgroundColor: barColor, borderRadius: 7 }} /></View>
                <T v="small" muted>{base == null ? tr('Setting baseline…', 'బేస్‌లైన్ సెట్ చేస్తోంది…', 'बेसलाइन सेट हो रही है…') : tr(`${Math.round(value)} µT now · baseline ${Math.round(base)} · peak ${Math.round(peak)}`, `ఇప్పుడు ${Math.round(value)} µT · బేస్ ${Math.round(base)}`, `अभी ${Math.round(value)} µT · बेस ${Math.round(base)}`)}</T>
              </View>
            ) : null}
            <Row>
              <Button small kind={sweep ? 'soft' : 'primary'} icon={sweep ? 'stop.fill' : 'play.fill'} title={sweep ? tr('Stop', 'ఆపు', 'रोकें') : tr('Start sweep', 'స్వీప్ ప్రారంభించు', 'स्वीप शुरू करें')} onPress={() => { setBase(null); setPeak(0); setSweep(!sweep); }} style={{ flex: 1 }} />
              {sweep ? <Button small kind="ghost" title={tr('Reset', 'రీసెట్', 'रीसेट')} onPress={() => { setSweep(false); setTimeout(() => { setBase(null); setPeak(0); setSweep(true); }, 50); }} /> : null}
            </Row>
            <Note text={tr('Speakers, chargers, metal frames and wiring also raise the reading. A jump means "look closer", not "camera found".', 'స్పీకర్లు, ఛార్జర్లు, మెటల్, వైరింగ్ కూడా రీడింగ్ పెంచుతాయి. పెరిగితే "దగ్గరగా చూడండి" అని అర్థం.', 'स्पीकर, चार्जर, धातु और वायरिंग से भी रीडिंग बढ़ती है। बढ़ने का मतलब "ध्यान से देखें", न कि "कैमरा मिला"।')} />
          </>
        )}
      </Card>

      <Card>
        <T w="bold">{tr('If you find a camera', 'కెమెరా కనిపిస్తే', 'अगर कैमरा मिले')}</T>
        <Steps items={[
          tr('Do not touch it. Photograph it where it is, with the room in the picture.', 'తాకకండి. ఉన్నచోటే ఫోటో తీయండి.', 'छुएँ नहीं। जहाँ है वहीं फ़ोटो लें।'),
          tr('Leave the room and call 112. Hidden recording of a woman is a crime (BNS s.77, IT Act s.66E).', 'గది బయటకు వెళ్లి 112కు కాల్ చేయండి. ఇది నేరం (BNS 77, IT చట్టం 66E).', 'कमरे से बाहर जाकर 112 पर कॉल करें। यह अपराध है (BNS 77, IT एक्ट 66E)।'),
          tr('If a video of you is online: Online Abuse Help shows how to get it removed fast.', 'మీ వీడియో ఆన్‌లైన్‌లో ఉంటే: ఆన్‌లైన్ వేధింపు సహాయం చూడండి.', 'आपका वीडियो ऑनलाइन है तो: ऑनलाइन उत्पीड़न मदद देखें।'),
        ]} />
        <Row>
          <Button small kind="accent" icon="phone.fill" title={tr('Call 112', '112కు కాల్', '112 पर कॉल')} onPress={() => dial('112')} style={{ flex: 1 }} />
          <Button small kind="soft" icon="photo.badge.exclamationmark" title={tr('Online help', 'ఆన్‌లైన్ సహాయం', 'ऑनलाइन मदद')} onPress={() => router.navigate('/(tabs)/more/empower/online-harm', { withAnchor: true })} style={{ flex: 1 }} />
        </Row>
      </Card>
      <Button small kind="ghost" icon="wifi" title={tr('Open Wi-Fi settings', 'Wi-Fi సెట్టింగ్స్', 'Wi-Fi सेटिंग्स')} onPress={() => Linking.openSettings()} />
      <AskSakhi feature="camera-check" />
    </Page>
  );
}
