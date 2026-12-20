// Mobile side menu (☰ on every main tab). The ONE source of menu items is src/nav/config.ts (27 items in
// 4 groups + Home); this file only presents them. Layout, top to bottom (only the middle scrolls):
//   1. brand header (gradient mark, name, close)
//   2. profile card (initials, name, account, demo tag) → My Account
//   3. three quick actions that matter in a hurry: SOS · Walk With Me · Fake Call
//   4. search across every feature (en / te / hi labels, hints, descriptions and Sakhi's guide keywords)
//   5. every group as a short titled section (no accordions to dig through); each row has an icon tile, the name
//      and a one-line hint; the current screen is highlighted in the berry accent
//   6. pinned footer: EN / తెలుగు / हिन्दी segmented control and the version
// Slides in with a critically damped spring (fade with Reduce Motion); closes on selection, scrim, ✕, left swipe and
// the Android back button. Width is capped so the screen behind stays visible on large phones.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, TextInput, View, ScrollView, useWindowDimensions, StyleSheet, Platform } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming, runOnJS } from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { NAV, itemForPath, searchFeatures, routeForFeature, type NavGroup, type NavItem } from './config';
import { useSession } from '../platform/auth';
import { T, Icon, type SFSymbol } from '../ui';
import { useT, useTheme, springFor, gradients } from '../theme';
import { useStore, setSettings } from '../state/store';

/* ───────── open / close state (tiny external store) ───────── */
let open = false;
const subs = new Set<() => void>();
const set = (v: boolean) => { open = v; subs.forEach((f) => f()); };
export const openDrawer = () => set(true);
export const closeDrawer = () => set(false);
const useOpen = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => open);

/** ☰ for the top-left of each main tab's header (and floating on the map). */
export function MenuButton({ floating = false }: { floating?: boolean }) {
  const { c } = useTheme();
  const { tr } = useT();
  return (
    <Pressable onPress={() => { Haptics.selectionAsync().catch(() => {}); openDrawer(); }} hitSlop={10} accessibilityRole="button"
      accessibilityLabel={tr('Open menu', 'మెనూ తెరవండి', 'मेनू खोलें')}
      style={({ pressed }) => [{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 },
        floating ? { backgroundColor: c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line2, shadowColor: c.ink, shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 } : null]}>
      <Icon name="line.3.horizontal" size={19} color={c.ink} weight="semibold" />
    </Pressable>
  );
}

/** One quiet colour per group (icon tiles only; text stays ink). */
const groupTint = (id: NavGroup['id'], c: ReturnType<typeof useTheme>['c']) => ({ dashboard: c.ink, emergency: c.accent, travel: c.sky, private: c.info, support: c.success, account: c.ink2 })[id];

export function NavDrawer() {
  const isOpen = useOpen();
  const [mounted, setMounted] = useState(false);
  const router = useRouter();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { c, dark, reduceMotion } = useTheme();
  const { lang, tr, L } = useT();
  const session = useSession();
  const name = useStore((x) => x.profile.name);
  const demo = useStore((x) => x.settings.demo);
  const [q, setQ] = useState('');
  const W = Math.min(330, Math.round(width * 0.86));
  const x = useSharedValue(-W);
  const current = itemForPath(path);

  useEffect(() => {
    if (isOpen) {
      setMounted(true);
      x.value = reduceMotion ? withTiming(0, { duration: 1 }) : withSpring(0, springFor('ui'));
    } else if (mounted) {
      const done = () => { setMounted(false); setQ(''); };
      x.value = reduceMotion ? withTiming(-W, { duration: 1 }, () => runOnJS(done)()) : withTiming(-W, { duration: 220 }, () => runOnJS(done)());
    }
  }, [isOpen]);

  const panel = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const scrim = useAnimatedStyle(() => ({ opacity: 1 + x.value / W }));
  const swipe = Gesture.Pan().activeOffsetX([-12, 999]).onUpdate((e) => { x.value = Math.min(0, e.translationX); })
    .onEnd((e) => { if (e.translationX < -W * 0.3 || e.velocityX < -600) runOnJS(closeDrawer)(); else x.value = withSpring(0, springFor('ui')); });

  const goRoute = (route: string, same = false) => {
    Haptics.selectionAsync().catch(() => {});
    closeDrawer();
    if (same && !route.includes('?')) return;
    // withAnchor: the target tab's first screen goes underneath, so back always works (iOS back, Android back key)
    setTimeout(() => router.navigate(route as never, { withAnchor: true }), 180);
  };
  const go = (item: NavItem) => goRoute(item.route, current?.id === item.id);
  const results = useMemo(() => searchFeatures(q), [q]);
  const initials = (name || '').trim().split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
  const quick: { id: string; icon: SFSymbol; label: string; tone: 'sos' | 'soft' }[] = [
    { id: 'sos', icon: 'sos', label: tr('Emergency', 'అత్యవసరం', 'आपात'), tone: 'sos' },
    { id: 'walk', icon: 'figure.walk', label: tr('Walk with me', 'నాతో నడువు', 'साथ चलो'), tone: 'soft' },
    { id: 'fake-call', icon: 'phone.arrow.down.left', label: tr('Fake call', 'నకిలీ కాల్', 'नकली कॉल'), tone: 'soft' },
  ];

  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={closeDrawer} supportedOrientations={['portrait', 'landscape']}>
      <GestureHandlerRootView style={{ flex: 1 }}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, scrim]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeDrawer} accessibilityRole="button" accessibilityLabel={tr('Close menu', 'మెనూ మూసివేయండి', 'मेनू बंद करें')} />
      </Animated.View>
      <GestureDetector gesture={swipe}>
        <Animated.View accessibilityViewIsModal style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: W, backgroundColor: c.canvas, overflow: 'hidden',
          borderTopRightRadius: 28, borderBottomRightRadius: 28, shadowColor: '#2b1a2e', shadowOpacity: 0.25, shadowRadius: 28, shadowOffset: { width: 8, height: 0 }, elevation: 16 }, panel]}>

          {/* soft blush wash behind the header */}
          <LinearGradient pointerEvents="none" colors={dark ? ['rgba(162,71,127,0.28)', 'rgba(162,71,127,0)'] : ['#f9dbe7', 'rgba(251,247,249,0)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 260 }} />

          <View style={{ paddingTop: insets.top + 8 }}>
            {/* 1 · brand header */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, height: 44 }}>
              <LinearGradient colors={[...gradients.orchid.stops]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="shield.lefthalf.filled" size={17} color="#fff" />
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <T w="xbold" style={{ letterSpacing: -0.3, lineHeight: 19 }}>MOTHER<T w="xbold" color={c.accent}>:001</T></T>
                <T v="caption" color={c.ink2} style={{ fontSize: 11, lineHeight: 14 }}>Kaumari Raksha · {tr('women’s safety', 'మహిళల భద్రత', 'महिला सुरक्षा')}</T>
              </View>
              <Pressable onPress={closeDrawer} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Close menu', 'మెనూ మూసివేయండి', 'मेनू बंद करें')}
                style={({ pressed }) => ({ width: 32, height: 32, borderRadius: 16, backgroundColor: pressed ? c.surface3 : c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line2, alignItems: 'center', justifyContent: 'center' })}>
                <Icon name="xmark" size={12} color={c.ink} weight="bold" />
              </Pressable>
            </View>

            {/* 2 · profile card */}
            <Pressable onPress={() => goRoute(routeForFeature('my-account') ?? '/(tabs)/more/account')} accessibilityRole="button" accessibilityLabel={tr('Your account', 'మీ ఖాతా', 'आपका खाता')}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 12, padding: 10, borderRadius: 18,
                backgroundColor: pressed ? c.surface2 : c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line })}>
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                {initials ? <T w="bold" color={c.accent}>{initials}</T> : <Icon name="person.fill" size={18} color={c.accent} />}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <T w="bold" numberOfLines={1} style={{ flexShrink: 1 }}>{name || tr('Your profile', 'మీ ప్రొఫైల్', 'आपकी प्रोफ़ाइल')}</T>
                  {demo ? <View style={{ paddingHorizontal: 7, height: 18, borderRadius: 9, justifyContent: 'center', backgroundColor: c.warningSoft }} accessibilityLabel={tr('Demo data, not a verified identity', 'డెమో డేటా, ధృవీకరించిన గుర్తింపు కాదు', 'डेमो डेटा, सत्यापित पहचान नहीं')}><T v="caption" w="bold" color={c.warning} style={{ fontSize: 10, lineHeight: 12 }}>{tr('Demo', 'డెమో', 'डेमो')}</T></View> : null}
                </View>
                <T v="caption" muted numberOfLines={1}>{session ? session.user.email : tr('Guest · data stays on this phone', 'అతిథి · డేటా ఈ ఫోన్‌లోనే', 'मेहमान · डेटा इसी फ़ोन पर')}</T>
              </View>
              <Icon name="chevron.right" size={11} color={c.muted} />
            </Pressable>

            {/* 3 · quick actions */}
            <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 14, marginTop: 10 }}>
              {quick.map((a) => {
                const item = NAV.flatMap((g) => g.items).find((i) => i.id === a.id)!;
                const sos = a.tone === 'sos';
                return (
                  <Pressable key={a.id} onPress={() => go(item)} accessibilityRole="button" accessibilityLabel={a.label}
                    style={({ pressed }) => ({ flex: 1, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }],
                      backgroundColor: sos ? c.accent : c.surface, borderWidth: sos ? 0 : StyleSheet.hairlineWidth, borderColor: c.line2,
                      shadowColor: c.accent, shadowOpacity: sos ? 0.3 : 0, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: sos ? 3 : 0 })}>
                    <Icon name={a.icon} size={sos ? 20 : 17} color={sos ? '#fff' : c.accent} weight="bold" />
                    <T v="caption" w="bold" color={sos ? '#fff' : c.ink} numberOfLines={1} style={{ fontSize: 11 }}>{a.label}</T>
                  </Pressable>
                );
              })}
            </View>

            {/* 4 · search */}
            <View style={{ marginHorizontal: 14, marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 42, borderRadius: 21, backgroundColor: c.surface3 }}>
              <Icon name="magnifyingglass" size={14} color={c.muted} />
              <TextInput value={q} onChangeText={setQ} placeholder={tr('Search the app', 'యాప్‌లో వెతకండి', 'ऐप में खोजें')} placeholderTextColor={c.muted} returnKeyType="search" autoCorrect={false}
                style={{ flex: 1, color: c.ink, fontSize: 15, paddingVertical: Platform.OS === 'android' ? 0 : 8 }} accessibilityLabel={tr('Search the menu', 'మెనూలో వెతకండి', 'मेनू में खोजें')} />
              {q ? <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel={tr('Clear search', 'తుడిచివేయి', 'साफ़ करें')}><Icon name="xmark.circle.fill" size={16} color={c.muted} /></Pressable> : null}
            </View>
          </View>

          {/* 5 · navigation (the only scrolling part) */}
          <ScrollView style={{ flex: 1, marginTop: 6 }} contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 18 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {q ? (
              results.length ? (
                <View>
                  <Caption text={tr(`${results.length} found`, `${results.length} దొరికాయి`, `${results.length} मिले`)} />
                  {results.map((i) => <ItemRow key={i.id} item={i} active={current?.id === i.id} onPress={go} tint={groupTint(i.group, c)} sub={L(NAV.find((g) => g.id === i.group)!.title)} />)}
                </View>
              ) : <T muted center style={{ marginTop: 24 }}>{tr('Nothing matches', 'ఏదీ సరిపోలలేదు', 'कुछ नहीं मिला')} “{q}”</T>
            ) : (
              NAV.map((g) => (
                <View key={g.id} style={{ marginTop: g.id === 'dashboard' ? 4 : 10 }}>
                  {g.id !== 'dashboard' ? <Caption text={L(g.title)} /> : null}
                  {g.items.map((i) => <ItemRow key={i.id} item={i} active={current?.id === i.id} onPress={go} tint={groupTint(g.id, c)} />)}
                </View>
              ))
            )}
          </ScrollView>

          {/* 6 · pinned footer: language + version */}
          <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line2, gap: 8, backgroundColor: c.canvas }}>
            <View style={{ flexDirection: 'row', backgroundColor: c.surface3, borderRadius: 18, padding: 3 }} accessibilityRole="radiogroup" accessibilityLabel={tr('Language', 'భాష', 'भाषा')}>
              {(['en', 'te', 'hi'] as const).map((l) => (
                <Pressable key={l} onPress={() => { Haptics.selectionAsync().catch(() => {}); setSettings({ lang: l }); }} accessibilityRole="radio" accessibilityState={{ selected: lang === l }}
                  style={{ flex: 1, height: 32, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: lang === l ? c.surface : 'transparent',
                    shadowColor: '#2b1a2e', shadowOpacity: lang === l ? 0.08 : 0, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: lang === l ? 1 : 0 }}>
                  <T v="small" w={lang === l ? 'bold' : 'semi'} color={lang === l ? c.accent : c.ink2}>{{ en: 'English', te: 'తెలుగు', hi: 'हिन्दी' }[l]}</T>
                </Pressable>
              ))}
            </View>
            <T v="caption" muted center style={{ fontSize: 11 }}>MOTHER:001 · Kaumari Raksha · v5</T>
          </View>
        </Animated.View>
      </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

function Caption({ text }: { text: string }) {
  return <T v="caption" w="bold" muted style={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 4, letterSpacing: 0.9, textTransform: 'uppercase', fontSize: 11 }}>{text}</T>;
}

function ItemRow({ item, active, onPress, sub, tint }: { item: NavItem; active: boolean; onPress: (i: NavItem) => void; sub?: string; tint: string }) {
  const { c } = useTheme();
  const { L, tr } = useT();
  const line = sub ?? (item.status === 'blocked' ? tr('Limited on this phone', 'ఈ ఫోన్‌లో పరిమితం', 'इस फ़ोन पर सीमित') : item.hint ? L(item.hint) : undefined);
  return (
    <Pressable onPress={() => onPress(item)} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={L(item.label)} accessibilityHint={item.note ?? (item.hint ? L(item.hint) : undefined)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 14, marginVertical: 1,
        backgroundColor: active ? c.accentSoft : pressed ? c.surface2 : 'transparent' })}>
      {active ? <View style={{ position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderRadius: 2, backgroundColor: c.accent }} /> : null}
      <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: active ? c.accent : tint + '16', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={item.icon} size={16} color={active ? '#fff' : tint} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v="small" w={active ? 'bold' : 'semi'} color={active ? c.accent : c.ink} numberOfLines={1} style={{ fontSize: 15 }}>{L(item.label)}</T>
        {line ? <T v="caption" color={c.muted} numberOfLines={1}>{line}</T> : null}
      </View>
      {item.pin ? <Icon name="lock.fill" size={11} color={active ? c.accent : c.muted} /> : null}
    </Pressable>
  );
}
