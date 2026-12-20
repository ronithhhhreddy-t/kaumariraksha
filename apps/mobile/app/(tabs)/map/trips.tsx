// Live Trips + Cab Tracking (one screen): the arrival timer that is really running, and a vehicle log she can
// share. No ride-hailing or cab-GPS integration exists, so the app never shows a "live cab" — it shows what she
// logged, when, and who she shared it with.
import { useState } from 'react';
import { TextInput, Share, Alert, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { cleanPlate, isValidPlate, remainingMs } from '@mother/core';
import { Card, T, Row, Button } from '../../../src/ui';
import { Page, Line, Pill, Note, Divider } from '../../../src/nav/kit';
import { useStore, update, uid } from '../../../src/state/store';
import { useT, useTheme, radii } from '../../../src/theme';

export default function Trips() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const router = useRouter();
  const { tr } = useT();
  const { c } = useTheme();
  const s = useStore((x) => ({ trips: x.trips, arrival: x.arrival, contacts: x.contacts, name: x.profile.name }));
  const [plate, setPlate] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [to, setTo] = useState('');
  const [kind, setKind] = useState<'cab' | 'auto' | 'bus' | 'walk'>(params.mode === 'cab' ? 'cab' : 'auto');
  const p = cleanPlate(plate);
  const ok = kind === 'walk' || isValidPlate(p);
  const running = s.arrival?.status === 'running';
  const active = s.trips.filter((t) => !t.endedAt);
  const log = async () => {
    if (!ok) { Alert.alert(tr('Check the number plate', 'నంబర్ ప్లేట్ సరిచూడండి', 'नंबर प्लेट जाँचें'), tr('Example: AP 31 TX 1234', 'ఉదా: AP 31 TX 1234', 'उदाहरण: AP 31 TX 1234')); return; }
    const trip = { id: uid('t_'), kind, plate: kind === 'walk' ? '' : p, vehicle: vehicle.slice(0, 60), to: to.slice(0, 60), startedAt: Date.now(), endedAt: null, sharedWith: [] as string[] };
    update((x) => ({ trips: [trip, ...x.trips].slice(0, 50) }), { now: true });
    setPlate(''); setVehicle('');
    const msg = `${s.name || 'I'}: ${tr('travelling by', 'ప్రయాణం', 'यात्रा')} ${kind}${trip.plate ? ` ${trip.plate}` : ''}${trip.vehicle ? ` (${trip.vehicle})` : ''}${trip.to ? ` → ${trip.to}` : ''} · ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
    const r = await Share.share({ message: msg }).catch(() => null);
    if (r?.action === Share.sharedAction) update((x) => ({ trips: x.trips.map((t) => (t.id === trip.id ? { ...t, sharedWith: ['shared from share sheet'] } : t)) }), { now: true });
  };
  return (
    <Page title={params.mode === 'cab' ? tr('Cab Tracking', 'క్యాబ్ ట్రాకింగ్', 'कैब ट्रैकिंग') : tr('Live Trips', 'లైవ్ ప్రయాణాలు', 'लाइव यात्राएँ')}>
      <Card onPress={() => router.navigate('/(tabs)/protect/walk?mode=arrival', { withAnchor: true })}>
        <Row><T w="bold" style={{ flex: 1 }}>{tr('Arrival timer', 'చేరిక టైమర్', 'पहुँच टाइमर')}</T><Pill tone={running ? 'ok' : 'muted'} text={running ? tr('Running', 'నడుస్తోంది', 'चल रहा') : tr('Not running', 'లేదు', 'बंद')} /></Row>
        <T v="small" muted>{running ? `${s.arrival!.dest} · ${Math.ceil(remainingMs(s.arrival!, Date.now()) / 60000)} min ${tr('left', 'మిగిలింది', 'बाकी')}` : tr('Start one so your contacts are alerted if you don’t arrive.', 'చేరకపోతే మీ వాళ్లకు తెలిసేలా టైమర్ మొదలుపెట్టండి.', 'न पहुँचने पर संपर्कों को सूचना के लिए टाइमर शुरू करें।')}</T>
      </Card>
      <Card onPress={() => router.navigate('/(tabs)/map/zones' as never, { withAnchor: true })}>
        <Row><T w="bold" style={{ flex: 1 }}>{tr('Safety zones near you', 'దగ్గరి భద్రతా జోన్లు', 'पास के सुरक्षा ज़ोन')}</T><Pill tone="info" text={tr('New', 'కొత్తది', 'नया')} /></Row>
        <T v="small" muted>{tr('Low, medium and higher-risk spots around you, with the evidence for each.', 'మీ చుట్టూ తక్కువ, మధ్యస్థ, ఎక్కువ ప్రమాద ప్రదేశాలు, ఆధారాలతో.', 'आपके आसपास कम, मध्यम और ज़्यादा जोखिम वाली जगहें, सबूत के साथ।')}</T>
      </Card>
      <Card onPress={() => router.navigate('/(tabs)/map/ride', { withAnchor: true })}>
        <Row><T w="bold" style={{ flex: 1 }}>{tr('Cab Safety: photo + plate', 'క్యాబ్ భద్రత: ఫోటో + ప్లేట్', 'कैब सुरक्षा: फ़ोटो + प्लेट')}</T><Pill tone="info" text={tr('New', 'కొత్తది', 'नया')} /></Row>
        <T v="small" muted>{tr('Photograph the cab; the plate is read on this phone and texted to your contacts.', 'క్యాబ్ ఫోటో తీయండి; ప్లేట్ చదివి మీ కాంటాక్టులకు SMS వెళ్తుంది.', 'कैब की फ़ोटो लें; प्लेट पढ़कर संपर्कों को SMS जाता है।')}</T>
      </Card>
      <Card>
        <T w="bold">{tr('Log the vehicle', 'వాహనం నమోదు', 'वाहन दर्ज करें')}</T>
        <Row>{(['cab', 'auto', 'bus', 'walk'] as const).map((k) => <Button key={k} small kind={kind === k ? 'primary' : 'soft'} title={{ cab: tr('Cab', 'క్యాబ్', 'कैब'), auto: tr('Auto', 'ఆటో', 'ऑटो'), bus: tr('Bus', 'బస్సు', 'बस'), walk: tr('Walk', 'నడక', 'पैदल') }[k]} onPress={() => setKind(k)} style={{ flex: 1 }} />)}</Row>
        {kind !== 'walk' ? (
          <View style={{ gap: 6 }}>
            <TextInput value={plate} onChangeText={setPlate} autoCapitalize="characters" placeholder="AP 31 TX 1234" placeholderTextColor={c.muted} style={{ backgroundColor: c.surface2, borderRadius: radii.md, padding: 12, color: c.ink, fontSize: 18, fontWeight: '700', letterSpacing: 1 }} accessibilityLabel="Number plate" />
            {plate ? <T v="caption" color={ok ? c.success : c.warning}>{ok ? `✓ ${p}` : tr('Not a valid Indian plate yet', 'సరైన ప్లేట్ కాదు', 'अभी सही प्लेट नहीं')}</T> : null}
            <TextInput value={vehicle} onChangeText={setVehicle} placeholder={tr('Colour / model / driver name (optional)', 'రంగు / మోడల్ / డ్రైవర్ (ఐచ్ఛికం)', 'रंग / मॉडल / ड्राइवर (वैकल्पिक)')} placeholderTextColor={c.muted} style={{ backgroundColor: c.surface2, borderRadius: radii.md, padding: 12, color: c.ink, fontSize: 15 }} />
          </View>
        ) : null}
        <TextInput value={to} onChangeText={setTo} placeholder={tr('Going to (optional)', 'వెళ్ళేది (ఐచ్ఛికం)', 'जा रही हैं (वैकल्पिक)')} placeholderTextColor={c.muted} style={{ backgroundColor: c.surface2, borderRadius: radii.md, padding: 12, color: c.ink, fontSize: 15 }} />
        <Button title={tr('Log and share', 'నమోదు చేసి షేర్', 'दर्ज करें और शेयर')} icon="square.and.arrow.up" onPress={log} disabled={!ok} />
      </Card>
      {s.trips.length ? (
        <Card>
          <T w="bold">{tr('Your trips', 'మీ ప్రయాణాలు', 'आपकी यात्राएँ')}</T>
          {s.trips.slice(0, 8).map((t, i) => (
            <View key={t.id}>{i ? <Divider /> : null}
              <Line icon={t.kind === 'walk' ? 'figure.walk' : t.kind === 'bus' ? 'bus' : 'car.fill'} title={`${t.plate || t.kind}${t.to ? ` → ${t.to}` : ''}`} sub={`${new Date(t.startedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}${t.sharedWith.length ? ` · ${tr('shared', 'షేర్ చేశారు', 'साझा')}` : ` · ${tr('not shared', 'షేర్ చేయలేదు', 'साझा नहीं')}`}`}
                right={t.endedAt ? <Pill tone="muted" text={tr('Ended', 'ముగిసింది', 'समाप्त')} /> : <Button small kind="soft" title={tr('Arrived', 'చేరాను', 'पहुँच गई')} onPress={() => update((x) => ({ trips: x.trips.map((y) => (y.id === t.id ? { ...y, endedAt: Date.now() } : y)) }), { now: true })} />} />
            </View>
          ))}
        </Card>
      ) : null}
      <Note text={tr(`Active: ${active.length}. Your live position goes to contacts only during an SOS (and, with the server, through a tracking link). No cab company or GPS feed is connected, so the app does not show the cab moving.`, `యాక్టివ్: ${active.length}. SOS సమయంలోనే మీ లైవ్ స్థానం కాంటాక్టులకు వెళ్తుంది. క్యాబ్ కంపెనీ / GPS ఫీడ్ కనెక్ట్ కాలేదు.`, `सक्रिय: ${active.length}। आपकी लाइव जगह सिर्फ़ SOS में संपर्कों को जाती है। कोई कैब कंपनी या GPS फ़ीड नहीं जुड़ी।`)} />
    </Page>
  );
}
