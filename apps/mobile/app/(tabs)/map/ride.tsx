// Cab Safety: before (or just after) boarding, she photographs the cab. The phone reads the number plate on-device,
// she confirms or corrects it, adds what she wants (model, colour, driver, destination, expected arrival) and the
// details go by SMS to her trusted contacts with the boarding place. The photo stays encrypted in her vault.
// If she does not mark "Reached" by the expected time + 10 min she is asked if she is OK; an SOS during the ride
// carries the vehicle details. Nothing tracks the cab or the driver: this is a record of what she saw.
import { useEffect, useRef, useState } from 'react';
import { TextInput, View, Alert, Image } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { cleanPlate, isValidPlate, PLATE_CONFIDENT, type PlateCandidate } from '@mother/core';
import { Card, T, Row, Button } from '../../../src/ui';
import { Page, Line, Pill, Note, Divider } from '../../../src/nav/kit';
import { useStore } from '../../../src/state/store';
import { useT, useTheme, radii } from '../../../src/theme';
import { currentFix } from '../../../src/platform/location';
import { activeRide, endRide, readPlate, rideState, shareRide, startRide, storeVehiclePhoto, watchRideSms } from '../../../src/ride/rides';
import type { Ride } from '../../../src/ride/types';

const MINUTES = [15, 30, 45, 60, 90];

export default function RideScreen() {
  const router = useRouter();
  const { tr } = useT();
  const { c } = useTheme();
  const rides = useStore((s) => s.rides ?? []);
  const contacts = useStore((s) => s.contacts.length);
  const demo = useStore((s) => s.settings.demo);
  const [photo, setPhoto] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [cands, setCands] = useState<PlateCandidate[]>([]);
  const [ocrNote, setOcrNote] = useState('');
  const [plate, setPlate] = useState('');
  const [fromOcr, setFromOcr] = useState<PlateCandidate | null>(null);
  const [model, setModel] = useState('');
  const [colour, setColour] = useState('');
  const [vehNote, setVehNote] = useState('');
  const { photo: handed } = useLocalSearchParams<{ photo?: string }>();
  const took = useRef('');
  useEffect(() => { if (handed && took.current !== handed) { took.current = handed; void usePhoto(String(handed)); } }, [handed]);
  const [driver, setDriver] = useState('');
  const [dest, setDest] = useState('');
  const [notes, setNotes] = useState('');
  const [mins, setMins] = useState<number | null>(30);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { watchRideSms(); const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  const p = cleanPlate(plate);
  const plateOk = isValidPlate(p);
  const active = activeRide();
  const input = { backgroundColor: c.surface2, borderRadius: radii.md, padding: 12, color: c.ink, fontSize: 15 } as const;

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { Alert.alert(tr('Camera is off', 'కెమెరా అనుమతి లేదు', 'कैमरा अनुमति बंद'), tr('Allow the camera in Settings, or type the plate.', 'సెట్టింగ్స్‌లో అనుమతించండి, లేదా ప్లేట్ టైప్ చేయండి.', 'सेटिंग्स में अनुमति दें, या प्लेट टाइप करें।')); return; }
    const r = await ImagePicker.launchCameraAsync({ quality: 0.7, exif: false });
    if (r.canceled) return;
    await usePhoto(r.assets[0].uri);
  };
  // a photo from the camera, or handed over by Sakhi ("I'm getting into this cab")
  const usePhoto = async (uri: string) => {
    setPhoto(uri); setReading(true); setCands([]); setOcrNote('');
    const o = await readPlate(uri);
    setReading(false);
    setCands(o.candidates);
    if (o.error) setOcrNote(tr(`Could not read text (${o.error}). Type the plate.`, 'టెక్స్ట్ చదవలేకపోయాం. ప్లేట్ టైప్ చేయండి.', 'टेक्स्ट नहीं पढ़ पाए। प्लेट टाइप करें।'));
    else if (!o.candidates.length) setOcrNote(tr('No number plate found in the photo. Type it, or take a closer photo of the plate.', 'ఫోటోలో ప్లేట్ కనబడలేదు. టైప్ చేయండి లేదా దగ్గరగా ఫోటో తీయండి.', 'फ़ोटो में प्लेट नहीं मिली। टाइप करें या पास से फ़ोटो लें।'));
    const best = o.candidates[0];
    if (best) { setPlate(best.plate); setFromOcr(best); }
    // make / model only from a badge the phone read; colour is an estimate. Both are filled for her to check.
    const v = o.vehicle;
    const found: string[] = [];
    if (v?.model || v?.make) { setModel((m) => m || [v.make, v.model].filter(Boolean).join(' ')); found.push(tr(`model from the badge "${v.seen.join(' ').toUpperCase()}"`, `బ్యాడ్జ్ నుండి మోడల్`, `बैज से मॉडल`)); }
    if (o.colour && o.colour.confidence >= 0.3) { setColour((c0) => c0 || o.colour!.name); found.push(tr('colour estimated from the photo', 'ఫోటో నుండి రంగు అంచనా', 'फ़ोटो से रंग का अंदाज़ा')); }
    if (found.length) setVehNote(`${tr('Filled in', 'నింపాం', 'भरा गया')}: ${found.join(' · ')}. ${tr('Check them; change anything that is wrong.', 'సరిచూడండి; తప్పుంటే మార్చండి.', 'जाँचें; ग़लत हो तो बदलें।')}`);
    else setVehNote(tr('Model not read: no badge was visible. Type it if you know it.', 'మోడల్ చదవలేదు. తెలిస్తే టైప్ చేయండి.', 'मॉडल नहीं पढ़ा गया। पता हो तो टाइप करें।'));
  };

  const start = async () => {
    if (!plateOk) { Alert.alert(tr('Check the number plate', 'నంబర్ ప్లేట్ సరిచూడండి', 'नंबर प्लेट जाँचें'), tr('Example: AP 31 TX 1234', 'ఉదా: AP 31 TX 1234', 'उदाहरण: AP 31 TX 1234')); return; }
    setBusy(true);
    try {
      const fix = await currentFix(5000);
      const boarding = fix ? { lat: fix.lat, lng: fix.lng, acc: fix.acc ?? null, demo: fix.demo } : null;
      const draftId = `${Date.now()}`;
      const photoVaultId = photo ? await storeVehiclePhoto(photo, draftId, boarding) : null;
      const ride = startRide({
        plate: p, plateSource: fromOcr ? (fromOcr.plate === p ? 'ocr_confirmed' : 'ocr_corrected') : 'typed', ocrConfidence: fromOcr?.confidence ?? null,
        model: model.trim().slice(0, 60), colour: colour.trim().slice(0, 30), driverName: driver.trim().slice(0, 60), destination: dest.trim().slice(0, 120), notes: notes.trim().slice(0, 280),
        photoVaultId, boarding, startedAt: Date.now(), expectedArrivalAt: mins ? Date.now() + mins * 60_000 : null, shareWithSupport: false,
      });
      setPhoto(null); setCands([]); setPlate(''); setFromOcr(null); setModel(''); setColour(''); setVehNote(''); setDriver(''); setNotes('');
      if (contacts) await shareRide(ride.id).catch(() => Alert.alert(tr('Ride saved, text not sent', 'ప్రయాణం సేవ్ అయింది, SMS వెళ్ళలేదు', 'सफ़र सहेजा, SMS नहीं गया'), tr('Tap "Send again" on the ride.', 'ప్రయాణంలో "మళ్ళీ పంపు" నొక్కండి.', 'सफ़र में "फिर भेजें" दबाएँ।')));
    } finally { setBusy(false); }
  };

  return (
    <Page title={tr('Cab Safety', 'క్యాబ్ భద్రత', 'कैब सुरक्षा')} intro={tr('Photograph the cab, check the plate, and your trusted contacts get the details and where you boarded.', 'క్యాబ్ ఫోటో తీసి, ప్లేట్ సరిచూడండి. మీ నమ్మకమైన వాళ్లకు వివరాలు, ఎక్కిన చోటు వెళ్తాయి.', 'कैब की फ़ोटो लें, प्लेट जाँचें। भरोसेमंद लोगों को विवरण और चढ़ने की जगह जाएगी।')}>
      {active ? <ActiveRide r={active} now={now} onSos={() => router.navigate('/(tabs)/protect/sos', { withAnchor: true })} /> : null}

      {!active ? (
        <Card>
          <T w="bold">{tr('1 · Photo of the cab', '1 · క్యాబ్ ఫోటో', '1 · कैब की फ़ोटो')}</T>
          {photo ? <Image source={{ uri: photo }} style={{ width: '100%', height: 180, borderRadius: radii.md }} resizeMode="cover" accessibilityLabel="Cab photo" /> : null}
          <Button small kind={photo ? 'soft' : 'primary'} icon="camera.fill" title={photo ? tr('Retake photo', 'మళ్ళీ ఫోటో', 'फिर से फ़ोटो') : tr('Take photo of number plate', 'నంబర్ ప్లేట్ ఫోటో తీయండి', 'नंबर प्लेट की फ़ोटो लें')} onPress={takePhoto} disabled={reading} />
          {reading ? <T v="small" muted>{tr('Reading the plate on this phone…', 'ఈ ఫోన్‌లోనే ప్లేట్ చదువుతోంది…', 'इसी फ़ोन पर प्लेट पढ़ रहे हैं…')}</T> : null}
          {ocrNote ? <T v="small" color={c.warning}>{ocrNote}</T> : null}

          <T w="bold" style={{ marginTop: 6 }}>{tr('2 · Number plate (check it)', '2 · నంబర్ ప్లేట్ (సరిచూడండి)', '2 · नंबर प्लेट (जाँचें)')}</T>
          {cands.length > 1 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {cands.map((x) => <Button key={x.plate} small kind={x.plate === p ? 'primary' : 'ghost'} title={`${x.plate} · ${Math.round(x.confidence * 100)}%`} onPress={() => { setPlate(x.plate); setFromOcr(x); }} />)}
            </View>
          ) : null}
          <TextInput importantForAutofill="no" autoComplete="off" value={plate} onChangeText={setPlate} autoCapitalize="characters" placeholder="AP 31 TX 1234" placeholderTextColor={c.muted} style={{ ...input, fontSize: 20, fontWeight: '700', letterSpacing: 1 }} accessibilityLabel="Number plate" />
          {fromOcr && fromOcr.plate === p ? (
            <T v="caption" color={fromOcr.confidence >= PLATE_CONFIDENT ? c.success : c.warning}>
              {fromOcr.confidence >= PLATE_CONFIDENT
                ? tr(`Read from the photo (${Math.round(fromOcr.confidence * 100)}%). Compare it with the real plate before you go.`, `ఫోటో నుండి చదివింది (${Math.round(fromOcr.confidence * 100)}%). అసలు ప్లేట్‌తో పోల్చండి.`, `फ़ोटो से पढ़ा (${Math.round(fromOcr.confidence * 100)}%)। असली प्लेट से मिलाएँ।`)
                : tr(`Not sure (${Math.round(fromOcr.confidence * 100)}%): some letters may be wrong. Please correct it.`, `ఖచ్చితంగా లేదు (${Math.round(fromOcr.confidence * 100)}%). సరిచేయండి.`, `पक्का नहीं (${Math.round(fromOcr.confidence * 100)}%)। कृपया सुधारें।`)}
            </T>
          ) : plate ? <T v="caption" color={plateOk ? c.success : c.warning}>{plateOk ? `✓ ${p}` : tr('Not a valid Indian plate yet', 'సరైన ప్లేట్ కాదు', 'अभी सही प्लेट नहीं')}</T> : null}

          <T w="bold" style={{ marginTop: 6 }}>{tr('3 · Details (optional)', '3 · వివరాలు (ఐచ్ఛికం)', '3 · विवरण (वैकल्पिक)')}</T>
          <Row>
            <TextInput importantForAutofill="no" autoComplete="off" value={model} onChangeText={setModel} placeholder={tr('Model (Dzire)', 'మోడల్', 'मॉडल')} placeholderTextColor={c.muted} style={{ ...input, flex: 1 }} />
            <TextInput importantForAutofill="no" autoComplete="off" value={colour} onChangeText={setColour} placeholder={tr('Colour', 'రంగు', 'रंग')} placeholderTextColor={c.muted} style={{ ...input, flex: 1 }} />
          </Row>
          {vehNote ? <T v="caption" muted>{vehNote}</T> : null}
          {!model ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {['Dzire', 'Etios', 'Ertiga', 'Innova', 'Wagon R', 'Swift', 'Aura', 'Xcent', 'Auto-rickshaw'].map((m) => (
                <Button key={m} small kind="soft" title={m} onPress={() => setModel(m)} />
              ))}
            </View>
          ) : null}
          <TextInput importantForAutofill="no" autoComplete="off" value={driver} onChangeText={setDriver} placeholder={tr('Driver name (from the app)', 'డ్రైవర్ పేరు', 'ड्राइवर का नाम')} placeholderTextColor={c.muted} style={input} />
          <TextInput importantForAutofill="no" autoComplete="off" value={dest} onChangeText={setDest} placeholder={tr('Going to', 'వెళ్ళేది', 'जा रही हैं')} placeholderTextColor={c.muted} style={input} />
          <TextInput importantForAutofill="no" autoComplete="off" value={notes} onChangeText={setNotes} placeholder={tr('Notes (booking id, anything odd)', 'గమనికలు', 'नोट्स')} placeholderTextColor={c.muted} style={input} />
          <T v="small" w="semi">{tr('Expected to reach in', 'చేరడానికి సమయం', 'पहुँचने का समय')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {MINUTES.map((m) => <Button key={m} small kind={mins === m ? 'primary' : 'soft'} title={`${m} min`} onPress={() => setMins(m)} />)}
            <Button small kind={mins === null ? 'primary' : 'soft'} title={tr('No timer', 'టైమర్ వద్దు', 'टाइमर नहीं')} onPress={() => setMins(null)} />
          </View>
          <Button icon="paperplane.fill" title={contacts ? tr('Start ride and text my contacts', 'ప్రయాణం మొదలు, కాంటాక్టులకు SMS', 'सफ़र शुरू, संपर्कों को SMS') : tr('Start ride (no contacts yet)', 'ప్రయాణం మొదలు', 'सफ़र शुरू')} onPress={start} disabled={!plateOk || busy} />
          {!contacts ? <Button small kind="ghost" title={tr('Add trusted contacts', 'కాంటాక్టులు జోడించండి', 'संपर्क जोड़ें')} onPress={() => router.navigate('/(tabs)/protect/contacts', { withAnchor: true })} /> : null}
          {demo ? <T v="caption" muted>{tr('Demo mode: nothing is texted to anyone.', 'డెమో: ఎవరికీ SMS వెళ్ళదు.', 'डेमो: किसी को SMS नहीं जाएगा।')}</T> : null}
        </Card>
      ) : null}

      {rides.filter((r) => r.id !== active?.id).length ? (
        <Card>
          <T w="bold">{tr('Past rides', 'గత ప్రయాణాలు', 'पिछली यात्राएँ')}</T>
          {rides.filter((r) => r.id !== active?.id).slice(0, 10).map((r, i) => (
            <View key={r.id}>{i ? <Divider /> : null}
              <Line icon="car.fill" title={`${r.plate}${r.model ? ` · ${r.model}` : ''}${r.colour ? ` · ${r.colour}` : ''}`} sub={`${new Date(r.startedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}${r.destination ? ` → ${r.destination}` : ''}${r.photoVaultId ? ` · ${tr('photo in vault', 'ఫోటో వాల్ట్‌లో', 'फ़ोटो वॉल्ट में')}` : ''}`}
                right={<Pill tone={r.status === 'sos' ? 'bad' : 'muted'} text={r.status === 'sos' ? 'SOS' : r.status === 'cancelled' ? tr('Cancelled', 'రద్దు', 'रद्द') : tr('Reached', 'చేరారు', 'पहुँचीं')} />} />
            </View>
          ))}
        </Card>
      ) : null}
      <Note text={tr('This records what you saw and where you boarded. It does not track the cab or the driver, and it does not inform the police. In danger, press SOS or call 112.', 'ఇది మీరు చూసిన వివరాలు, ఎక్కిన చోటు మాత్రమే నమోదు చేస్తుంది. క్యాబ్‌ను / డ్రైవర్‌ను ట్రాక్ చేయదు, పోలీసులకు తెలియజేయదు. ప్రమాదంలో SOS నొక్కండి లేదా 112కు కాల్ చేయండి.', 'यह सिर्फ़ आपने जो देखा और कहाँ चढ़ीं, वह दर्ज करता है। कैब या ड्राइवर को ट्रैक नहीं करता, पुलिस को सूचना नहीं देता। ख़तरे में SOS दबाएँ या 112 पर कॉल करें।')} />
    </Page>
  );
}

function ActiveRide({ r, now, onSos }: { r: Ride; now: number; onSos: () => void }) {
  const { tr } = useT();
  const { c } = useTheme();
  const st = rideState(r, now);
  const left = r.expectedArrivalAt ? Math.round((r.expectedArrivalAt - now) / 60_000) : null;
  const label = (x: Ride['shares'][number]['status']) => ({ queued: tr('Waiting for network', 'నెట్‌వర్క్ కోసం', 'नेटवर्क का इंतज़ार'), sent_to_carrier: tr('Sent (delivery not yet reported)', 'పంపబడింది', 'भेजा गया'), delivered: tr('Delivered', 'అందింది', 'पहुँचा'), failed: tr('Failed', 'విఫలం', 'विफल'), skipped: tr('Skipped', 'వదిలేశారు', 'छोड़ा'), not_sent: tr('Not sent', 'పంపలేదు', 'नहीं भेजा') }[x]);
  return (
    <Card>
      <Row><T w="bold" style={{ flex: 1 }}>{tr('On a ride', 'ప్రయాణంలో ఉన్నారు', 'सफ़र में')}</T><Pill tone={st === 'overdue' || r.status === 'sos' ? 'bad' : 'ok'} text={r.status === 'sos' ? 'SOS' : st === 'overdue' ? tr('Late', 'ఆలస్యం', 'देर') : tr('Active', 'యాక్టివ్', 'सक्रिय')} /></Row>
      <T v="title" w="bold">{r.plate}</T>
      <T v="small" muted>{[r.model, r.colour, r.driverName && `${tr('Driver', 'డ్రైవర్', 'ड्राइवर')}: ${r.driverName}`, r.destination && `→ ${r.destination}`].filter(Boolean).join(' · ')}</T>
      {left != null ? <T v="small" color={st === 'overdue' ? c.accent : c.ink}>{st === 'overdue' ? tr('You were expected to arrive by now. Are you OK?', 'మీరు ఇప్పటికే చేరాల్సింది. మీరు బాగున్నారా?', 'आपको अब तक पहुँच जाना था। आप ठीक हैं?') : left >= 0 ? tr(`Expected in ${left} min`, `${left} నిమిషాల్లో చేరాలి`, `${left} मिनट में पहुँचना है`) : tr('A little late', 'కొంచెం ఆలస్యం', 'थोड़ी देर')}</T> : null}
      {r.boarding ? null : <T v="caption" color={c.warning}>{tr('Boarding location was not available.', 'ఎక్కిన చోటు దొరకలేదు.', 'चढ़ने की जगह नहीं मिली।')}</T>}
      {r.shares.length ? r.shares.map((x) => <T key={x.key} v="caption" muted>{`${x.name}: ${label(x.status)}${x.detail && x.status !== 'sent_to_carrier' ? ` · ${x.detail}` : ''}`}</T>) : <T v="caption" muted>{tr('Not sent to anyone yet.', 'ఇంకా ఎవరికీ పంపలేదు.', 'अभी किसी को नहीं भेजा।')}</T>}
      <Row>
        <Button small kind="primary" icon="checkmark" title={tr('I have reached', 'చేరాను', 'पहुँच गई')} onPress={() => endRide(r.id, 'arrived')} style={{ flex: 1 }} />
        <Button small kind="accent" icon="sos" title="SOS" onPress={onSos} style={{ flex: 1 }} />
      </Row>
      <Row>
        <Button small kind="ghost" title={tr('Send again', 'మళ్ళీ పంపు', 'फिर भेजें')} onPress={() => void shareRide(r.id)} style={{ flex: 1 }} />
        <Button small kind="ghost" title={tr('Cancel ride', 'రద్దు', 'रद्द करें')} onPress={() => endRide(r.id, 'cancelled')} style={{ flex: 1 }} />
      </Row>
    </Card>
  );
}
