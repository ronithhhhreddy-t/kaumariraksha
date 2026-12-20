// Permissions: what MOTHER:001 may use, read live from iOS, why each one helps, and the honest next step —
// ask (first time) or open Settings (if blocked). Nothing is assumed granted.
import { useCallback, useEffect, useState } from 'react';
import { Linking, View, AppState } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as Contacts from 'expo-contacts';
import { Accelerometer } from 'expo-sensors';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { Card, Button } from '../../../../src/ui';
import { Page, Line, Pill, Divider, Note, AskSakhi } from '../../../../src/nav/kit';
import { useT } from '../../../../src/theme';
import { IOS } from '../../../../src/platform/os';
import { ListeningCard, SmsCard } from '../../../../src/ui/listening-card';

type St = 'granted' | 'denied' | 'undetermined' | 'unknown';
type P = { id: string; icon: 'location.fill' | 'location.circle.fill' | 'bell.fill' | 'mic.fill' | 'iphone.radiowaves.left.and.right' | 'person.crop.circle'; title: string; why: string; get: () => Promise<St>; ask: () => Promise<unknown> };
export default function Permissions() {
  const { tr } = useT();
  const perms: P[] = [
    { id: 'loc', icon: 'location.fill', title: tr('Location (while using)', 'లొకేషన్ (వాడుతున్నప్పుడు)', 'लोकेशन (इस्तेमाल के दौरान)'), why: tr('Nearest help, the safety score, and your position in an SOS.', 'దగ్గరి సహాయం, SOSలో మీ స్థానం.', 'पास की मदद और SOS में आपकी जगह।'), get: async () => (await Location.getForegroundPermissionsAsync()).status as St, ask: () => Location.requestForegroundPermissionsAsync() },
    { id: 'bg', icon: 'location.circle.fill', title: tr('Location (always)', 'లొకేషన్ (ఎల్లప్పుడూ)', 'लोकेशन (हमेशा)'), why: tr('Keeps sending your position during an SOS or Walk With Me when the phone is locked.', 'ఫోన్ లాక్ అయినా SOS సమయంలో స్థానం పంపుతుంది.', 'फ़ोन लॉक होने पर भी SOS में जगह भेजता है।'), get: async () => (await Location.getBackgroundPermissionsAsync()).status as St, ask: () => Location.requestBackgroundPermissionsAsync() },
    { id: 'notif', icon: 'bell.fill', title: tr('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ'), why: tr('“Are you okay?” check-ins, vaccine reminders, the battery-5% alert.', 'చెక్-ఇన్‌లు, టీకా రిమైండర్లు.', 'चेक-इन और टीके के रिमाइंडर।'), get: async () => (await Notifications.getPermissionsAsync()).status as St, ask: () => Notifications.requestPermissionsAsync() },
    { id: 'mic', icon: 'mic.fill', title: tr('Microphone & speech', 'మైక్ & మాట', 'माइक और आवाज़'), why: tr('Talk to Sakhi, voice SOS, Safe Mode and SOS evidence — only when you turn them on.', 'సఖి, వాయిస్ SOS, సాక్ష్యం — మీరు ఆన్ చేసినప్పుడే.', 'सखी, वॉइस SOS, सबूत — सिर्फ़ जब आप चालू करें।'), get: async () => (await getRecordingPermissionsAsync()).status as St, ask: () => requestRecordingPermissionsAsync() },
    { id: 'motion', icon: 'iphone.radiowaves.left.and.right', title: tr('Motion', 'మోషన్', 'मोशन'), why: tr('Shake-to-SOS and fall detection.', 'ఊపితే SOS, పడిపోవడం గుర్తింపు.', 'हिलाकर SOS, गिरने की पहचान।'), get: async () => (await Accelerometer.getPermissionsAsync()).status as St, ask: () => Accelerometer.requestPermissionsAsync() },
    { id: 'contacts', icon: 'person.crop.circle', title: tr('Contacts', 'కాంటాక్టులు', 'संपर्क'), why: tr('Pick trusted contacts from your phonebook (optional — you can type them).', 'ఫోన్‌బుక్ నుండి ఎంచుకోవడానికి (ఐచ్ఛికం).', 'फ़ोनबुक से चुनने के लिए (वैकल्पिक)।'), get: async () => (await Contacts.getPermissionsAsync()).status as St, ask: () => Contacts.requestPermissionsAsync() },
  ];
  const [st, setSt] = useState<Record<string, St>>({});
  const refresh = useCallback(async () => { const out: Record<string, St> = {}; for (const p of perms) out[p.id] = await p.get().catch(() => 'unknown' as St); setSt(out); }, []);
  useEffect(() => { refresh(); const sub = AppState.addEventListener('change', (a) => a === 'active' && refresh()); return () => sub.remove(); }, [refresh]);
  return (
    <Page title={tr('Permissions', 'అనుమతులు', 'अनुमतियाँ')} intro={tr('None is required. Allow only what you want — the hold-to-SOS button works without any of them.', 'ఏదీ తప్పనిసరి కాదు. అవి లేకున్నా SOS బటన్ పనిచేస్తుంది.', 'कोई ज़रूरी नहीं। इनके बिना भी SOS बटन चलता है।')}>
      <Card>
        {perms.map((p, i) => { const s = st[p.id]; return (
          <View key={p.id}>{i ? <Divider /> : null}
            <Line icon={p.icon} title={p.title} sub={p.why} right={<Pill tone={s === 'granted' ? 'ok' : s === 'denied' ? 'bad' : 'muted'} text={s === 'granted' ? tr('Allowed', 'అనుమతి', 'अनुमति') : s === 'denied' ? tr('Blocked', 'నిరోధం', 'बंद') : s ? tr('Not asked', 'అడగలేదు', 'नहीं पूछा') : '…'} />} />
            {s === 'undetermined' ? <Button small kind="soft" title={tr('Allow', 'అనుమతించు', 'अनुमति दें')} onPress={async () => { await p.ask().catch(() => {}); refresh(); }} /> : null}
            {s === 'denied' ? <Button small kind="soft" title={tr('Open Settings', 'సెట్టింగ్స్ తెరవండి', 'सेटिंग्स खोलें')} onPress={() => Linking.openSettings()} /> : null}
          </View>); })}
      </Card>
      <Note text={tr(IOS ? 'Once blocked, iOS only lets you turn a permission back on in Settings → MOTHER:001. This screen refreshes when you come back.' : 'Once blocked, Android only lets you turn a permission back on in Settings → Apps → MOTHER:001 → Permissions. This screen refreshes when you come back.', 'ఒకసారి నిరోధిస్తే, సెట్టింగ్స్ → MOTHER:001లో మాత్రమే మార్చవచ్చు.', 'एक बार बंद होने पर सेटिंग्स → MOTHER:001 में ही बदल सकती हैं।')} />
      <SmsCard />
      <ListeningCard />
      <AskSakhi feature="permissions" />
      </Page>
  );
}
