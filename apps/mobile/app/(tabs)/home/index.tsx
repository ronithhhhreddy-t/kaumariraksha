// Home (v5, boxed like the web app). Top to bottom:
//   ☰ · wordmark · ⚙ · the ONE SOS control on this screen (hold 3 s)
//   1. greeting card (orchid): date, greeting, an honest status line, Walk With Me + Share location
//   2. "Am I safe here?" score card (plum): score, colour tick bar, top reason, nearest 24×7 help
//   3. trusted-contact chips (tap to manage)
//   4. Today: the setup steps still to do + Safe Mode switch
//   5. quick-action tiles   6. recent activity (meaningful events only; a silent SOS is never listed here)
// Cards fade and rise in one after another (src/ui/motion.tsx); nothing moves when Reduce Motion is on. The tab bar's
// SOS accessory is hidden on this tab (app/(tabs)/_layout.tsx) so SOS is never shown twice here.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, Share, Platform } from 'react-native';
import { Stack, useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { i18n, computeScore, nearest, formatDistance, data, reasonText, type Fix } from '@mother/core';
import { fonts } from '@mother/ui-tokens';
import { T, Icon, Bloom, Banner, PressScale, Hero, TickBar, type SFSymbol } from '../../../src/ui';
import { Group, GroupRow, StatusChip, Serif } from '../../../src/ui/premium';
import { Rise } from '../../../src/ui/motion';
import { HoldToSOS } from '../../../src/ui/sos-accessory';
import { openDrawer } from '../../../src/nav/drawer';
import { routeForFeature } from '../../../src/nav/config';
import { useStore } from '../../../src/state/store';
import { readinessScore, startSiren, stopSiren, isSirenPlaying } from '../../../src/sos/engine';
import { onSafeMode, startSafeMode, stopSafeMode, safeModeState } from '../../../src/sos/safemode';
import { currentFix, quickFix } from '../../../src/platform/location';
import { useNearHelp, asHelpPoints } from '../../../src/map/near-help';
import { NearbyAlertsCard } from '../../../src/ui/nearby-alerts';
import { useT, useTheme } from '../../../src/theme';

// iOS insets the scroll view below the status bar itself (whether the screen sits under it or not); Android does not.
const IOS = Platform.OS === 'ios';

type HP = { id: string; type: string; name: { en: string; te?: string; hi?: string }; lat: number; lng: number; staffed24x7?: boolean };
const WHITE = '#ffffff';
/** where each setup step is done (pins: Settings → PINs) */
const TODO_SCREEN: Record<string, string> = { contacts: 'contacts', contacts2: 'contacts', medical: 'medical', name: 'my-account', drill: 'sos', location: 'permissions', notifications: 'permissions' };
const SOFT = 'rgba(255,255,255,0.82)';

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, tr, lang, L } = useT();
  const { c } = useTheme();
  const s = useStore((x) => x);
  const ready = readinessScore(s);
  const [sm, setSm] = useState(safeModeState());
  const [sirenOn, setSirenOn] = useState(isSirenPlaying());
  const [locPerm, setLocPerm] = useState<string>('unknown');
  const [fix, setFix] = useState<Fix | null>(null);
  useEffect(() => onSafeMode(setSm), []);
  useFocusEffect(useCallback(() => {
    Location.getForegroundPermissionsAsync().then((p) => setLocPerm(p.status)).catch(() => setLocPerm('unknown'));
    quickFix(setFix).catch(() => {});
  }, []));
  const go = (id: string) => { const r = routeForFeature(id); if (r) router.navigate(r as never, { withAnchor: true }); };

  const name = s.profile.name;
  const inc = s.incident && s.incident.phase === 'active' && !s.incident.silent && !s.incident.displayCancelled ? s.incident : null;
  const demoLoc = s.settings.demo && s.settings.useDemoLocation;
  const locOk = locPerm === 'granted' || demoLoc;
  const essentials = s.contacts.length > 0 && Boolean(s.pins.real) && locOk;
  // the status line never claims more than the phone has
  const status = inc ? t('helpOnWay')
    : sm.running ? tr('Safe Mode is listening on this phone.', 'సేఫ్ మోడ్ ఈ ఫోన్‌లో వింటోంది.', 'सेफ़ मोड इस फ़ोन पर सुन रहा है।')
      : essentials ? tr('Your safety companion is ready.', 'మీ భద్రతా సహాయి సిద్ధంగా ఉంది.', 'आपकी सुरक्षा साथी तैयार है।')
        : tr('A few things still need setting up.', 'ఇంకా కొన్ని సెటప్ చేయాలి.', 'कुछ चीज़ें अभी सेट करनी हैं।');
  const todo = ready.items.filter((i) => !i.ok);
  const done = ready.items.length - todo.length;
  const recent = [...s.history].filter((h) => !h.silent).sort((a, b) => b.startedAt - a.startedAt).slice(0, 3);
  const dateStr = new Date().toLocaleDateString(lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  const near = useNearHelp(fix);
  const nearby = useMemo(() => {
    if (!fix) return null;
    const help = asHelpPoints(near.places);
    if (!help.length) return null; // without real places the score would be a guess
    const sc = computeScore({ at: fix, date: new Date(), reports: (s.settings.demo ? data.demoReports() : []) as never[], helpPoints: help as never[] });
    const st = near.places.find((p) => p.kind === 'hospital' || p.kind === 'police');
    return { sc, help: st ? { name: st.name, dist: st.dist } : null };
  }, [fix?.lat, fix?.lng, near.places, s.settings.demo]);
  const band = nearby?.sc.band;
  const bandWord = band === 'green' ? t('safe') : band === 'amber' ? t('careful') : band ? t('unsafe') : '…';

  const shareLocation = async () => {
    const f = fix ?? (await currentFix(5000).catch(() => null));
    if (!f) return;
    const url = `https://maps.google.com/?q=${f.lat.toFixed(5)},${f.lng.toFixed(5)}`;
    await Share.share({ message: tr(`I am here: ${url}`, `నేను ఇక్కడ ఉన్నాను: ${url}`, `मैं यहाँ हूँ: ${url}`) }).catch(() => null);
  };

  const quick: { id: string; icon: SFSymbol; label: string; sub: string; tint: string; route?: string; onPress?: () => void }[] = [
    { id: 'siren', icon: sirenOn ? 'stop.fill' : 'speaker.wave.3.fill', label: sirenOn ? tr('Stop Siren', 'సైరన్ ఆపండి', 'सायरन रोकें') : tr('Siren', 'సైరన్', 'सायरन'), sub: tr('One-tap offline', 'ఒక-ట్యాప్ ఆఫ్‌లైన్', 'एक-टैप ऑफ़लाइन'), tint: c.accent, onPress: async () => { if (sirenOn) { stopSiren(); setSirenOn(false); } else { const ok = await startSiren(); setSirenOn(ok); } } },
    { id: 'fake-call', icon: 'phone.arrow.down.left', label: t('fakeCall'), sub: tr('Leave safely', 'సురక్షితంగా వెళ్ళండి', 'सुरक्षित निकलें'), tint: c.accent, route: '/fake-call' },
    { id: 'maternal-care', icon: 'heart.text.square', label: tr('Maternal Care', 'తల్లి & శిశువు', 'मातृ देखभाल'), sub: tr('ANC · Vaccines', 'ANC · టీకాలు', 'ANC · टीके'), tint: c.success, route: '/(tabs)/sakhi/care' },
    { id: 'rights-qa', icon: 'books.vertical', label: tr('Rights Q&A', 'హక్కుల Q&A', 'अधिकार Q&A'), sub: tr('50 offline Q&A', '50 ఆఫ్‌లైన్ Q&A', '50 ऑफ़लाइन Q&A'), tint: c.info, route: '/(tabs)/sakhi/rights' },
    { id: 'helplines', icon: 'phone.fill', label: tr('Helplines', 'హెల్ప్‌లైన్లు', 'हेल्पलाइन'), sub: '181 · 112 · 1098', tint: c.ink },
    { id: 'safe-mode', icon: 'ear.fill', label: tr('Voice alert', 'వాయిస్ అలర్ట్', 'आवाज़ अलर्ट'), sub: tr('Hears help words', 'సహాయ పదాలు', 'मदद के शब्द'), tint: c.info },
    { id: 'scam', icon: 'exclamationmark.shield', label: tr('Scam check', 'మోసం తనిఖీ', 'धोखा जाँच'), sub: tr('Before you pay', 'చెల్లించే ముందు', 'भुगतान से पहले'), tint: c.warning },
    { id: 'help-points', icon: 'cross.case.fill', label: tr('Nearby help', 'దగ్గరి సహాయం', 'पास की मदद'), sub: tr('Hospital, police', 'ఆసుపత్రి, పోలీస్', 'अस्पताल, पुलिस'), tint: c.success },
  ];
  const topBtn = { width: 42, height: 42, borderRadius: 21, backgroundColor: c.surface, alignItems: 'center' as const, justifyContent: 'center' as const };
  const chip = (icon: SFSymbol, text: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' }}>
      <Icon name={icon} size={12} color={WHITE} /><T v="small" w="bold" color={WHITE}>{text}</T>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t('tabHome') }} />
      <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentInsetAdjustmentBehavior={IOS ? 'automatic' : 'never'} automaticallyAdjustContentInsets={IOS}
        contentContainerStyle={{ paddingTop: IOS ? 8 : insets.top + 8, paddingHorizontal: 16, paddingBottom: Platform.OS === 'ios' ? 120 : 130, gap: 14 }} showsVerticalScrollIndicator={false}>

        {/* top bar */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={openDrawer} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Open menu', 'మెనూ తెరవండి', 'मेनू खोलें')} style={({ pressed }) => [topBtn, { opacity: pressed ? 0.6 : 1 }]}>
            <Icon name="line.3.horizontal" size={18} color={c.ink} />
          </Pressable>
          <Text style={{ flex: 1, fontFamily: fonts.uiXBold, fontSize: 16, color: c.ink, letterSpacing: -0.2 }}>MOTHER<Text style={{ color: c.accent }}>:001</Text></Text>
          <Pressable onPress={() => router.push('/settings')} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('settings')} style={({ pressed }) => [topBtn, { opacity: pressed ? 0.6 : 1 }]}>
            <Icon name="gearshape.fill" size={17} color={c.ink} />
          </Pressable>
          <HoldToSOS size={50} />
        </View>

        {s.settings.demo ? <Rise><Banner text={t('demoBanner')} tone="warn" icon="theatermasks.fill" /></Rise> : null}

        {inc ? (
          <Rise>
            <PressScale onPress={() => router.push('/sos')} accessibilityRole="button" accessibilityLabel={t('sosActive')}>
              <View style={{ backgroundColor: c.accent, borderRadius: 24, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Icon name="light.beacon.max.fill" color="#fff" />
                <View style={{ flex: 1 }}><T w="bold" color="#fff">{t('sosActive')}</T><T v="small" color={SOFT}>{tr('Tap to see what is happening', 'ఏమి జరుగుతోందో చూడండి', 'क्या हो रहा है देखें')}</T></View>
                <Icon name="chevron.right" color="#fff" size={13} />
              </View>
            </PressScale>
          </Rise>
        ) : null}

        {/* 1 · greeting card */}
        <Rise i={0}>
          <Hero g="orchid">
            <T v="small" w="bold" color={SOFT}>{dateStr}</T>
            <Text style={{ fontFamily: fonts.uiBold, fontSize: 26, lineHeight: 32, letterSpacing: -0.6, color: WHITE }} numberOfLines={2}>
              {i18n.greeting(lang)}{name ? ', ' : ''}{name ? <Serif size={29} color={WHITE}>{name}</Serif> : null}.
            </Text>
            <T color={SOFT}>{status}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {chip('person.2.fill', tr(`${s.contacts.length} ready to help`, `${s.contacts.length} మంది సిద్ధం`, `${s.contacts.length} मदद को तैयार`))}
              {chip('checkmark.circle.fill', tr(`${done}/${ready.items.length} set up`, `${done}/${ready.items.length} సెటప్`, `${done}/${ready.items.length} सेट`))}
              {sm.running ? chip('ear.fill', tr('Listening', 'వింటోంది', 'सुन रहा है')) : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <PressScale onPress={() => go('walk')} accessibilityRole="button" accessibilityLabel={tr('Walk With Me', 'నాతో నడువు', 'मेरे साथ चलो')} style={{ flex: 1 }}>
                <View style={{ height: 48, borderRadius: 24, backgroundColor: WHITE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Icon name="figure.walk" size={16} color="#4a1f52" /><T w="bold" color="#4a1f52" numberOfLines={1}>{tr('Walk With Me', 'నాతో నడువు', 'मेरे साथ चलो')}</T>
                </View>
              </PressScale>
              <PressScale onPress={shareLocation} accessibilityRole="button" accessibilityLabel={tr('Share my location', 'నా లొకేషన్ పంపు', 'मेरी लोकेशन भेजें')} style={{ flex: 1 }}>
                <View style={{ height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Icon name="location.fill" size={15} color={WHITE} /><T w="bold" color={WHITE} numberOfLines={1}>{tr('Share location', 'లొకేషన్ పంపు', 'लोकेशन भेजें')}</T>
                </View>
              </PressScale>
            </View>
            <View style={{ flexDirection: 'row', gap: 14, marginTop: 2 }}>
              <T v="caption" color={SOFT}>{tr('Area', 'ప్రాంతం', 'इलाका')}: <T v="caption" w="bold" color={WHITE}>{bandWord}</T></T>
              <T v="caption" color={SOFT}>{tr('Location', 'లొకేషన్', 'लोकेशन')}: <T v="caption" w="bold" color={WHITE}>{locPerm === 'granted' ? tr('On', 'ఆన్', 'चालू') : demoLoc ? tr('Demo', 'డెమో', 'डेमो') : tr('Off', 'ఆఫ్', 'बंद')}</T></T>
            </View>
          </Hero>
        </Rise>

        {/* 2 · Am I safe here? */}
        <Rise i={1}>
          <Hero g="plum" onPress={() => go('map')}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <T w="bold" color={WHITE} style={{ fontSize: 19 }}>{t('amISafe')}</T>
                <T v="small" color={SOFT}>{fix ? (fix.demo ? tr('Simulated location (demo)', 'నమూనా లొకేషన్ (డెమో)', 'नकली लोकेशन (डेमो)') : tr('Where you are now', 'మీరు ఇప్పుడు ఉన్న చోటు', 'आप अभी जहाँ हैं')) : tr('Finding your location…', 'లొకేషన్ వెతుకుతోంది…', 'लोकेशन ढूँढ रहा है…')}</T>
              </View>
              <Icon name="chevron.right" size={13} color={SOFT} />
            </View>
            {nearby ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
                  <Text style={{ fontFamily: fonts.numBold, fontSize: 52, lineHeight: 56, color: WHITE, letterSpacing: -1.5 }}>{Math.round(nearby.sc.score)}<Text style={{ fontSize: 22, color: 'rgba(255,255,255,0.5)' }}>/100</Text></Text>
                  <View style={{ marginBottom: 10, paddingHorizontal: 10, height: 24, borderRadius: 12, justifyContent: 'center', backgroundColor: band === 'green' ? c.success : band === 'amber' ? c.warning : c.accent }}>
                    <T v="caption" w="bold" color={WHITE}>{bandWord}</T>
                  </View>
                </View>
                <TickBar value={nearby.sc.score / 100} total={36} height={22} track="rgba(255,255,255,0.14)" />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <T v="small" color={SOFT} style={{ flex: 1 }} numberOfLines={2}>{(nearby.sc.reasons[0] ? reasonText(nearby.sc.reasons[0].text, lang) : null) ?? tr('All clear', 'అంతా బాగుంది', 'सब ठीक')}</T>
                  {nearby.help ? <T v="small" color={SOFT}>{tr('Help', 'సహాయం', 'मदद')}: <T v="small" w="bold" color={WHITE}>{formatDistance(nearby.help.dist)}</T></T> : null}
                </View>
              </>
            ) : (
              <T v="small" color={SOFT}>{locPerm === 'denied' ? tr('Allow location to see how safe this place is.', 'ఈ చోటు ఎంత సురక్షితమో చూడటానికి లొకేషన్ అనుమతించండి.', 'यह जगह कितनी सुरक्षित है, देखने के लिए लोकेशन दें।') : !fix || near.loading ? tr('Looking around you…', 'మీ చుట్టూ చూస్తోంది…', 'आपके आसपास देख रहे हैं…') : tr('No nearby help is saved for this area yet. Connect to the internet once.', 'ఈ ప్రాంతానికి దగ్గరి సహాయం ఇంకా సేవ్ కాలేదు. ఒకసారి ఇంటర్నెట్‌కు కనెక్ట్ అవ్వండి.', 'इस इलाके की मदद अभी सेव नहीं है। एक बार इंटरनेट से जुड़ें।')}</T>
            )}
          </Hero>
        </Rise>

        <NearbyAlertsCard fix={fix} allowed={locPerm === 'granted'} />

        {/* 3 · trusted contacts */}
        <Rise i={2}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }} style={{ marginHorizontal: -16 }}>
            <View style={{ width: 8 }} />
            <PressScale onPress={() => go('contacts')} accessibilityRole="button" accessibilityLabel={tr('Add trusted contact', 'కాంటాక్ట్ జోడించు', 'संपर्क जोड़ें')}>
              <View style={{ height: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line2, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="plus" size={13} color={c.ink2} /><T v="small" w="bold" color={c.ink2}>{tr('Add', 'జోడించు', 'जोड़ें')}</T>
              </View>
            </PressScale>
            {s.contacts.map((ct, i) => (
              <PressScale key={ct.id} onPress={() => go('contacts')} accessibilityRole="button" accessibilityLabel={`${ct.name}, ${i + 1}`}>
                <View style={{ height: 44, paddingLeft: 4, paddingRight: 14, borderRadius: 22, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Bloom name={ct.name} size={36} hue={(['rose', 'orchid', 'violet', 'mint', 'sky'] as const)[i % 5]} />
                  <T v="small" w="bold">{ct.name}</T>
                  <T v="caption" muted>{i + 1}{lang === 'en' ? ['st', 'nd', 'rd'][i] ?? 'th' : ''}{ct.relation ? ` · ${ct.relation}` : ''}</T>
                </View>
              </PressScale>
            ))}
          </ScrollView>
        </Rise>

        {/* 4 · Today */}
        <Rise i={3}>
          <Group title={tr('Today', 'ఈ రోజు', 'आज')} action={todo.length ? tr(`${todo.length} to do`, `${todo.length} చేయాలి`, `${todo.length} बाकी`) : undefined} onAction={todo.length ? () => go('shield-status') : undefined}>
            {todo.slice(0, 3).map((it) => (
              <GroupRow key={it.key} icon="circle.dashed" tint={c.warning} title={tr(it.label, it.te, it.hi)} sub={tr('Tap to set up', 'సెటప్ కోసం నొక్కండి', 'सेट करने के लिए दबाएँ')} onPress={() => (it.key === 'pins' ? router.push('/settings') : go(TODO_SCREEN[it.key] ?? 'shield-status'))} />
            ))}
            {!todo.length ? <GroupRow icon="checkmark.seal.fill" tint={c.success} title={tr('All safety steps done', 'అన్ని భద్రతా దశలు పూర్తి', 'सभी सुरक्षा कदम पूरे')} sub={tr('Practise an SOS drill once a month', 'నెలకోసారి SOS అభ్యాసం చేయండి', 'महीने में एक बार SOS अभ्यास करें')} /> : null}
            <GroupRow icon="ear.fill" tint={c.info} title={tr('Safe Mode', 'సేఫ్ మోడ్', 'सेफ़ मोड')} sub={sm.running ? tr('Listening for distress sounds', 'ప్రమాద శబ్దాల కోసం వింటోంది', 'खतरे की आवाज़ सुन रहा है') : tr('Turn on when walking alone', 'ఒంటరిగా నడిచేటప్పుడు ఆన్ చేయండి', 'अकेले चलते समय चालू करें')}
              right={<Pressable onPress={() => (sm.running ? stopSafeMode() : startSafeMode())} accessibilityRole="switch" accessibilityState={{ checked: sm.running }} accessibilityLabel={tr('Safe Mode', 'సేఫ్ మోడ్', 'सेफ़ मोड')} hitSlop={8}>
                <View style={{ width: 50, height: 30, borderRadius: 15, backgroundColor: sm.running ? c.success : c.surface3, padding: 3, alignItems: sm.running ? 'flex-end' : 'flex-start' }}><View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' }} /></View>
              </Pressable>} />
          </Group>
        </Rise>

        {/* 5 · quick actions */}
        <Rise i={4}>
          <View style={{ backgroundColor: c.surface, borderRadius: 28, padding: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
              <Icon name="bolt.fill" size={14} color={c.accent} /><T w="bold">{t('quickActions')}</T>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {quick.map((q) => (
                <PressScale key={q.id} onPress={() => (q.onPress ? q.onPress() : q.route ? router.push(q.route as never) : go(q.id))} style={{ width: '48.5%' }} accessibilityRole="button" accessibilityLabel={`${q.label}, ${q.sub}`}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, minHeight: 60, borderRadius: 18, backgroundColor: c.bg }}>
                    <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: q.tint + '1c', alignItems: 'center', justifyContent: 'center' }}><Icon name={q.icon} size={17} color={q.tint} /></View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T v="small" w="bold" numberOfLines={1}>{q.label}</T>
                      <T v="caption" muted numberOfLines={1}>{q.sub}</T>
                    </View>
                  </View>
                </PressScale>
              ))}
            </View>
          </View>
        </Rise>

        {/* 6 · nearest help + recent activity */}
        {nearby?.help ? (
          <Rise i={5}>
            <Group>
              <GroupRow icon="cross.case.fill" tint={c.accent} title={L(nearby.help.name)} sub={`${tr('Nearest 24×7 help', 'దగ్గరి 24×7 సహాయం', 'नज़दीकी 24×7 मदद')} · ${formatDistance(nearby.help.dist)}${fix?.demo ? tr(' · demo location', ' · డెమో', ' · डेमो') : ''}`} onPress={() => go('help-points')} />
            </Group>
          </Rise>
        ) : null}
        {recent.length ? (
          <Rise i={6}>
            <Group title={tr('Recent activity', 'ఇటీవలి కార్యకలాపం', 'हाल की गतिविधि')} action={tr('See all', 'అన్నీ', 'सब देखें')} onAction={() => go('history')}>
              {recent.map((h) => (
                <GroupRow key={h.id} icon={h.source === 'drill' ? 'play.fill' : h.kind === 'medical' ? 'cross.case.fill' : 'sos'} tint={h.source === 'drill' ? c.info : c.accent}
                  title={h.source === 'drill' ? tr('Practice drill', 'అభ్యాసం', 'अभ्यास') : h.kind === 'medical' ? t('medicalSos') : 'SOS'}
                  sub={`${new Date(h.startedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${h.demo ? ` · ${tr('practice', 'ప్రాక్టీస్', 'अभ्यास')}` : ''}`}
                  right={<StatusChip tone={h.phase === 'cancelled' ? 'off' : 'ok'} text={h.phase === 'cancelled' ? tr('Cancelled', 'రద్దు', 'रद्द') : tr('Ended', 'ముగిసింది', 'समाप्त')} />} />
              ))}
            </Group>
          </Rise>
        ) : null}
      </ScrollView>
    </>
  );
}
