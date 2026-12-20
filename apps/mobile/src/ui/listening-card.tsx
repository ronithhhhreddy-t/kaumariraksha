// "Sakhi while the screen is off" and "Send SOS audio to the support team": both off until she switches them on, with
// what they do, what they cost, and what is still missing on this phone (permission, battery setting, offline speech).
import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, View } from 'react-native';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import * as Notifications from 'expo-notifications';
import { guardNative, smsNative, speechPacks, type GuardState, type SpeechSupport } from '../../modules/mother-native';
import { Card, T, Button } from './index';
import { Toggle, Line, Pill, Divider } from '../nav/kit';
import { useStore, setSettings } from '../state/store';
import { startScreenOff, stopScreenOff, onListening, type ListenStatus } from '../sos/listening';
import { evidenceUploadReady } from '../platform/evidence-upload';
import { useT } from '../theme';

export async function askSms(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return (await PermissionsAndroid.request('android.permission.SEND_SMS').catch(() => 'denied')) === 'granted';
}
const LANG = [['te-IN', 'తెలుగు'], ['hi-IN', 'हिन्दी'], ['en-IN', 'English']] as const;

export function ListeningCard() {
  const { tr } = useT();
  const on = useStore((s) => s.settings.screenOffListening);
  const lang = useStore((s) => s.settings.lang);
  const [st, setSt] = useState<ListenStatus | null>(null);
  const [guard, setGuard] = useState<GuardState | null>(null);
  const [packs, setPacks] = useState<SpeechSupport | null>(null);
  const [busy, setBusy] = useState(false);
  const look = useCallback(() => {
    try { setGuard(guardNative?.state() ?? null); } catch { /* */ }
    speechPacks?.support().then(setPacks).catch(() => {});
  }, []);
  useEffect(() => onListening(setSt), []);
  useEffect(() => { look(); const s = AppState.addEventListener('change', (a) => a === 'active' && look()); return () => s.remove(); }, [look]);
  if (!guardNative) return null;
  const flip = async (v: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (!v) { setSettings({ screenOffListening: false }); await stopScreenOff(); return; }
      let p = await getRecordingPermissionsAsync().catch(() => null);
      if (!p?.granted) p = await requestRecordingPermissionsAsync();
      await Notifications.requestPermissionsAsync().catch(() => null); // the permanent "listening" notice must be visible
      if (!p.granted) return;
      setSettings({ screenOffListening: true });
      await startScreenOff();
    } finally { setBusy(false); look(); }
  };
  const state = (k: string) => packs?.languages[k] ?? 'unknown';
  return (
    <Card>
      <Toggle icon="ear.fill" title={tr('Sakhi while the screen is off', 'స్క్రీన్ ఆఫ్‌లో సఖి', 'स्क्रीन बंद होने पर सखी')} value={on} onChange={flip}
        sub={tr('With the screen off, shout “help”, “kapadandi” or “bachao” to start a 5-second SOS countdown, say your code word for a silent SOS, or say “Sakhi” to talk.', 'స్క్రీన్ ఆఫ్‌లో “కాపాడండి”, “హెల్ప్” అని అరిస్తే 5 సెకన్ల SOS కౌంట్‌డౌన్; కోడ్ పదం చెప్తే నిశ్శబ్ద SOS; “సఖి” అంటే మాట్లాడవచ్చు.', 'स्क्रीन बंद होने पर “बचाओ” या “हेल्प” चिल्लाएँ तो 5 सेकंड का SOS काउंटडाउन; कोड शब्द से चुपचाप SOS; “सखी” कहकर बात करें।')} />
      <T v="caption" muted>{tr('The microphone stays on while the screen is off, and a notification shows it. Nothing is recorded or stored; words are checked and thrown away. It uses extra battery. After a phone restart, open the app once.', 'స్క్రీన్ ఆఫ్‌లో మైక్ ఆన్‌లో ఉంటుంది, నోటిఫికేషన్ కనిపిస్తుంది. ఏదీ రికార్డ్ కాదు. బ్యాటరీ ఎక్కువ వాడుతుంది. ఫోన్ రీస్టార్ట్ తర్వాత యాప్ ఒకసారి తెరవండి.', 'स्क्रीन बंद होने पर माइक चालू रहता है और सूचना दिखती है। कुछ रिकॉर्ड नहीं होता। बैटरी ज़्यादा लगती है। फ़ोन रीस्टार्ट के बाद ऐप एक बार खोलें।')}</T>
      {on ? (
        <>
          <Divider />
          <Line icon="waveform" title={tr('Status', 'స్థితి', 'स्थिति')} sub={st?.error ?? undefined} right={<Pill tone={st?.on ? 'ok' : 'bad'} text={st?.on ? tr('Ready', 'సిద్ధం', 'तैयार') : tr('Not running', 'నడవడం లేదు', 'बंद है')} />} />
          {guard && !guard.batteryUnrestricted ? (
            <View style={{ gap: 6 }}>
              <T v="small">{tr('This phone may stop it to save battery. Allow unrestricted battery use for MOTHER:001.', 'బ్యాటరీ కోసం ఫోన్ దీన్ని ఆపవచ్చు. MOTHER:001కి అపరిమిత బ్యాటరీ అనుమతించండి.', 'बैटरी बचाने के लिए फ़ोन इसे रोक सकता है। MOTHER:001 को बिना रोक बैटरी की अनुमति दें।')}</T>
              <Button small kind="soft" icon="bolt.fill" title={tr('Battery setting', 'బ్యాటరీ సెట్టింగ్', 'बैटरी सेटिंग')} onPress={() => guardNative!.openSetting('battery')} />
            </View>
          ) : null}
          {guard && !guard.fullScreen ? <Button small kind="soft" icon="lock.shield" title={tr('Show countdown over the lock screen', 'లాక్ స్క్రీన్‌పై కౌంట్‌డౌన్ చూపు', 'लॉक स्क्रीन पर काउंटडाउन दिखाएँ')} onPress={() => guardNative!.openSetting('full-screen')} /> : null}
          <Divider />
          <T w="semi">{tr('Understanding speech without internet', 'ఇంటర్నెట్ లేకుండా మాట గుర్తింపు', 'बिना इंटरनेट आवाज़ समझना')}</T>
          {LANG.map(([k, name]) => (
            <Line key={k} icon="text.bubble" title={name} right={state(k) === 'available'
              ? <Button small kind="soft" title={tr('Download', 'డౌన్‌లోడ్', 'डाउनलोड')} onPress={() => { void speechPacks?.download(k); setTimeout(look, 4000); }} />
              : <Pill tone={state(k) === 'installed' ? 'ok' : 'muted'} text={state(k) === 'installed' ? tr('On this phone', 'ఫోన్‌లో ఉంది', 'फ़ोन पर है') : state(k) === 'downloading' ? tr('Downloading…', 'డౌన్‌లోడ్…', 'डाउनलोड हो रहा है…') : state(k) === 'unsupported' ? tr('Needs internet', 'ఇంటర్నెట్ కావాలి', 'इंटरनेट चाहिए') : '…'} />} />
          ))}
          {state(`${lang}-IN`) !== 'installed' && (state('en-IN') === 'installed' || state('hi-IN') === 'installed') ? (
            <T v="caption" muted>{tr('Without internet, help words are heard in the language that is on this phone. Say “help”.', 'ఇంటర్నెట్ లేనప్పుడు ఫోన్‌లో ఉన్న భాషలోనే సహాయ పదాలు వినబడతాయి. “హెల్ప్” అనండి.', 'बिना इंटरनेट मदद के शब्द उसी भाषा में सुने जाते हैं जो फ़ोन पर है। “हेल्प” कहिए।')}</T>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

export function EvidenceCard() {
  const { tr } = useT();
  const on = useStore((s) => s.settings.shareEvidence);
  const ready = evidenceUploadReady();
  return (
    <Card>
      <Toggle icon="waveform" title={tr('Send SOS audio to the support team', 'SOS ఆడియోను సహాయ బృందానికి పంపు', 'SOS ऑडियो सहायता टीम को भेजें')} value={on && ready} onChange={(v) => ready && setSettings({ shareEvidence: v })}
        sub={tr('Only during an SOS: the sound around you is recorded in 15-second clips and sent, encrypted, to the MOTHER:001 control room. A responder must give a reason to listen, and every play is logged.', 'SOS సమయంలో మాత్రమే: మీ చుట్టూ శబ్దం 15 సెకన్ల క్లిప్‌లుగా రికార్డై, ఎన్‌క్రిప్ట్ అయి MOTHER:001 కంట్రోల్ రూమ్‌కు వెళ్తుంది. వినాలంటే కారణం చెప్పాలి; ప్రతిసారీ నమోదవుతుంది.', 'सिर्फ़ SOS के दौरान: आसपास की आवाज़ 15 सेकंड के हिस्सों में रिकॉर्ड होकर, एन्क्रिप्ट होकर MOTHER:001 कंट्रोल रूम जाती है। सुनने के लिए कारण देना होता है और हर बार दर्ज होता है।')} />
      <T v="caption" muted>{!ready ? tr('Not available in this build: no evidence server is set up. Recordings stay in your vault.', 'ఈ బిల్డ్‌లో అందుబాటులో లేదు. రికార్డింగ్‌లు మీ వాల్ట్‌లో ఉంటాయి.', 'इस बिल्ड में उपलब्ध नहीं। रिकॉर्डिंग आपके वॉल्ट में रहती है।')
        : tr('Off: recordings stay in your vault on this phone. Clips are deleted from the server after 90 days.', 'ఆఫ్: రికార్డింగ్‌లు ఈ ఫోన్ వాల్ట్‌లోనే ఉంటాయి. సర్వర్‌లో 90 రోజుల తర్వాత తొలగిస్తాం.', 'बंद: रिकॉर्डिंग इसी फ़ोन के वॉल्ट में रहती है। सर्वर से 90 दिन बाद हटा दी जाती है।')}</T>
    </Card>
  );
}

/** Android: may this phone text her trusted contacts by itself during an SOS? */
export function SmsCard() {
  const { tr } = useT();
  const [ok, setOk] = useState<boolean | null>(null);
  const look = useCallback(() => { try { setOk(smsNative ? smsNative.status().permissionGranted : null); } catch { setOk(null); } }, []);
  useEffect(() => { look(); const s = AppState.addEventListener('change', (a) => a === 'active' && look()); return () => s.remove(); }, [look]);
  if (!smsNative) return null;
  return (
    <Card>
      <Line icon="message.fill" title={tr('Automatic SOS texts', 'ఆటోమేటిక్ SOS సందేశాలు', 'अपने आप SOS संदेश')} right={<Pill tone={ok ? 'ok' : 'bad'} text={ok ? tr('On', 'ఆన్', 'चालू') : tr('Off', 'ఆఫ్', 'बंद')} />}
        sub={tr('In an SOS this phone texts all your trusted contacts by itself, with your location. Your normal SMS charges apply.', 'SOSలో ఈ ఫోన్ మీ నమ్మకమైన వారందరికీ మీ లొకేషన్‌తో తానే SMS పంపుతుంది. మామూలు SMS ఛార్జీలు ఉంటాయి.', 'SOS में यह फ़ोन आपके सभी भरोसेमंद लोगों को लोकेशन के साथ खुद SMS भेजता है। सामान्य SMS शुल्क लगता है।')} />
      {ok === false ? <Button small title={tr('Allow', 'అనుమతించు', 'अनुमति दें')} onPress={async () => { if (!(await askSms())) guardNative?.openSetting('app'); look(); }} /> : null}
    </Card>
  );
}
