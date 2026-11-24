// Vaccine schedule per child + local reminders (2 days before, on the day, overdue at 3 / 7 / 15 days).
import { Stack } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { data, vaccineReminders } from '@mother/core';
import { Screen, T, Card, Row, Tag, Button, Banner } from '../../../src/ui';
import { useStore, update } from '../../../src/state/store';
import { useT } from '../../../src/theme';

type V = { visit: { id: string; label: { en: string; te: string; hi: string }; doses: string[] }; due: Date; days: number; done: boolean; status: string };
export default function Vaccines() {
  const { tr, L } = useT();
  const kids = useStore((s) => s.children);
  const given = useStore((s) => s.vaccineGiven);
  const schedule = async () => {
    const perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return alert('Notifications are off.');
    await Notifications.cancelAllScheduledNotificationsAsync();
    let n = 0;
    for (const k of kids) for (const r of vaccineReminders(k, given as never).slice(0, 20)) {
      await Notifications.scheduleNotificationAsync({ content: { title: r.title, body: r.body }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.at) } });
      n++;
    }
    alert(`${n} reminders scheduled on this phone.`);
  };
  return (
    <>
      <Stack.Screen options={{ title: tr('Vaccines', 'టీకాలు', 'टीके'), headerLargeTitle: false }} />
      <Screen>
        <Button title={tr('Turn on reminders', 'గుర్తింపులు ఆన్', 'याद दिलाना चालू करें')} icon="bell.badge.fill" onPress={schedule} />
        {kids.map((k) => (
          <Card key={k.id}>
            <T v="h2">{k.name}</T>
            {(data.vaccineStatus(k, given) as V[]).map((v) => (
              <Row key={v.visit.id} style={{ alignItems: 'flex-start' }}>
                <Tag text={v.done ? 'done' : v.status} tone={v.done ? 'ok' : v.status === 'overdue' ? 'bad' : v.status === 'due' ? 'warn' : 'muted'} />
                <T v="small" style={{ flex: 1 }}><T v="small" w="bold">{L(v.visit.label)}</T> · {v.due.toLocaleDateString('en-IN')}{'\n'}{v.visit.doses.join(', ')}</T>
                {!v.done ? <Button small kind="soft" title="Given" onPress={() => update((s) => ({ vaccineGiven: { ...s.vaccineGiven, [`${k.id}:${v.visit.id}`]: Date.now() } }))} /> : null}
              </Row>
            ))}
          </Card>
        ))}
        <Banner tone="info" text={tr('Schedule from the National Immunization Schedule (PIB / NHM). Check with your ANM or PHC. Health professional review pending.', 'జాతీయ టీకా షెడ్యూల్ ఆధారంగా. ANM / PHCతో నిర్ధారించండి.', 'राष्ट्रीय टीकाकरण अनुसूची पर आधारित। ANM / PHC से पुष्टि करें।')} />
      </Screen>
    </>
  );
}
