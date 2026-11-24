// Shield dashboard: protection status, readiness ring, the big hold-to-SOS, Safe Mode, quick actions,
// trusted circle and the "Finish setting up" card for quick-setup users.
import { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { i18n } from '@mother/core';
import { Screen, T, Card, Hero, Row, Icon, Ring, TickBar, BigNumber, Bloom, Tag, Button, Section, Banner, PressScale, styles } from '../../../src/ui';
import { HoldToSOS } from '../../../src/ui/sos-accessory';
import { useStore } from '../../../src/state/store';
import { readinessScore, trigger } from '../../../src/sos/engine';
import { onSafeMode, startSafeMode, stopSafeMode, safeModeState } from '../../../src/sos/safemode';
import { useT, useTheme } from '../../../src/theme';

export default function Shield() {
  const router = useRouter();
  const { t, tr, lang } = useT();
  const { c } = useTheme();
  const s = useStore((x) => x);
  const ready = readinessScore(s);
  const [sm, setSm] = useState(safeModeState());
  useEffect(() => onSafeMode(setSm), []);
  const name = s.profile.name || tr('friend', 'మిత్రమా', 'दोस्त');
  const inc = s.incident && s.incident.phase === 'active' && !s.incident.silent && !s.incident.displayCancelled ? s.incident : null;

  const actions = [
    { icon: 'figure.walk', label: t('walkWithMe'), go: '/(tabs)/shield/walk', tint: c.info },
    { icon: 'phone.arrow.down.left', label: t('fakeCall'), go: '/fake-call', tint: c.success },
    { icon: 'ear.fill', label: tr('Safe Mode', 'సేఫ్ మోడ్', 'सेफ़ मोड'), go: '/(tabs)/shield/safe-mode', tint: c.warning },
    { icon: 'cross.case.fill', label: t('medicalSos'), act: () => trigger('button', { kind: 'medical' }), tint: c.sky },
    { icon: 'bell.slash.fill', label: t('silentSos'), go: '/(tabs)/shield/silent', tint: c.ink2 },
    { icon: 'applewatch', label: 'Apple Watch', go: '/(tabs)/shield/watch', tint: c.accent },
  ] as const;

  return (
    <>
      <Stack.Screen options={{ title: t('tabShield'), headerRight: () => <Pressable onPress={() => router.push('/settings')} accessibilityLabel={t('settings')} hitSlop={12}><Icon name="gearshape.fill" color={c.ink} /></Pressable> }} />
      <Screen>
        {s.settings.demo ? <Banner text={t('demoBanner')} tone="warn" icon="theatermasks.fill" /> : null}
        {inc ? (
          <Hero g="rose" onPress={() => router.push('/sos')}><Row><Icon name="light.beacon.max.fill" color="#fff" /><T v="h2" color="#fff">{t('sosActive')}</T></Row><T color="#ffd6de">{t('helpOnWay')} · {tr('tap for details', 'వివరాలకు నొక్కండి', 'विवरण के लिए दबाएँ')}</T></Hero>
        ) : null}

        <Hero g="dusk">
          <T color="#cfc8ff">{i18n.greeting(lang)}, {name}</T>
          <Row style={{ alignItems: 'flex-end' }}>
            <View style={{ flex: 1, gap: 4 }}>
              <T v="caption" color="#cfc8ff">{t('wReadiness')}</T>
              <BigNumber value={ready.score * 100} decimals={0} suffix="%" color="#fff" />
            </View>
            <HoldToSOS size={104} />
          </Row>
          <TickBar value={ready.score} />
          <T v="caption" color="#cfc8ff">{t('holdSos')}</T>
        </Hero>

        {ready.score < 1 ? (
          <Card onPress={() => router.push('/settings')} a11y="Finish setting up">
            <Row>
              <Ring value={ready.score} size={52}><T v="caption" w="bold">{Math.round(ready.score * 100)}</T></Ring>
              <View style={{ flex: 1 }}>
                <T w="bold">{tr('Finish setting up', 'సెటప్ పూర్తి చేయండి', 'सेटअप पूरा करें')}</T>
                <T v="small" muted>{ready.items.filter((i) => !i.ok).map((i) => i.label).join(' · ')}</T>
              </View>
              <Icon name="chevron.right" size={14} color={c.muted} />
            </Row>
          </Card>
        ) : null}

        <Card>
          <Row>
            <Icon name="ear.fill" color={sm.running ? c.success : c.muted} />
            <View style={{ flex: 1 }}>
              <T w="bold">{tr('Safe Mode', 'సేఫ్ మోడ్', 'सेफ़ मोड')}</T>
              <T v="small" muted>{sm.running ? tr('Listening on this phone for distress sounds and your SOS words', 'ప్రమాద శబ్దాలు, SOS పదాల కోసం వింటోంది', 'खतरे की आवाज़ और SOS शब्द सुन रहा है') : tr('Off — turn on when walking alone or at night', 'ఆఫ్ — ఒంటరిగా నడిచేటప్పుడు ఆన్ చేయండి', 'बंद — अकेले चलते समय चालू करें')}</T>
            </View>
            <Button small kind={sm.running ? 'soft' : 'primary'} title={sm.running ? t('stop') : t('start')} onPress={() => (sm.running ? stopSafeMode() : startSafeMode())} />
          </Row>
          {sm.error ? <T v="small" color={c.accent}>{sm.error}</T> : null}
        </Card>

        <Section title={t('quickActions')}>
          <View style={styles.grid2}>
            {actions.map((a) => (
              <PressScale key={a.label} style={{ width: '47%' }} onPress={() => ('go' in a && a.go ? router.push(a.go as never) : 'act' in a ? a.act() : null)} accessibilityRole="button" accessibilityLabel={a.label}>
                <Card style={{ minHeight: 96 }}>
                  <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: a.tint + '1f', alignItems: 'center', justifyContent: 'center' }}><Icon name={a.icon as never} color={a.tint} /></View>
                  <T w="semi">{a.label}</T>
                </Card>
              </PressScale>
            ))}
          </View>
        </Section>

        <Section title={t('trustedCircle')} action={tr('Edit', 'మార్చు', 'बदलें')} onAction={() => router.push('/(tabs)/shield/contacts')}>
          <Card>
            {s.contacts.length ? (
              <Row style={{ flexWrap: 'wrap' }}>
                {s.contacts.map((ct, i) => <View key={ct.id} style={{ alignItems: 'center', gap: 4, width: 64 }}><Bloom name={ct.name} size={46} hue={(['rose', 'dusk', 'mint', 'sky', 'ember'] as const)[i % 5]} /><T v="caption" numberOfLines={1}>{ct.name}</T></View>)}
              </Row>
            ) : <Button title={tr('Add a trusted contact', 'నమ్మకమైన వ్యక్తిని జోడించండి', 'भरोसेमंद व्यक्ति जोड़ें')} icon="person.badge.plus" onPress={() => router.push('/(tabs)/shield/contacts')} />}
          </Card>
        </Section>

        <Section title={tr('More', 'మరిన్ని', 'और')}>
          <Card>
            <Pressable onPress={() => router.push('/(tabs)/shield/medical')}><Row><Icon name="heart.text.clipboard" /><T style={{ flex: 1 }}>{t('wMedicalCard')}</T><Icon name="chevron.right" size={14} color={c.muted} /></Row></Pressable>
            <Pressable onPress={() => router.push('/(tabs)/shield/history')}><Row><Icon name="clock.arrow.circlepath" /><T style={{ flex: 1 }}>{tr('SOS history & reports', 'SOS చరిత్ర', 'SOS इतिहास')}</T>{s.history.length ? <Tag text={String(s.history.length)} tone="muted" /> : null}<Icon name="chevron.right" size={14} color={c.muted} /></Row></Pressable>
          </Card>
        </Section>
      </Screen>
    </>
  );
}
