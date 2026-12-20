// Offline Safety: what keeps working with no network, what is waiting to be sent, and the offline map packs.
// Every number on this screen is read from the phone (network state, SMS queue, sync outbox).
import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import * as Network from 'expo-network';
import { Card, T, Row, Button } from '../../../src/ui';
import { Page, Line, Pill, Divider, Note, AskSakhi } from '../../../src/nav/kit';
import { useStore } from '../../../src/state/store';
import { flush, syncIndicator } from '../../../src/platform/sync';
import { useT } from '../../../src/theme';
import { LanguageOfflineCard } from '../../../src/ui/language-offline-card';

export default function OfflineSafety() {
  const router = useRouter();
  const { tr } = useT();
  const s = useStore((x) => ({ sms: x.smsQueue.filter((q) => q.status === 'queued').length, outbox: x.outbox.length, contacts: x.contacts.length }));
  const [net, setNet] = useState<Network.NetworkState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { Network.getNetworkStateAsync().then(setNet).catch(() => {}); const sub = Network.addNetworkStateListener(setNet); return () => sub.remove(); }, []);
  const online = Boolean(net?.isConnected && net.isInternetReachable !== false);
  const sync = syncIndicator(online);
  const works = [
    ['hand.tap.fill', tr('SOS and its SMS messages', 'SOS, SMS', 'SOS और SMS')],
    ['location.fill', tr('GPS location (no data needed)', 'GPS (డేటా అవసరం లేదు)', 'GPS (डेटा नहीं चाहिए)')],
    ['sparkles', tr('Sakhi — fully on this phone', 'సఖి — ఫోన్‌లోనే', 'सखी — फ़ोन पर ही')],
    ['phone.fill', tr('Helplines and emergency steps', 'హెల్ప్‌లైన్లు', 'हेल्पलाइन')],
    ['lock.shield', tr('Vault, Medical ID, danger signs', 'వాల్ట్, మెడికల్ ID', 'वॉल्ट, मेडिकल ID')],
    ['map', tr('Map — only areas you downloaded', 'మ్యాప్ — డౌన్‌లోడ్ చేసినవి మాత్రమే', 'मैप — सिर्फ़ डाउनलोड किए क्षेत्र')],
  ] as const;
  return (
    <Page title={tr('Offline Safety', 'ఆఫ్‌లైన్ భద్రత', 'ऑफ़लाइन सुरक्षा')}>
      <Card>
        <Row><T w="bold" style={{ flex: 1 }}>{tr('Right now', 'ఇప్పుడు', 'अभी')}</T><Pill tone={online ? 'ok' : net ? 'warn' : 'muted'} text={online ? tr('Online', 'ఆన్‌లైన్', 'ऑनलाइन') : net ? tr('Offline', 'ఆఫ్‌లైన్', 'ऑफ़लाइन') : '…'} /></Row>
        <Line icon="message.fill" title={tr('SMS waiting to send', 'పంపాల్సిన SMS', 'भेजने बाकी SMS')} right={<Pill tone={s.sms ? 'warn' : 'ok'} text={String(s.sms)} />} />
        <Divider />
        <Line icon="arrow.triangle.2.circlepath" title={tr('Incidents waiting for the server', 'సర్వర్ కోసం వేచి ఉన్నవి', 'सर्वर के लिए रुके')} sub={sync.text} right={<Pill tone={s.outbox ? 'warn' : sync.level === 'off' ? 'muted' : 'ok'} text={String(s.outbox)} />} />
        {s.outbox && online ? <Button small kind="soft" title={busy ? '…' : tr('Send now', 'ఇప్పుడే పంపు', 'अभी भेजें')} onPress={async () => { setBusy(true); await flush(); setBusy(false); }} /> : null}
      </Card>
      <LanguageOfflineCard />
      <Card>
        <T w="bold">{tr('Works with no network', 'నెట్‌వర్క్ లేకున్నా పనిచేసేవి', 'बिना नेटवर्क चलते हैं')}</T>
        {works.map(([icon, t]) => <Line key={t} icon={icon} title={t} right={<Pill tone="ok" text="✓" />} />)}
      </Card>
      <Line boxed icon="arrow.down.circle" title={tr('Offline map packs', 'ఆఫ్‌లైన్ మ్యాప్ ప్యాక్‌లు', 'ऑफ़लाइन मैप पैक')} sub={tr('Visakhapatnam, Araku, Paderu, Anakapalli', 'విశాఖ, అరకు, పాడేరు, అనకాపల్లి', 'विशाखापत्तनम, अराकू, पाडेरू, अनकापल्ली')} onPress={() => router.navigate('/(tabs)/more/account/downloads', { withAnchor: true })} />
      <Note text={tr('With no signal at all, SMS and calls wait and retry every 30 s; the SOS screen shows the nearest staffed help with an offline compass. A tracking link needs data and is sent when the network comes back.', 'సిగ్నల్ లేనప్పుడు SMS, కాల్స్ 30 సెకన్లకు మళ్లీ ప్రయత్నిస్తాయి; దగ్గరి సహాయానికి ఆఫ్‌లైన్ కంపాస్ చూపిస్తుంది.', 'सिग्नल न हो तो SMS और कॉल हर 30 सेकंड में दोबारा कोशिश करते हैं; पास की मदद तक ऑफ़लाइन कंपास दिखता है।')} />
      {s.contacts ? null : <Note icon="exclamationmark.triangle" text={tr('Add a trusted contact so an offline SOS has someone to reach.', 'ఆఫ్‌లైన్ SOS కోసం ఒక కాంటాక్ట్ జోడించండి.', 'ऑफ़लाइन SOS के लिए एक संपर्क जोड़ें।')} />}
      <AskSakhi feature="offline" />
      </Page>
  );
}
