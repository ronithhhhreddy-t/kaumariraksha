// SOS — one screen for every kind of alert (Emergency, Silent and Medical used to be three menu items):
//   Loud    · hold 3 s: siren / spoken prompt, contacts + 112 per the plan below
//   Silent  · hold 3 s: no sound, no vibration, no screen change; contacts are alerted in the background
//   Medical · hold 3 s: ambulance first, her Medical ID goes with the alert
// The card under the button is the coordinator's own plan for the chosen kind on this phone right now (network,
// battery, contacts), so she sees exactly what will happen before she needs it. ?mode=silent|medical preselects.
import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { agent, reasonText } from '@mother/core';
import { Button, Card, T, Row, Hero } from '../../../src/ui';
import { HoldToSOS } from '../../../src/ui/sos-accessory';
import { useFingerDown } from '../../../src/ui/finger';
import { Page, Line, Pill, Note, Divider, Segmented } from '../../../src/nav/kit';
import { RelaySwitch } from '../../../src/ui/relay-switch';
import { useStore } from '../../../src/state/store';
import { envNow, trigger } from '../../../src/sos/engine';
import { useT, useTheme } from '../../../src/theme';
import { IOS } from '../../../src/platform/os';

type Mode = 'loud' | 'silent' | 'medical';

export default function SOS() {
  const router = useRouter();
  const { tr, lang } = useT();
  const { c } = useTheme();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'silent' || params.mode === 'medical' ? params.mode : 'loud');
  const s = useStore((x) => x);
  // A silent or duress SOS must stay invisible on this screen too (someone may be looking at her phone).
  const finger = useFingerDown();
  const live = s.incident && ['countdown', 'checkin', 'active'].includes(s.incident.phase) && !s.incident.silent && !s.incident.displayCancelled ? s.incident : null;
  const plan = agent.buildPlan({ kind: mode === 'medical' ? 'medical' : 'safety', silent: mode === 'silent', contacts: s.contacts, ladder: null }, envNow(s));
  const last = s.history.find((h) => !h.silent && !h.displayCancelled);

  const copy = {
    loud: { title: tr('Emergency SOS', 'అత్యవసర SOS', 'आपात SOS'), sub: tr('Texts your contacts your live location. Calling 112 is one tap.', 'మీ కాంటాక్టులకు లైవ్ లొకేషన్ SMS వెళ్తుంది. 112కి ఒక్క ట్యాప్‌తో కాల్.', 'आपके संपर्कों को लाइव लोकेशन SMS जाता है। 112 को कॉल एक टैप में।') },
    silent: { title: tr('Silent SOS', 'నిశ్శబ్ద SOS', 'साइलेंट SOS'), sub: tr('No sound, no vibration, nothing changes on screen.', 'శబ్దం లేదు, వైబ్రేషన్ లేదు, స్క్రీన్ మారదు.', 'न आवाज़, न कंपन, स्क्रीन पर कुछ नहीं बदलता।') },
    medical: { title: tr('Medical SOS', 'వైద్య SOS', 'मेडिकल SOS'), sub: tr('Ambulance first. Your Medical ID goes with the alert.', 'ముందు అంబులెన్స్. మీ మెడికల్ ID కూడా వెళ్తుంది.', 'पहले एम्बुलेंस। आपकी मेडिकल ID साथ जाती है।') },
  }[mode];

  return (
    <Page title="SOS">
      {live && !finger ? (
        <Hero g="rose" onPress={() => router.push('/sos')}>
          <T v="h2" color="#fff">{tr('SOS in progress', 'SOS జరుగుతోంది', 'SOS चालू है')}</T>
          <T color="#ffd6e6">{tr('Tap for every step and who has answered', 'ప్రతి అడుగు, ఎవరు స్పందించారో చూడండి', 'हर कदम और किसने जवाब दिया, देखें')}</T>
        </Hero>
      ) : null}

      <Segmented<Mode> label={tr('Kind of SOS', 'SOS రకం', 'SOS का प्रकार')} value={mode} onChange={setMode} options={[
        { key: 'loud', title: tr('Emergency', 'అత్యవసరం', 'आपात'), icon: 'light.beacon.max.fill' },
        { key: 'silent', title: tr('Silent', 'నిశ్శబ్దం', 'साइलेंट'), icon: 'bell.slash.fill' },
        { key: 'medical', title: tr('Medical', 'వైద్యం', 'मेडिकल'), icon: 'cross.case.fill' },
      ]} />

      {!live || finger ? (/* the button stays under her finger until she lifts it */
        <Card style={{ alignItems: 'center', paddingVertical: 28, gap: 12 }}>
          {mode === 'medical'
            ? <HoldToSOS key="medical" size={150} onFire={() => trigger('hold', { kind: 'medical' })} />
            : <HoldToSOS key={mode} size={150} silent={mode === 'silent'} />}
          <T v="h2" center>{copy.title}</T>
          <T v="small" muted center style={{ maxWidth: 280 }}>{copy.sub}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: mode === 'silent' ? c.ink2 : c.accent }} />
            <T v="caption" w="semi" color={c.ink2}>{tr('Hold for 3 seconds · a tap does nothing', '3 సెకన్లు నొక్కి ఉంచండి · తాకితే ఏమీ కాదు', '3 सेकंड दबाए रखें · छूने से कुछ नहीं होता')}</T>
          </View>
        </Card>
      ) : null}

      {mode === 'silent' ? (
        <Note icon="eye.slash" text={IOS
          ? tr('On iPhone, SMS can’t be sent silently: the server sends it if configured; otherwise the Apple Watch and the SOS sheet keep it ready.', 'iPhoneలో SMS నిశ్శబ్దంగా వెళ్లదు: సర్వర్ ఉంటే అది పంపుతుంది.', 'iPhone चुपचाप SMS नहीं भेज सकता: सर्वर हो तो वह भेजता है।')
          : tr('Nothing shows or sounds on this phone. Your trusted contacts are texted in the background if you allowed SMS.', 'ఈ ఫోన్‌లో ఏదీ కనిపించదు, వినిపించదు. SMSకి అనుమతిస్తే మీ వారికి బ్యాక్‌గ్రౌండ్‌లో సందేశం వెళ్తుంది.', 'इस फ़ोन पर न कुछ दिखता है न सुनाई देता है। SMS की अनुमति हो तो आपके लोगों को पीछे से संदेश जाता है।')} />
      ) : null}

      <Card>
        <Row><T w="bold" style={{ flex: 1 }}>{tr('What happens when you hold', 'నొక్కి ఉంచితే ఏమవుతుంది', 'दबाए रखने पर क्या होगा')}</T>{s.settings.demo ? <Pill tone="warn" text="TEST BUILD" /> : null}</Row>
        {plan.steps.map((st, i) => {
          const a = st.args as { name?: string; label?: string };
          const step = ({
            share_location: ['location.fill', tr('Share your live location', 'మీ లైవ్ లొకేషన్ పంపు', 'लाइव लोकेशन भेजें')],
            record_audio: ['mic.fill', tr('Record audio evidence', 'ఆడియో సాక్ష్యం రికార్డ్', 'ऑडियो सबूत रिकॉर्ड')],
            notify_backend: ['icloud.and.arrow.up', tr('Send to the server', 'సర్వర్‌కు పంపు', 'सर्वर को भेजें')],
            open_sms_composer: ['message.fill', tr(`SMS to ${a.name ?? 'contact 1'}`, `${a.name ?? 'కాంటాక్ట్'}కు SMS`, `${a.name ?? 'संपर्क'} को SMS`)],
            send_sms: ['message.fill', st.args.all ? tr('SMS to all trusted contacts', 'నమ్మకమైన వారందరికీ SMS', 'सभी भरोसेमंद लोगों को SMS') : tr(`SMS to ${a.name ?? 'contact 1'}`, `${a.name ?? 'కాంటాక్ట్'}కు SMS`, `${a.name ?? 'संपर्क'} को SMS`)],
            open_whatsapp: ['bubble.left.fill', tr(`WhatsApp to ${a.name ?? 'contact 1'}`, `${a.name ?? 'కాంటాక్ట్'}కు WhatsApp`, `${a.name ?? 'संपर्क'} को WhatsApp`)],
            call: ['phone.fill', tr(`Call ${a.label ?? '112'}`, `${a.label ?? '112'}కు కాల్`, `${a.label ?? '112'} पर कॉल`)],
            notify_watch: ['applewatch', tr('Show steps on Apple Watch', 'ఆపిల్ వాచ్‌లో చూపు', 'ऐपल वॉच पर दिखाएँ')],
            speak_prompt: ['speaker.wave.2.fill', tr('Say “Help is being called”', '“సహాయం వస్తోంది” అని వినిపించు', '“मदद बुलाई जा रही है” बोलें')],
            show_compass_to_help_point: ['location.north.line.fill', tr('Compass to the nearest help', 'దగ్గరి సహాయానికి దిక్సూచి', 'पास की मदद तक दिशा')],
            relay_ble: ['antenna.radiowaves.left.and.right', tr('Relay to nearby phones', 'దగ్గరి ఫోన్లకు', 'पास के फ़ोन तक')],
            siren: ['speaker.wave.3.fill', tr('Siren', 'సైరన్', 'सायरन')],
          } as const)[st.tool];
          if (!step) return null;
          return (
            <View key={st.id}>{i ? <Divider /> : null}
              <Line icon={step[0]} title={step[1]} sub={[reasonText(st.reason, lang).replace(/^[^—]*— /, ''), st.needsTap ? tr(IOS ? 'needs one tap from you (iPhone rule)' : 'needs one tap from you (Android rule)', 'మీ ఒక్క టాప్ అవసరం', 'आपका एक टैप चाहिए') : ''].filter(Boolean).join(' · ')} />
            </View>
          );
        })}
        {plan.notes.map((n) => <Note key={n} text={n} />)}
      </Card>

      <Card style={{ paddingVertical: 4, gap: 0 }}>
        <Line icon="person.2.fill" title={tr('Trusted contacts', 'నమ్మకమైన కాంటాక్టులు', 'भरोसेमंद संपर्क')} sub={s.contacts.map((x) => x.name).join(', ') || tr('Add someone who should be told', 'ఎవరికి తెలియాలో జోడించండి', 'किसे ख़बर होनी चाहिए, जोड़ें')} right={<Pill tone={s.contacts.length ? 'ok' : 'bad'} text={String(s.contacts.length)} />} onPress={() => router.navigate('/(tabs)/protect/contacts', { withAnchor: true })} />
        <Divider />
        <Line icon="bolt.shield" title={tr('Other ways to start SOS', 'SOS ప్రారంభించే ఇతర మార్గాలు', 'SOS शुरू करने के और तरीके')} sub={tr('Power button, shake, Apple Watch, code word', 'పవర్ బటన్, ఊపడం, వాచ్, కోడ్ పదం', 'पावर बटन, हिलाना, वॉच, कोड शब्द')} onPress={() => router.navigate('/(tabs)/protect/triggers', { withAnchor: true })} />
        {mode === 'medical' ? <><Divider /><Line icon="staroflife" title={tr('Medical ID', 'మెడికల్ ID', 'मेडिकल ID')} sub={tr('What the ambulance will see', 'అంబులెన్స్‌కు ఏం కనిపిస్తుంది', 'एम्बुलेंस को क्या दिखेगा')} onPress={() => router.navigate('/(tabs)/protect/medical', { withAnchor: true })} /></> : null}
        {last ? <><Divider /><Line icon="clock.arrow.circlepath" title={tr('Last SOS', 'చివరి SOS', 'पिछला SOS')} sub={`${new Date(last.startedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} · ${last.phase}${last.demo ? ` · ${tr('practice', 'ప్రాక్టీస్', 'अभ्यास')}` : ''}`} onPress={() => router.navigate('/(tabs)/protect/history', { withAnchor: true })} /></> : null}
      </Card>
      <Card>
        <T w="bold">{tr('Practice', 'ప్రాక్టీస్', 'अभ्यास')}</T>
        <T v="small" muted>{tr('See every step without sending anything. End it with your PIN.', 'ఏదీ పంపకుండా ప్రతి దశ చూడండి. మీ PINతో ఆపండి.', 'कुछ भेजे बिना हर कदम देखें। अपने PIN से रोकें।')}</T>
        <Button small kind="soft" icon="play.fill" title={tr('Start practice', 'ప్రాక్టీస్ మొదలు', 'अभ्यास शुरू')} onPress={() => { trigger('drill'); }} />
      </Card>
      <RelaySwitch />
      <Note icon="lock.shield" text={tr('Cancelling needs your normal PIN. The SOS PIN only pretends to cancel — the SOS keeps going silently.', 'రద్దుకు సాధారణ PIN కావాలి. SOS PIN రద్దు చేసినట్టు మాత్రమే చూపిస్తుంది — SOS నిశ్శబ్దంగా కొనసాగుతుంది.', 'रद्द करने के लिए सामान्य PIN चाहिए। SOS PIN सिर्फ़ रद्द दिखाता है — SOS चुपचाप चलता रहता है।')} />
    </Page>
  );
}
