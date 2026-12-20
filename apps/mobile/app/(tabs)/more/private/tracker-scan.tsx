// Tracker Scan: is someone tracking her with a hidden item tracker (AirTag, Tile, SmartTag, Chipolo, Google tags)?
// A real Bluetooth scan (modules/mother-native) feeds @mother/core's tracker.ts, which separates tags that MOVE
// WITH HER ("following you") from the many tags that are just nearby. Honest limits are shown on the screen.
import { useEffect, useState } from 'react';
import { Linking, Platform, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { tracker } from '@mother/core';
import { Card, T, Row, Button, Hero, Icon, Banner } from '../../../../src/ui';
import { Page, Pill, Steps, Note, Line, AskSakhi, useDial } from '../../../../src/nav/kit';
import { useT, useTheme } from '../../../../src/theme';
import { useStore } from '../../../../src/state/store';
import { subscribeScan, startScan, stopScan, setTravel, clearScan, markMine, forgetMine, loadExample, evidenceText, type ScanSnapshot } from '../../../../src/platform/tracker-scan';

export default function TrackerScan() {
  const { tr, lang } = useT();
  const { c } = useTheme();
  const router = useRouter();
  const dial = useDial();
  const demo = useStore((s) => s.settings.demo);
  const mine = useStore((s) => s.trackerIgnore?.length ?? 0);
  const [s, setS] = useState<ScanSnapshot | null>(null);
  const [, tick] = useState(0);
  useEffect(() => subscribeScan(setS), []);
  useEffect(() => { const iv = setInterval(() => tick((x) => x + 1), 15_000); return () => clearInterval(iv); }, []);
  if (!s) return null;

  const following = s.reports.filter((r) => r.verdict === 'following');
  const watch = s.reports.filter((r) => r.verdict === 'watch');
  const mins = s.startedAt ? Math.max(0, Math.round((Date.now() - s.startedAt) / 60_000)) : 0;
  const ios = Platform.OS === 'ios';
  const stateText: Record<string, string> = {
    off: tr('Bluetooth is off. Turn it on to scan.', 'బ్లూటూత్ ఆఫ్‌లో ఉంది. స్కాన్ కోసం ఆన్ చేయండి.', 'ब्लूटूथ बंद है। स्कैन के लिए चालू करें।'),
    denied: tr('Bluetooth permission is off. Allow it in Settings.', 'బ్లూటూత్ అనుమతి లేదు. సెట్టింగ్స్‌లో అనుమతించండి.', 'ब्लूटूथ अनुमति बंद है। सेटिंग्स में चालू करें।'),
    unsupported: tr('This device has no Bluetooth scanner (simulators and emulators cannot scan).', 'ఈ పరికరంలో బ్లూటూత్ స్కానర్ లేదు.', 'इस डिवाइस में ब्लूटूथ स्कैनर नहीं है।'),
    'no-native': tr('Scanning needs the installed MOTHER:001 app (not Expo Go).', 'స్కాన్‌కు MOTHER:001 యాప్ అవసరం.', 'स्कैन के लिए MOTHER:001 ऐप चाहिए।'),
  };
  const verdictPill = (v: tracker.TrackerVerdict) => v === 'following'
    ? <Pill tone="bad" text={tr('Following you', 'మిమ్మల్ని వెంటాడుతోంది', 'आपके साथ चल रहा')} />
    : v === 'watch' ? <Pill tone="warn" text={tr('Keep watching', 'గమనిస్తూ ఉండండి', 'नज़र रखें')} /> : <Pill tone="muted" text={tr('Nearby', 'దగ్గరలో', 'पास में')} />;
  const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const conf = (k: 'high' | 'medium' | 'low') => ({ high: tr('high', 'ఎక్కువ', 'ज़्यादा'), medium: tr('medium', 'మధ్యస్థ', 'मध्यम'), low: tr('low', 'తక్కువ', 'कम') }[k]);
  const proxOf = (rssi: number) => prox(rssi >= -55 ? 'very close' : rssi >= -72 ? 'close' : 'in the area');
  const prox = (p: tracker.TrackerReport['proximity']) => ({ 'very close': tr('very close (on you or your bag?)', 'చాలా దగ్గర (మీ బ్యాగ్‌లో?)', 'बहुत पास (आपके बैग में?)'), close: tr('close', 'దగ్గర', 'पास'), 'in the area': tr('in the area', 'చుట్టుపక్కల', 'आसपास') }[p]);

  return (
    <Page title={tr('Tracker Scan', 'ట్రాకర్ స్కాన్', 'ट्रैकर स्कैन')} intro={tr('Finds hidden Bluetooth trackers that keep moving with you.', 'మీతో పాటు కదులుతున్న దాచిన బ్లూటూత్ ట్రాకర్లను కనుగొంటుంది.', 'आपके साथ चलते छिपे ब्लूटूथ ट्रैकर ढूँढता है।')}>
      <Hero g={following.length ? 'rose' : 'orchid'}>
        <Row>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#ffffff26', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={following.length ? 'exclamationmark.triangle.fill' : s.running ? 'dot.radiowaves.left.and.right' : 'sensor.tag.radiowaves.forward'} size={20} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <T v="title" w="bold" color="#fff">
              {following.length ? tr(`${following.length} tracker may be following you`, `${following.length} ట్రాకర్ మిమ్మల్ని వెంటాడుతుండవచ్చు`, `${following.length} ट्रैकर आपके साथ चल रहा हो सकता है`)
                : s.running ? tr('Scanning…', 'స్కాన్ చేస్తోంది…', 'स्कैन हो रहा है…') : tr('Not scanning', 'స్కాన్ చేయడం లేదు', 'स्कैन बंद है')}
            </T>
            <T v="small" color="#ffffffcc">
              {s.running ? tr(`${mins} min · ${s.heard} Bluetooth devices heard · ${s.reports.length} trackers`, `${mins} నిమి · ${s.heard} పరికరాలు · ${s.reports.length} ట్రాకర్లు`, `${mins} मिनट · ${s.heard} डिवाइस · ${s.reports.length} ट्रैकर`)
                : tr('A tag must stay with you for 10+ minutes while you move before it is called "following".', 'మీరు కదులుతుండగా 10+ నిమిషాలు మీతో ఉంటేనే "వెంటాడుతోంది" అంటాం.', 'आपके चलते समय 10+ मिनट साथ रहे तभी "साथ चल रहा" कहा जाता है।')}
            </T>
          </View>
        </Row>
        <Row style={{ marginTop: 6 }}>
          <Button small kind={s.running ? 'soft' : 'primary'} icon={s.running ? 'stop.fill' : 'play.fill'} title={s.running ? tr('Stop', 'ఆపు', 'रोकें') : tr('Start scan', 'స్కాన్ ప్రారంభించు', 'स्कैन शुरू करें')}
            onPress={() => (s.running ? stopScan() : startScan())} style={{ flex: 1 }} />
          {s.reports.length ? <Button small kind="soft" icon="arrow.counterclockwise" title={tr('Clear', 'క్లియర్', 'साफ़')} onPress={clearScan} /> : null}
        </Row>
      </Hero>

      {stateText[s.state] && !s.running ? <Banner tone={s.state === 'no-native' || s.state === 'unsupported' ? 'info' : 'warn'} text={stateText[s.state]} /> : null}
      {s.error ? <Banner tone="warn" text={s.error} /> : null}
      {s.example ? <Banner tone="info" icon="theatermasks.fill" text={tr('Example only (demo mode). These are not real tags.', 'ఉదాహరణ మాత్రమే (డెమో). నిజమైన ట్యాగ్‌లు కావు.', 'सिर्फ़ उदाहरण (डेमो)। ये असली टैग नहीं हैं।')} /> : null}

      <Card>
        <Row>
          <Icon name="figure.walk.motion" size={18} color={c.accent} />
          <View style={{ flex: 1 }}>
            <T w="semi">{tr('Watch while I travel', 'ప్రయాణంలో గమనించు', 'सफ़र में नज़र रखें')}</T>
            <T v="small" muted>{tr('Keeps scanning and notes where you are, so a tag that moves with you stands out. Keep the app open.', 'స్కాన్ కొనసాగిస్తుంది, మీ స్థానం గుర్తిస్తుంది. యాప్ తెరిచి ఉంచండి.', 'स्कैन जारी रखता है और आपकी जगह नोट करता है। ऐप खुला रखें।')}</T>
          </View>
          <Switch value={s.travel} onValueChange={(v) => { if (s.running) setTravel(v); else startScan(v); }} trackColor={{ true: c.accent }} accessibilityLabel={tr('Watch while I travel', 'ప్రయాణంలో గమనించు', 'सफ़र में नज़र रखें')} />
        </Row>
      </Card>

      {following.length ? (
        <Card style={{ borderWidth: 1.5, borderColor: c.accent }}>
          <T w="bold" color={c.accent}>{tr('What to do now', 'ఇప్పుడు ఏం చేయాలి', 'अब क्या करें')}</T>
          <Steps items={[
            tr('Go somewhere safe and public. Do not go home yet if you think someone is tracking you.', 'సురక్షితమైన, జనం ఉన్న చోటుకు వెళ్లండి. ఎవరో ట్రాక్ చేస్తున్నారనిపిస్తే ఇంకా ఇంటికి వెళ్లకండి.', 'किसी सुरक्षित, भीड़ वाली जगह जाएँ। अगर लगे कोई ट्रैक कर रहा है तो अभी घर न जाएँ।'),
            tr('Check your bag, jacket, car and phone cover. Tags are coin-sized.', 'బ్యాగ్, జాకెట్, కారు, ఫోన్ కవర్ చూడండి. ట్యాగ్ నాణెం అంత ఉంటుంది.', 'बैग, जैकेट, गाड़ी और फ़ोन कवर देखें। टैग सिक्के जितना होता है।'),
            tr('Save the evidence before removing it. Removing the battery stops it reporting where you are.', 'తీసే ముందు సాక్ష్యం సేవ్ చేయండి. బ్యాటరీ తీస్తే అది మీ స్థానం పంపదు.', 'हटाने से पहले सबूत सेव करें। बैटरी निकालने से यह आपकी जगह नहीं भेजेगा।'),
          ]} />
          <Row>
            <Button kind="accent" small icon="phone.fill" title={tr('Call 112', '112కు కాల్', '112 पर कॉल')} onPress={() => dial('112')} style={{ flex: 1 }} />
            <Button kind="soft" small icon="phone" title="181" onPress={() => dial('181', 'Women helpline 181')} style={{ flex: 1 }} />
          </Row>
        </Card>
      ) : null}

      {s.reports.length ? (
        <Card>
          <T w="bold">{tr('Trackers found', 'కనుగొన్న ట్రాకర్లు', 'मिले ट्रैकर')}</T>
          {s.reports.slice(0, 12).map((r) => (
            <View key={r.key} style={{ gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.line2 }}>
              <Row>
                <Icon name="sensor.tag.radiowaves.forward.fill" size={16} color={r.verdict === 'following' ? c.accent : c.ink2} />
                <T w="semi" style={{ flex: 1 }}>{r.info?.label ?? tracker.TRACKER_BRANDS[r.brand][lang]}</T>
                {verdictPill(r.verdict)}
              </Row>
              <T v="small" muted>
                {tr(`Seen in ${r.minutes} separate minutes over ${Math.max(1, Math.round((r.lastAt - r.firstAt) / 60_000))} min · ${prox(r.proximity)}`, `${r.minutes} వేర్వేరు నిమిషాల్లో కనిపించింది · ${prox(r.proximity)}`, `${r.minutes} अलग मिनटों में दिखा · ${prox(r.proximity)}`)}
                {r.movedM ? tr(` · you moved ${r.movedM} m`, ` · మీరు ${r.movedM} మీ కదిలారు`, ` · आप ${r.movedM} मी चलीं`) : ''}
              </T>
              <T v="caption" muted>{`${r.info?.maker ? `${r.info.maker} · ` : ''}${r.strongestRssi} dBm · ${tr('first', 'మొదట', 'पहली बार')} ${clock(r.firstAt)} · ${tr('last', 'చివర', 'आख़िरी')} ${clock(r.lastAt)} · ${tr('confidence', 'నమ్మకం', 'भरोसा')} ${conf(r.info?.confidence ?? 'high')}${r.info?.detail ? ` · ${r.info.detail}` : ''}`}</T>
              <Row>
                {r.verdict !== 'nearby' ? <Button small kind="soft" icon="lock.shield" title={tr('Save evidence', 'సాక్ష్యం సేవ్', 'सबूत सेव करें')}
                  onPress={() => router.navigate({ pathname: '/(tabs)/sakhi/vault', params: { note: evidenceText(r) } } as never, { withAnchor: true })} /> : null}
                <Button small kind="ghost" title={tr('This is mine', 'ఇది నాదే', 'यह मेरा है')} onPress={() => markMine(r.key)} />
              </Row>
            </View>
          ))}
        </Card>
      ) : s.running ? (
        <Card><T muted>{tr('No trackers yet. Keep the app open; tags advertise every few seconds.', 'ఇంకా ట్రాకర్లు లేవు. యాప్ తెరిచి ఉంచండి.', 'अभी कोई ट्रैकर नहीं। ऐप खुला रखें।')}</T></Card>
      ) : null}

      {s.others.length ? (
        <Card>
          <T w="bold">{tr('Other Bluetooth devices nearby', 'దగ్గరలోని ఇతర బ్లూటూత్ పరికరాలు', 'आसपास के अन्य ब्लूटूथ डिवाइस')}</T>
          <T v="small" muted>{tr('Not known trackers: phones, earbuds, watches and other gadgets, with the name they broadcast.', 'తెలిసిన ట్రాకర్లు కావు: ఫోన్లు, ఇయర్‌బడ్స్, వాచీలు వంటివి.', 'ज्ञात ट्रैकर नहीं: फ़ोन, ईयरबड, घड़ियाँ आदि।')}</T>
          {s.others.slice(0, 15).map((o) => (
            <View key={o.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line2, gap: 2 }}>
              <Row>
                <T v="small" w="semi" style={{ flex: 1 }}>{o.info.confidence === 'low' ? tr('Unknown Bluetooth device', 'తెలియని బ్లూటూత్ పరికరం', 'अज्ञात ब्लूटूथ डिवाइस') : o.info.label}</T>
                <T v="caption" muted>{`${o.rssi} dBm · ${proxOf(o.rssi)}`}</T>
              </Row>
              <T v="caption" muted>{`${o.info.maker ?? tr('maker not broadcast', 'తయారీదారు తెలియదు', 'निर्माता अज्ञात')} · ${tr('first', 'మొదట', 'पहली बार')} ${clock(o.firstAt)} · ${tr('last', 'చివర', 'आख़िरी')} ${clock(o.lastAt)} · ${tr('confidence', 'నమ్మకం', 'भरोसा')} ${conf(o.info.confidence)}${o.info.detail ? ` · ${o.info.detail}` : ''}`}</T>
            </View>
          ))}
        </Card>
      ) : null}

      {watch.length && !following.length ? <Note icon="eye" text={tr('"Keep watching" means a tag stayed near you for a few minutes. Keep scanning while you move: if it is still there after 10+ minutes in a new place, it will show "Following you".', '"గమనిస్తూ ఉండండి" అంటే కొన్ని నిమిషాలు దగ్గర ఉంది. కదులుతూ స్కాన్ కొనసాగించండి.', '"नज़र रखें" का मतलब टैग कुछ मिनट पास रहा। चलते हुए स्कैन जारी रखें।')} /> : null}

      {ios ? (
        <Card>
          <Row><Icon name="apple.logo" size={16} color={c.ink} /><T w="bold" style={{ flex: 1 }}>{tr('AirTags on iPhone', 'iPhoneలో AirTag', 'iPhone पर AirTag')}</T></Row>
          <T v="small" color={c.ink2}>{tr('iOS hides most AirTag signals from apps, so this scan mostly finds Tile, SmartTag, Chipolo and Google tags. Your iPhone itself alerts you with "AirTag Found Moving With You". Keep it on:', 'iOS చాలా AirTag సిగ్నల్‌లను యాప్‌లకు చూపదు. మీ iPhone స్వయంగా "AirTag Found Moving With You" అని హెచ్చరిస్తుంది. దీన్ని ఆన్‌లో ఉంచండి:', 'iOS ज़्यादातर AirTag सिग्नल ऐप से छिपाता है। आपका iPhone ख़ुद "AirTag Found Moving With You" अलर्ट देता है। इसे चालू रखें:')}</T>
          <Steps items={[
            tr('Settings → Privacy & Security → Location Services → System Services → Find My iPhone: on', 'సెట్టింగ్స్ → గోప్యత → లొకేషన్ సర్వీసెస్ → సిస్టమ్ సర్వీసెస్ → Find My iPhone: ఆన్', 'सेटिंग्स → प्राइवेसी → लोकेशन सर्विसेज़ → सिस्टम सर्विसेज़ → Find My iPhone: चालू'),
            tr('Find My app → Me → Notifications → Tracking Notifications: on', 'Find My యాప్ → Me → Tracking Notifications: ఆన్', 'Find My ऐप → Me → Tracking Notifications: चालू'),
            tr('Bluetooth on, Airplane mode off', 'బ్లూటూత్ ఆన్, ఎయిర్‌ప్లేన్ మోడ్ ఆఫ్', 'ब्लूटूथ चालू, एयरप्लेन मोड बंद'),
          ]} />
          <Button small kind="soft" icon="gearshape" title={tr('Open Settings', 'సెట్టింగ్స్ తెరవండి', 'सेटिंग्स खोलें')} onPress={() => Linking.openSettings()} />
        </Card>
      ) : (
        <Note icon="info.circle" text={tr('Android also has its own check: Settings → Safety & emergency → Unknown tracker alerts. Keep it on; this scan adds a live view.', 'Androidలో కూడా: సెట్టింగ్స్ → Safety & emergency → Unknown tracker alerts. దీన్ని ఆన్‌లో ఉంచండి.', 'Android में भी: सेटिंग्स → Safety & emergency → Unknown tracker alerts। इसे चालू रखें।')} />
      )}

      <Line boxed icon="lock.shield" title={tr('Phone Privacy Check', 'ఫోన్ గోప్యత తనిఖీ', 'फ़ोन प्राइवेसी जाँच')} sub={tr('Is someone watching through your phone?', 'ఫోన్ ద్వారా ఎవరైనా గమనిస్తున్నారా?', 'क्या कोई फ़ोन से नज़र रख रहा है?')} onPress={() => router.navigate('/(tabs)/more/private/privacy-check', { withAnchor: true })} />
      <Note text={tr('Passive Bluetooth scanning cannot identify every tracker, and a device being nearby does not prove it is following you. Names come from what each device broadcasts.', 'బ్లూటూత్ స్కాన్ ప్రతి ట్రాకర్‌ను గుర్తించలేదు; దగ్గరగా ఉండటం వెంటాడుతోందని రుజువు కాదు.', 'ब्लूटूथ स्कैन हर ट्रैकर नहीं पहचान सकता; पास होना पीछा करने का सबूत नहीं है।')} />
      <Note text={tr('Scanning runs only while this app is open. It cannot see a tracker that is switched off, or GPS trackers that use a SIM. Your own tags may show up: tap "This is mine".', 'యాప్ తెరిచి ఉన్నప్పుడే స్కాన్ పనిచేస్తుంది. ఆఫ్ అయిన ట్రాకర్లు, SIM ఉన్న GPS ట్రాకర్లు కనిపించవు.', 'स्कैन ऐप खुला रहने पर ही चलता है। बंद ट्रैकर या SIM वाले GPS ट्रैकर नहीं दिखते।')} />
      {mine ? <Button small kind="ghost" title={tr(`Show ${mine} tag(s) I marked as mine`, `నాదిగా గుర్తించిన ${mine} ట్యాగ్‌లు చూపు`, `मेरे ${mine} टैग फिर दिखाएँ`)} onPress={forgetMine} /> : null}
      {demo ? <Button small kind="ghost" icon="theatermasks" title={tr('Show an example (demo)', 'ఉదాహరణ చూపు (డెమో)', 'उदाहरण दिखाएँ (डेमो)')} onPress={loadExample} /> : null}
      <AskSakhi feature="tracker-scan" />
    </Page>
  );
}
