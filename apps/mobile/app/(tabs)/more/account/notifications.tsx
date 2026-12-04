// Notifications: real items from this phone — vaccine doses due, a missed arrival, SOS history, SMS still waiting,
// reminders scheduled with iOS — with read / unread. Nothing here is generated to look busy.
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { Card, T, Row, Button, Empty } from '../../../../src/ui';
import { Page, Line, Pill, Divider, Note } from '../../../../src/nav/kit';
import { useStore, update } from '../../../../src/state/store';
import { useT, useTheme } from '../../../../src/theme';
import { IOS } from '../../../../src/platform/os';

type N = { id: string; icon: 'syringe.fill' | 'timer' | 'light.beacon.max.fill' | 'message.fill'; title: string; sub: string; at: number; go: string };
export default function NotificationsScreen() {
  const router = useRouter();
  const { tr } = useT();
  const { c } = useTheme();
  const s = useStore((x) => ({ arrival: x.arrival, history: x.history, sms: x.smsQueue, read: x.notificationsRead }));
  const [scheduled, setScheduled] = useState<number | null>(null);
  useEffect(() => { Notifications.getAllScheduledNotificationsAsync().then((x) => setScheduled(x.length)).catch(() => setScheduled(null)); }, []);
  const items = useMemo(() => {
    const out: N[] = [];
    if (s.arrival?.status === 'alerted') out.push({ id: `arr:${s.arrival.startedAt}`, icon: 'timer', title: tr('Arrival timer missed — contacts alerted', 'చేరిక టైమర్ మిస్ — కాంటాక్టులకు సమాచారం', 'पहुँच टाइमर चूका — संपर्कों को सूचना'), sub: s.arrival.dest, at: s.arrival.alertedAt ?? s.arrival.endsAt, go: '/(tabs)/protect/walk' });
    // silent and duress SOS never appear here (this screen has no PIN; SOS history does)
    for (const h of s.history.filter((x) => !x.silent && !x.displayCancelled).slice(0, 5)) out.push({ id: `sos:${h.id}`, icon: 'light.beacon.max.fill', title: `SOS ${h.phase}${h.demo ? ' (demo)' : ''}`, sub: `${tr('via', 'ద్వారా', 'से')} ${h.source}`, at: h.startedAt, go: '/(tabs)/protect/history' });
    const q = s.sms.filter((m) => m.status === 'queued').length;
    if (q) out.push({ id: `sms:${q}`, icon: 'message.fill', title: tr(`${q} SMS waiting for signal`, `సిగ్నల్ కోసం ${q} SMS`, `${q} SMS सिग्नल का इंतज़ार`), sub: tr('They retry automatically', 'ఆటోమేటిక్‌గా మళ్లీ ప్రయత్నిస్తాయి', 'अपने आप फिर कोशिश'), at: Date.now(), go: '/(tabs)/protect/offline' });
    return out.sort((a, b) => b.at - a.at);
  }, [s.arrival, s.history, s.sms]);
  const unread = items.filter((i) => !s.read.includes(i.id));
  const markAll = () => update((x) => ({ notificationsRead: [...new Set([...x.notificationsRead, ...items.map((i) => i.id)])].slice(-300) }), { now: true });
  return (
    <Page title={tr('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ')} right={unread.length ? () => <Button small kind="ghost" title={tr('Mark all read', 'అన్నీ చదివినట్టు', 'सब पढ़ा')} onPress={markAll} /> : undefined}>
      {items.length ? (
        <Card>
          {items.map((i, n) => { const isNew = !s.read.includes(i.id); return (
            <View key={i.id}>{n ? <Divider /> : null}
              <Line icon={i.icon} tint={isNew ? c.accent : undefined} title={i.title} sub={`${i.sub} · ${new Date(i.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`} right={isNew ? <Pill tone="bad" text={tr('New', 'కొత్త', 'नया')} /> : undefined}
                onPress={() => { update((x) => ({ notificationsRead: [...new Set([...x.notificationsRead, i.id])] }), { now: true }); router.navigate(i.go as never, { withAnchor: true }); }} />
            </View>); })}
        </Card>
      ) : <Card><Empty icon="bell" title={tr('All clear', 'అంతా సరే', 'सब ठीक')} sub={tr('Vaccine reminders, check-ins and SOS updates appear here.', 'టీకా రిమైండర్లు, SOS సమాచారం ఇక్కడ కనిపిస్తాయి.', 'टीके के रिमाइंडर और SOS अपडेट यहाँ दिखेंगे।')} /></Card>}
      <Row><T v="small" muted style={{ flex: 1 }}>{tr('Reminders scheduled on this phone', 'ఈ ఫోన్‌లో షెడ్యూల్ చేసిన రిమైండర్లు', 'इस फ़ोन पर तय रिमाइंडर')}</T><Pill tone="info" text={scheduled == null ? '—' : String(scheduled)} /></Row>
      <Note text={tr('Replies from your contacts during an SOS appear on the SOS screen. Account notifications need the server, which is not live yet.', 'SOS సమయంలో కాంటాక్టుల జవాబులు SOS స్క్రీన్‌లో. ఖాతా నోటిఫికేషన్లకు సర్వర్ అవసరం.', 'SOS के दौरान संपर्कों के जवाब SOS स्क्रीन पर। खाते की सूचनाओं के लिए सर्वर चाहिए।')} />
    </Page>
  );
}
