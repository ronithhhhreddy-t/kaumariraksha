// SOS status sheet (native form sheet, 50 % / full detents): the plan, a live timeline of every step with
// its reason ("21:42:05 SMS to Amma — done"), the escalation ladder, an offline compass to staffed help,
// silent tap replies, and cancel (normal PIN) / fake cancel (SOS PIN).
import { useEffect, useMemo, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { agent, nearest, bearing, compassPoint, formatDistance, data, intervalMs, ladderEta } from '@mother/core';
import { T, Card, Button, Row, Tag, Icon, Banner, Bloom } from '../src/ui';
import { PinPad } from '../src/ui/pinpad';
import { useStore } from '../src/state/store';
import { dispatch, trigger } from '../src/sos/engine';
import { verifyPin, lockedSeconds } from '../src/state/pin-core';
import { useT, useTheme } from '../src/theme';

export default function SosSheet() {
  const router = useRouter();
  const { t } = useT();
  const { c } = useTheme();
  const inc = useStore((s) => s.incident);
  const hasPin = useStore((s) => Boolean(s.pins.real));
  const [now, setNow] = useState(Date.now());
  const [cancelling, setCancelling] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { const iv = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(iv); }, []);

  const help = useMemo(() => {
    const fix = inc?.trail.at(-1);
    if (!fix) return null;
    const { item, dist } = nearest(fix, data.HELP_POINTS as never[], (p: { staffed24x7?: boolean; type?: string }) => Boolean(p.staffed24x7) && p.type !== 'relief');
    const hp = item as unknown as { lat: number; lng: number; name: { en: string }; phone?: string } | null;
    return hp ? { hp, dist, dir: compassPoint(bearing(fix, hp)), deg: bearing(fix, hp) } : null;
  }, [inc?.trail.length]);

  if (!inc || inc.phase !== 'active') {
    return (
      <View style={{ flex: 1, padding: 24, gap: 12, backgroundColor: c.bg }}>
        <T v="title">{inc?.phase === 'cancelled' || inc?.displayCancelled ? t('sosCancelled') : 'No active SOS'}</T>
        <Button title={t('close')} onPress={() => router.back()} />
      </View>
    );
  }
  if (inc.displayCancelled) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, gap: 16 }}><Icon name="checkmark.circle.fill" size={54} color={c.success} /><T v="title">{t('sosCancelled')}</T><Button title={t('done')} onPress={() => router.dismissAll()} /></View>;
  }

  const elapsed = Math.floor((now - inc.startedAt) / 1000);
  const eta = inc.ladder ? ladderEta(inc.ladder, inc.contacts, now, intervalMs(inc.env.fastDemo)) : null;
  const submit = async (pin: string) => {
    const r = await verifyPin(pin);
    if (r === 'real' || r === 'nopin') { dispatch({ type: 'CANCEL', pin: 'real' }); router.back(); }
    else if (r === 'duress') { dispatch({ type: 'CANCEL', pin: 'duress' }); }
    else setMsg(r === 'locked' ? t('tooManyTries', { s: lockedSeconds() }) : t('wrongPin'));
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}>
      <Row>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.accent }} />
        <T v="title" style={{ flex: 1 }}>{inc.kind === 'medical' ? t('medicalSos') : t('sosActive')}</T>
        <T v="h2" style={{ fontVariant: ['tabular-nums'] }}>{`${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`}</T>
      </Row>
      {inc.demo ? <Banner text={t('demoBanner')} tone="warn" /> : null}
      <T muted>{t('helpOnWay')}</T>

      <Card>
        <T w="bold">Plan</T>
        {inc.plan.steps.map((s) => {
          const st = inc.steps[s.id];
          const tone = !st ? 'muted' : st.state === 'done' || st.state === 'simulated' ? 'ok' : st.state === 'failed' ? 'bad' : st.state === 'queued' || st.state === 'running' ? 'warn' : 'info';
          return (
            <View key={s.id} style={{ gap: 2, paddingVertical: 4 }}>
              <Row><Tag text={st?.state ?? 'pending'} tone={tone as never} /><T v="small" w="semi" style={{ flex: 1 }}>{s.tool.replace(/_/g, ' ')}</T></Row>
              <T v="caption" muted>{st?.note || s.reason}</T>
              {s.needsTap && (st?.state === 'manual' || st?.state === 'failed') ? <Button small kind="soft" title="Tap to retry" onPress={() => dispatch({ type: 'ENV', env: { network: inc.env.network === 'none' ? '4g' : inc.env.network } }, 'user')} /> : null}
            </View>
          );
        })}
        {inc.plan.notes.map((n) => <T key={n} v="caption" color={c.warning}>{n}</T>)}
      </Card>

      {inc.ladder ? (
        <Card>
          <T w="bold">Escalation</T>
          <Row style={{ flexWrap: 'wrap' }}>
            {[...inc.contacts.map((x) => x.name), inc.kind === 'medical' ? '108' : '112'].map((n, i) => <Row key={n + i} gap={4}><Bloom name={n} size={28} hue={i <= inc.ladder!.index ? 'rose' : 'violet'} /><T v="caption" w={i === inc.ladder!.index ? 'bold' : 'regular'}>{n}</T></Row>)}
          </Row>
          <T v="caption" muted>{inc.ladder.ackBy ? `${inc.ladder.ackBy} is on it — escalation stopped` : eta != null ? `Next step in ${Math.ceil(eta / 1000)} s unless someone replies “I'm on it”` : 'Emergency number reached'}</T>
          {inc.demo && !inc.ladder.ackBy ? <Button small kind="soft" title="Demo: contact says “I'm on it”" onPress={() => dispatch({ type: 'ACK', by: inc.contacts[0]?.name ?? 'Contact' }, 'contact')} /> : null}
        </Card>
      ) : null}

      {help ? (
        <Card>
          <T w="bold">Nearest staffed help (offline)</T>
          <Row>
            <View style={{ transform: [{ rotate: `${help.deg}deg` }] }}><Icon name="location.north.fill" size={28} color={c.accent} /></View>
            <View style={{ flex: 1 }}><T w="semi">{help.hp.name.en}</T><T v="small" muted>{formatDistance(help.dist)} · {help.dir}</T></View>
          </Row>
        </Card>
      ) : null}

      <Card>
        <T w="bold">Timeline</T>
        {inc.timeline.slice(-14).reverse().map((e, i) => <T key={i} v="caption" color={e.kind === 'bad' ? c.accent : e.kind === 'ok' ? c.success : e.kind === 'warn' ? c.warning : c.ink2}>{agent.timelineLine(e)}</T>)}
      </Card>

      <Card>
        <T w="bold">Can't speak? Tap to answer</T>
        <Row><Button small title="Yes / OK" onPress={() => dispatch({ type: 'CHECKIN_REPLY', answer: 'ok' })} /><Button small kind="accent" title="No / need help" onPress={() => dispatch({ type: 'CHECKIN_REPLY', answer: 'help' })} /></Row>
      </Card>

      {cancelling ? (
        hasPin ? <PinPad title={t('countdownSub')} message={msg} onSubmit={submit} submitLabel={t('cancel')} /> : <Button title={t('cancelSos')} kind="ghost" onPress={() => { dispatch({ type: 'CANCEL', pin: 'real' }); router.back(); }} />
      ) : (
        <Row>
          <Button title={t('cancelSos')} kind="ghost" onPress={() => setCancelling(true)} style={{ flex: 1 }} />
          {inc.kind !== 'medical' ? <Button title={t('medicalSos')} kind="soft" onPress={() => trigger('button', { kind: 'medical' })} /> : null}
        </Row>
      )}
    </ScrollView>
  );
}
