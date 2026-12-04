// Home (v2). Order of importance, top to bottom:
//   1. a compact blue hero: ☰ · wordmark · ⚙ · the ONE SOS control on this screen (hold 3 s); greeting; an honest
//      status line (only claims what the phone really has); a small readiness ring you can tap for the checklist;
//      and this week's real SOS / drill history (nothing is invented).
//   2. Protection status rows (contacts, location, notifications, PINs, Safe Mode)
//   3. Trusted circle summary   4. Five quick actions   5. Nearby safety (score + nearest staffed help, marked as an
//      estimate and as demo location when it is)   6. Recent activity (meaningful events only)
// The hero has rounded bottom corners instead of a sheet that overlaps it; the tab bar's SOS accessory is hidden on
// this tab (app/(tabs)/_layout.tsx) so SOS is never shown twice here.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, Platform, StyleSheet } from 'react-native';
import Animated, { useSharedValue, useAnimatedScrollHandler, useAnimatedStyle, interpolate, Extrapolation, useAnimatedReaction, runOnJS } from 'react-native-reanimated';
import { StatusBar } from 'expo-status-bar';
import { Stack, useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { i18n, computeScore, nearest, formatDistance, data, type Fix } from '@mother/core';
import { fonts } from '@mother/ui-tokens';
import { T, Icon, Bloom, Banner, PressScale, Ring, type SFSymbol } from '../../../src/ui';
import { Atmosphere, Group, GroupRow, StatusChip, Eyebrow, Serif, type StatusTone } from '../../../src/ui/premium';
import { HoldToSOS } from '../../../src/ui/sos-accessory';
import { openDrawer } from '../../../src/nav/drawer';
import { routeForFeature } from '../../../src/nav/config';
import { useStore } from '../../../src/state/store';
import { readinessScore } from '../../../src/sos/engine';
import { onSafeMode, startSafeMode, stopSafeMode, safeModeState } from '../../../src/sos/safemode';
import { currentFix } from '../../../src/platform/location';
import { useT, useTheme } from '../../../src/theme';

type Perm = 'granted' | 'denied' | 'undetermined' | 'unknown';
type HP = { id: string; type: string; name: { en: string; te?: string; hi?: string }; lat: number; lng: number; staffed24x7?: boolean };
const WHITE = '#ffffff';

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, tr, lang, L } = useT();
  const { c, dark } = useTheme();
  const s = useStore((x) => x);
  const ready = readinessScore(s);
  const [sm, setSm] = useState(safeModeState());
  const [showReady, setShowReady] = useState(false);
  const [perm, setPerm] = useState<{ loc: Perm; notif: Perm }>({ loc: 'unknown', notif: 'unknown' });
  const [fix, setFix] = useState<Fix | null>(null);
  useEffect(() => onSafeMode(setSm), []);
  useFocusEffect(useCallback(() => {
    Promise.all([Location.getForegroundPermissionsAsync().catch(() => null), Notifications.getPermissionsAsync().catch(() => null)])
      .then(([l, n]) => setPerm({ loc: (l?.status as Perm) ?? 'unknown', notif: (n?.status as Perm) ?? 'unknown' }));
    currentFix(4000).then(setFix).catch(() => setFix(null));
  }, []));
  // The hero's gradient is drawn from the physical top edge (behind the clock and Dynamic Island); the top inset is
  // applied once, as padding inside the hero. A page-coloured bar fades in under the status bar only after the hero
  // has scrolled away, so scrolled content never sits under the clock, and the icons switch white → dark with it.
  const scrollY = useSharedValue(0);
  const heroH = useSharedValue(400);
  const [overHero, setOverHero] = useState(true);
  const onScroll = useAnimatedScrollHandler((e) => { scrollY.value = e.contentOffset.y; });
  const barStyle = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [heroH.value - insets.top - 28, heroH.value - insets.top], [0, 1], Extrapolation.CLAMP) }));
  useAnimatedReaction(() => scrollY.value < heroH.value - insets.top - 14, (now, prev) => { if (now !== prev) runOnJS(setOverHero)(now); });
  // a StatusBar element mounted only while Home is focused overrides the app default (last mounted wins)
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const go = (id: string) => { const r = routeForFeature(id); if (r) router.navigate(r as never, { withAnchor: true }); };

  const name = s.profile.name;
  const inc = s.incident && s.incident.phase === 'active' && !s.incident.silent && !s.incident.displayCancelled ? s.incident : null;
  const demoLoc = s.settings.demo && s.settings.useDemoLocation;
  const locOk = perm.loc === 'granted' || demoLoc;
  const essentials = s.contacts.length > 0 && Boolean(s.pins.real) && locOk;
  // the status line never claims more than the phone has
  const status = inc ? t('helpOnWay')
    : sm.running ? tr('Safe Mode is listening on this phone.', 'సేఫ్ మోడ్ ఈ ఫోన్‌లో వింటోంది.', 'सेफ़ मोड इस फ़ोन पर सुन रहा है।')
      : essentials ? tr('Your safety companion is ready.', 'మీ భద్రతా సహాయి సిద్ధంగా ఉంది.', 'आपकी सुरक्षा साथी तैयार है।')
        : tr('A few things still need setting up.', 'ఇంకా కొన్ని సెటప్ చేయాలి.', 'कुछ चीज़ें अभी सेट करनी हैं।');
  const done = ready.items.filter((i) => i.ok).length;
  // newest first; a silent SOS is never listed on Home (someone looking over her shoulder must not see it) — it stays in SOS History
  const recent = [...s.history].filter((h) => !h.silent).sort((a, b) => b.startedAt - a.startedAt).slice(0, 3);

  // this week's real activity: SOS alerts and drills from history (nothing else is recorded per day)
  const week = useMemo(() => {
    const now = new Date(); const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7)); monday.setHours(0, 0, 0, 0);
    const inWeek = s.history.filter((h) => h.startedAt >= monday.getTime() && !h.silent); // silent SOS never shown on Home
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return d; });
    return {
      days: days.map((d) => ({ d, today: d.toDateString() === now.toDateString(), future: d > now && d.toDateString() !== now.toDateString(), n: inWeek.filter((h) => new Date(h.startedAt).toDateString() === d.toDateString()).length })),
      drills: inWeek.filter((h) => h.source === 'drill').length, alerts: inWeek.filter((h) => h.source !== 'drill').length,
    };
  }, [s.history.length]);

  const nearby = useMemo(() => {
    if (!fix) return null;
    const help = data.HELP_POINTS as unknown as HP[];
    const sc = computeScore({ at: fix, date: new Date(), reports: (s.settings.demo ? data.demoReports() : []) as never[], helpPoints: help as never[] });
    const st = nearest(fix, help, (p) => Boolean(p.staffed24x7) && p.type !== 'relief');
    return { sc, help: st.item ? { name: st.item.name, dist: st.dist } : null };
  }, [fix?.lat, fix?.lng, s.settings.demo]);

  const permTone = (p: Perm, demoOk = false): [StatusTone, string] => p === 'granted' ? ['ok', tr('Allowed', 'అనుమతి ఉంది', 'अनुमति है')] : demoOk ? ['sim', tr('Demo location', 'డెమో లొకేషన్', 'डेमो लोकेशन')] : p === 'denied' ? ['bad', tr('Blocked', 'నిరోధించారు', 'बंद')] : p === 'unknown' ? ['off', '…'] : ['waiting', tr('Not asked', 'అడగలేదు', 'नहीं पूछा')];
  const [locTone, locText] = permTone(perm.loc, demoLoc && perm.loc !== 'granted');
  const [notifTone, notifText] = permTone(perm.notif);
  const dayLetter = (d: Date) => d.toLocaleDateString(lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'narrow' });

  const quick: { id: string; icon: SFSymbol; label: string }[] = [
    { id: 'walk', icon: 'figure.walk', label: tr('Protected journey', 'రక్షిత ప్రయాణం', 'सुरक्षित यात्रा') },
    { id: 'trips', icon: 'location.fill', label: tr('Share location', 'లొకేషన్ పంపు', 'लोकेशन भेजें') },
    { id: 'safe-spaces', icon: 'building.2.fill', label: tr('Safe places', 'సురక్షిత స్థలాలు', 'सुरक्षित जगहें') },
    { id: 'sakhi', icon: 'sparkles', label: tr('Ask Sakhi', 'సఖిని అడగండి', 'सखी से पूछें') },
    { id: 'safety-plan', icon: 'lock.shield.fill', label: tr('Safety plan', 'భద్రతా ప్రణాళిక', 'सुरक्षा योजना') },
    { id: 'fake-call', icon: 'phone.arrow.down.left', label: t('fakeCall') },
  ];
  const glassBtn = { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center' as const, justifyContent: 'center' as const };

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t('tabHome') }} />
      {/* Android: white icons over the blue hero, dark once the page bar shows; mounted only while Home is focused (last
          StatusBar mounted wins, so other tabs keep the app default). iOS draws the status bar itself: native tabs do
          not forward per-screen styles, so its dark icons stay (3.4:1 on the darkest blue, the WCAG large-text level). */}
      {focused && Platform.OS === 'android' ? <StatusBar style={overHero || dark ? 'light' : 'dark'} animated /> : null}
      <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} style={{ flex: 1, backgroundColor: 'transparent' }} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
        contentContainerStyle={{ paddingBottom: Platform.OS === 'ios' ? 120 : 130 }} showsVerticalScrollIndicator={false}>

        {/* 1 · hero */}
        <View onLayout={(e) => { heroH.value = e.nativeEvent.layout.height; }}>
        <Atmosphere g="orchid" style={{ paddingTop: insets.top + 6, paddingHorizontal: 20, paddingBottom: 20, gap: 16, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable onPress={openDrawer} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Open menu', 'మెనూ తెరవండి', 'मेनू खोलें')} style={glassBtn}>
              <Icon name="line.3.horizontal" size={18} color={WHITE} />
            </Pressable>
            <Text style={{ flex: 1, fontFamily: fonts.uiXBold, fontSize: 16, color: WHITE, letterSpacing: -0.2 }}>MOTHER<Text style={{ color: 'rgba(255,255,255,0.6)' }}>:001</Text></Text>
            <Pressable onPress={() => router.push('/settings')} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('settings')} style={glassBtn}>
              <Icon name="gearshape.fill" size={17} color={WHITE} />
            </Pressable>
            <HoldToSOS size={50} />
          </View>

          <View style={{ gap: 4 }}>
            <Text style={{ fontFamily: fonts.uiBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: WHITE }} numberOfLines={2}>
              {i18n.greeting(lang)}{name ? ', ' : ''}{name ? <Serif size={31} color={WHITE}>{name}</Serif> : null}.
            </Text>
            <T color="rgba(255,255,255,0.88)">{status}</T>
          </View>

          {inc ? (
            <Pressable onPress={() => router.push('/sos')} accessibilityRole="button" style={{ backgroundColor: c.accent, borderRadius: 22, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Icon name="light.beacon.max.fill" color="#fff" />
              <View style={{ flex: 1 }}><T w="bold" color="#fff">{t('sosActive')}</T><T v="small" color="rgba(255,255,255,0.85)">{tr('Tap to see what is happening', 'ఏమి జరుగుతోందో చూడండి', 'क्या हो रहा है देखें')}</T></View>
              <Icon name="chevron.right" color="#fff" size={13} />
            </Pressable>
          ) : null}

          {/* readiness: small ring + plain explanation; tap for the checklist */}
          <Pressable onPress={() => setShowReady((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showReady }}
            accessibilityLabel={tr(`Setup readiness ${Math.round(ready.score * 100)} percent, ${done} of ${ready.items.length} done`, `సెటప్ సిద్ధత ${Math.round(ready.score * 100)} శాతం`, `सेटअप तैयारी ${Math.round(ready.score * 100)} प्रतिशत`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 24, padding: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' }}>
            <Ring value={ready.score} size={58} stroke={6} color="#ffb8d4" track="rgba(255,255,255,0.22)">
              <Text style={{ fontFamily: fonts.numBold, fontSize: 17, color: WHITE }}>{Math.round(ready.score * 100)}</Text>
            </Ring>
            <View style={{ flex: 1, gap: 1 }}>
              <T w="bold" color={WHITE}>{tr('Setup readiness', 'సెటప్ సిద్ధత', 'सेटअप तैयारी')}</T>
              <T v="small" color="rgba(255,255,255,0.82)">{tr(`${done} of ${ready.items.length} safety steps done · not a measure of risk`, `${ready.items.length}లో ${done} పూర్తి · ఇది ప్రమాద కొలత కాదు`, `${ready.items.length} में ${done} पूरे · यह ख़तरे का माप नहीं`)}</T>
            </View>
            <View style={{ transform: [{ rotate: showReady ? '90deg' : '0deg' }] }}><Icon name="chevron.right" size={12} color={WHITE} /></View>
          </Pressable>
          {showReady ? (
            <View style={{ backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6 }}>
              {ready.items.map((it) => (
                <View key={it.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
                  <Icon name={it.ok ? 'checkmark.circle.fill' : 'circle'} size={16} color={it.ok ? '#ffb8d4' : 'rgba(255,255,255,0.6)'} />
                  <T v="small" color={WHITE} style={{ flex: 1 }}>{tr(it.label, it.te, it.hi)}</T>
                  <T v="caption" color="rgba(255,255,255,0.7)">{it.ok ? tr('Done', 'అయింది', 'हो गया') : tr('To do', 'చేయాలి', 'बाकी')}</T>
                </View>
              ))}
            </View>
          ) : null}

          {/* this week: real SOS / drill history only */}
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {week.days.map(({ d, today, future, n }, i) => (
                <View key={i} style={{ alignItems: 'center', gap: 4 }} accessibilityLabel={`${d.toDateString()}: ${n}`}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: today ? WHITE : 'transparent', borderWidth: today ? 0 : 1, borderColor: future ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.45)', borderStyle: future ? 'dashed' : 'solid' }}>
                    <Text style={{ fontFamily: lang === 'en' ? fonts.serif : fonts.ui, fontSize: lang === 'en' ? 15 : 12, color: today ? '#1557d8' : WHITE }}>{dayLetter(d)}</Text>
                  </View>
                  <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: n ? WHITE : 'transparent' }} />
                </View>
              ))}
            </View>
            <T v="caption" color="rgba(255,255,255,0.8)" center>{tr(`This week · ${week.drills} drill${week.drills === 1 ? '' : 's'} · ${week.alerts} SOS alert${week.alerts === 1 ? '' : 's'}`, `ఈ వారం · ${week.drills} అభ్యాసాలు · ${week.alerts} SOS`, `इस हफ़्ते · ${week.drills} अभ्यास · ${week.alerts} SOS`)}</T>
          </View>
        </Atmosphere>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 22 }}>
          {s.settings.demo ? <Banner text={t('demoBanner')} tone="warn" icon="theatermasks.fill" /> : null}

          {/* 2 · protection status */}
          <Group title={tr('Protection', 'రక్షణ', 'सुरक्षा')} action={tr('Details', 'వివరాలు', 'विवरण')} onAction={() => go('shield-status')}>
            <GroupRow icon="person.2.fill" tint={c.accent} title={tr('Trusted contacts', 'నమ్మకమైన కాంటాక్టులు', 'भरोसेमंद संपर्क')} sub={s.contacts.length ? tr(`${s.contacts.length} will be alerted, in order`, `${s.contacts.length} మందికి వరుసగా`, `${s.contacts.length} लोगों को क्रम से`) : tr('Add at least two people', 'కనీసం ఇద్దరిని జోడించండి', 'कम से कम दो लोग जोड़ें')}
              right={<StatusChip tone={s.contacts.length >= 2 ? 'ok' : s.contacts.length ? 'waiting' : 'bad'} text={String(s.contacts.length)} />} onPress={() => go('contacts')} />
            <GroupRow icon="location.fill" tint={c.sky} title={tr('Location', 'లొకేషన్', 'लोकेशन')} sub={tr('Shared only during an SOS or a journey', 'SOS లేదా ప్రయాణంలోనే పంచుతుంది', 'सिर्फ़ SOS या यात्रा में शेयर')} right={<StatusChip tone={locTone} text={locText} />} onPress={() => go('permissions')} />
            <GroupRow icon="bell.fill" tint={c.warning} title={tr('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ')} sub={tr('Check-ins and reminders', 'చెక్-ఇన్‌లు, గుర్తింపులు', 'चेक-इन और रिमाइंडर')} right={<StatusChip tone={notifTone} text={notifText} />} onPress={() => go('permissions')} />
            <GroupRow icon="key.fill" tint={c.ink} title={tr('Normal + SOS PIN', 'సాధారణ + SOS PIN', 'सामान्य + SOS PIN')} right={<StatusChip tone={s.pins.real && s.pins.duress ? 'ok' : 'bad'} text={s.pins.real && s.pins.duress ? tr('Set', 'సెట్', 'सेट') : tr('Missing', 'లేదు', 'नहीं')} />} />
            <GroupRow icon="ear.fill" tint={c.success} title={tr('Safe Mode', 'సేఫ్ మోడ్', 'सेफ़ मोड')} sub={sm.running ? tr('Listening for distress sounds', 'ప్రమాద శబ్దాల కోసం వింటోంది', 'खतरे की आवाज़ सुन रहा है') : tr('Turn on when walking alone', 'ఒంటరిగా నడిచేటప్పుడు ఆన్ చేయండి', 'अकेले चलते समय चालू करें')}
              right={<Pressable onPress={() => (sm.running ? stopSafeMode() : startSafeMode())} accessibilityRole="switch" accessibilityState={{ checked: sm.running }} accessibilityLabel={tr('Safe Mode', 'సేఫ్ మోడ్', 'सेफ़ मोड')} hitSlop={8}>
                <View style={{ width: 50, height: 30, borderRadius: 15, backgroundColor: sm.running ? c.success : c.surface3, padding: 3, alignItems: sm.running ? 'flex-end' : 'flex-start' }}><View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' }} /></View>
              </Pressable>} />
          </Group>

          {/* 3 · trusted circle */}
          <PressScale onPress={() => go('contacts')} accessibilityRole="button" accessibilityLabel={tr('Manage trusted circle', 'నమ్మకమైన వాళ్లను నిర్వహించండి', 'भरोसेमंद लोग संभालें')}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.surface, borderRadius: 24, padding: 16 }}>
              <View style={{ flexDirection: 'row' }}>
                {s.contacts.slice(0, 4).map((ct, i) => <View key={ct.id} style={{ marginLeft: i ? -10 : 0, borderRadius: 20, borderWidth: 2, borderColor: c.surface }}><Bloom name={ct.name} size={36} hue={(['rose', 'dusk', 'mint', 'sky', 'ember'] as const)[i % 5]} /></View>)}
                {!s.contacts.length ? <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: c.muted, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={14} color={c.muted} /></View> : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T w="bold">{tr('Trusted circle', 'నమ్మకమైన వాళ్లు', 'भरोसेमंद लोग')} · {s.contacts.length}</T>
                <T v="small" muted numberOfLines={1}>{s.contacts.length ? s.contacts.map((x) => x.name).join(' · ') : tr('No one yet', 'ఇంకా ఎవరూ లేరు', 'अभी कोई नहीं')}</T>
              </View>
              <T v="small" w="bold" color={c.sky}>{tr('Manage', 'నిర్వహించు', 'संभालें')}</T>
            </View>
          </PressScale>

          {/* 4 · quick actions */}
          <View style={{ gap: 10 }}>
            <Eyebrow>{t('quickActions')}</Eyebrow>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {quick.map((q) => (
                <PressScale key={q.id} onPress={() => (q.id === 'fake-call' ? router.push('/fake-call') : go(q.id))} style={{ width: '31%', flexGrow: 1 }} accessibilityRole="button" accessibilityLabel={q.label}>
                  <View style={{ alignItems: 'flex-start', gap: 10, padding: 14, minHeight: 92, borderRadius: 22, backgroundColor: c.surface }}>
                    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}><Icon name={q.icon} size={16} color={c.ink} /></View>
                    <T v="small" w="bold" numberOfLines={2}>{q.label}</T>
                  </View>
                </PressScale>
              ))}
            </View>
          </View>

          {/* 5 · nearby safety */}
          <Group title={tr('Nearby safety', 'దగ్గరి భద్రత', 'आसपास सुरक्षा')} action={tr('Map', 'మ్యాప్', 'मैप')} onAction={() => go('map')}
            footer={fix ? `${fix.demo ? tr('Demo location. ', 'డెమో లొకేషన్. ', 'डेमो लोकेशन। ') : ''}${tr('From verified help points and reports on this phone; distances are straight-line estimates.', 'ఈ ఫోన్‌లోని ధృవీకరించిన సహాయ కేంద్రాలు, రిపోర్టుల నుండి; దూరాలు నేరుగా అంచనా.', 'इस फ़ोन के सत्यापित मदद केंद्रों और रिपोर्टों से; दूरियाँ सीधा अनुमान।')}` : undefined}>
            {nearby ? (
              <>
                <GroupRow leading={<View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: nearby.sc.band === 'green' ? c.success : nearby.sc.band === 'amber' ? c.warning : c.accent, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: fonts.numBold, fontSize: 13, color: '#fff' }}>{Math.round(nearby.sc.score)}</Text></View>}
                  title={nearby.sc.band === 'green' ? t('safe') : nearby.sc.band === 'amber' ? t('careful') : t('unsafe')} sub={nearby.sc.reasons[0]?.text} onPress={() => go('map')} />
                {nearby.help ? <GroupRow icon="cross.case.fill" tint={c.accent} title={L(nearby.help.name)} sub={`${tr('Nearest 24×7 help', 'దగ్గరి 24×7 సహాయం', 'नज़दीकी 24×7 मदद')} · ${formatDistance(nearby.help.dist)}`} onPress={() => go('help-points')} /> : null}
              </>
            ) : <GroupRow icon="location.slash.fill" tint={c.muted} title={tr('Location not available', 'లొకేషన్ అందుబాటులో లేదు', 'लोकेशन उपलब्ध नहीं')} sub={tr('Allow location to see nearby help', 'దగ్గరి సహాయం చూడడానికి అనుమతి ఇవ్వండి', 'पास की मदद देखने के लिए अनुमति दें')} onPress={() => go('permissions')} />}
          </Group>

          {/* 6 · recent activity (meaningful events only) */}
          {recent.length ? (
            <Group title={tr('Recent activity', 'ఇటీవలి కార్యకలాపం', 'हाल की गतिविधि')} action={tr('See all', 'అన్నీ', 'सब देखें')} onAction={() => go('history')}>
              {recent.map((h) => (
                <GroupRow key={h.id} icon={h.source === 'drill' ? 'play.fill' : h.kind === 'medical' ? 'cross.case.fill' : 'sos'} tint={h.source === 'drill' ? c.info : c.accent}
                  title={h.source === 'drill' ? tr('Practice drill', 'అభ్యాసం', 'अभ्यास') : h.kind === 'medical' ? t('medicalSos') : h.silent ? t('silentSos') : 'SOS'}
                  sub={`${new Date(h.startedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${h.demo ? ` · ${tr('demo', 'డెమో', 'डेमो')}` : ''}`}
                  right={<StatusChip tone={h.phase === 'cancelled' ? 'off' : 'ok'} text={h.phase === 'cancelled' ? tr('Cancelled', 'రద్దు', 'रद्द') : tr('Ended', 'ముగిసింది', 'समाप्त')} />} />
              ))}
            </Group>
          ) : null}
        </View>
      </Animated.ScrollView>
      {/* page-coloured bar under the status bar, visible only once the hero has scrolled away (no seam at rest) */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: c.bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line2 }, barStyle]} />
      </View>
    </>
  );
}
