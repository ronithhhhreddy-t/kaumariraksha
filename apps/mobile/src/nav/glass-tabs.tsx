// Android tab bar: a floating "liquid glass" capsule drawn in React Native, with the same five tabs, icons,
// labels and order as the native iOS bar (src/nav/tabs.ts).
//   • real blur of the screen behind it (expo-blur's RenderEffect method, Android 12+), a translucent surface on
//     top so text stays readable, and a plain translucent surface on older Android where blur is unavailable
//   • a hairline highlight and a soft top sheen for the glass edge, a shadow for depth
//   • the selected tab sits on a pill that slides with the shared spring (instant with Reduce Motion)
//   • hides while the keyboard is open; respects the gesture / 3-button navigation inset
//   • the same protection status + hold-to-SOS accessory the iOS bar shows, as a small glass capsule above it
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Tabs, TabList, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { usePathname } from 'expo-router';
import { BlurView, BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T, Icon } from '../ui';
import { SosAccessory } from '../ui/sos-accessory';
import { useTheme, useT, springFor } from '../theme';
import { TABS, tabForPath, type TabDef } from './tabs';

export const GLASS_BAR_HEIGHT = 64;
const SUPPORTS_BLUR = Platform.OS === 'android' && Number(Platform.Version) >= 31;

function Glass({ target, radius, children, style, night }: { target: React.RefObject<React.ComponentRef<typeof View> | null>; radius: number; children: React.ReactNode; style?: object; night?: boolean }) {
  const { c, dark: sysDark } = useTheme();
  const dark = night || sysDark;
  return (
    <View style={[{ borderRadius: radius, shadowColor: '#000', shadowOpacity: dark ? 0.5 : 0.16, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 14 }, style]}>
      <View style={{ flex: 1, borderRadius: radius, overflow: 'hidden' }}>
        {SUPPORTS_BLUR ? <BlurView blurTarget={target} blurMethod="dimezisBlurViewSdk31Plus" intensity={60} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: night ? (SUPPORTS_BLUR ? 'rgba(18,18,22,0.86)' : 'rgba(18,18,22,0.96)') : SUPPORTS_BLUR ? c.surface + (dark ? '99' : 'B8') : c.surface + 'F2' }]} />
        <LinearGradient colors={[dark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.65)', 'rgba(255,255,255,0)']} style={[StyleSheet.absoluteFill, { height: '55%' }]} pointerEvents="none" />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.9)' }]} />
        {children}
      </View>
    </View>
  );
}

function TabButton({ tab, isFocused, ref: _ref, ...props }: TabTriggerSlotProps & { tab: TabDef }) {
  const { c } = useTheme();
  const { t } = useT();
  return (
    <Pressable {...props} onPress={(e) => { if (!isFocused) Haptics.selectionAsync().catch(() => {}); props.onPress?.(e); }}
      accessibilityRole="tab" accessibilityState={{ selected: !!isFocused }} accessibilityLabel={t(tab.label)}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, height: GLASS_BAR_HEIGHT }}>
      <Icon name={isFocused ? tab.selected : tab.icon} size={21} color={isFocused ? '#2b1a2e' : 'rgba(255,255,255,0.62)'} />
      <T v="caption" w={isFocused ? 'bold' : 'semi'} color={isFocused ? '#2b1a2e' : 'rgba(255,255,255,0.62)'} numberOfLines={1}>{t(tab.label)}</T>
    </Pressable>
  );
}

export function GlassTabs() {
  const { c, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const target = useRef<React.ComponentRef<typeof View> | null>(null);
  const [w, setW] = useState(0);
  const [keyboard, setKeyboard] = useState(false);
  const active = Math.max(0, TABS.findIndex((x) => x.name === tabForPath(path)));
  const x = useSharedValue(0);
  const hide = useSharedValue(0);
  const item = w / TABS.length;

  useEffect(() => { x.value = reduceMotion ? active * item : withSpring(active * item, springFor('ui')); }, [active, item, reduceMotion]);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  useEffect(() => { hide.value = reduceMotion ? (keyboard ? 1 : 0) : withTiming(keyboard ? 1 : 0, { duration: 180 }); }, [keyboard, reduceMotion]);

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const lift = useAnimatedStyle(() => ({ opacity: 1 - hide.value, transform: [{ translateY: hide.value * 160 }] }));
  const bottom = Math.max(insets.bottom, 10) + 6;

  // expo-router/ui registers the tab routes by reading <TabList> as a DIRECT child of <Tabs>, with the
  // triggers as direct children of the TabList's asChild element, so the glass bar is that element.
  return (
    <Tabs options={{ backBehavior: "history" }} style={{ flex: 1, backgroundColor: c.bg }}>
      <BlurTargetView ref={target} style={{ flex: 1 }} collapsable={false}>
        <TabSlot />
      </BlurTargetView>
      {/* soft fade under the floating bar so content never shows hard edges in the gap below it */}
      <LinearGradient pointerEvents="none" colors={[c.bg + '00', c.bg + 'E6']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: bottom + GLASS_BAR_HEIGHT / 2 + 8 }} />
      {/* Home has its own SOS button in the hero, so this accessory shows on every other tab only */}
      {tabForPath(path) !== 'home' ? (
        <Animated.View pointerEvents={keyboard ? 'none' : 'box-none'} style={[{ position: 'absolute', left: 14, right: 14, bottom: bottom + GLASS_BAR_HEIGHT + 8 }, lift]}>
          <Glass target={target} radius={26} style={{ height: 52 }}>
            <SosAccessory placement="regular" />
          </Glass>
        </Animated.View>
      ) : null}
      <TabList asChild>
        <GlassBar target={target} bottom={bottom} lift={lift} hidden={keyboard} onWidth={setW}
          pill={w > 0 ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 6, top: 6, bottom: 6, width: item, borderRadius: 26, backgroundColor: '#ffffff' }, pill]} /> : null}>
          {TABS.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={`/(tabs)/${tab.name}` as never} asChild>
              <TabButton tab={tab} />
            </TabTrigger>
          ))}
        </GlassBar>
      </TabList>
    </Tabs>
  );
}

/** The floating capsule that holds the five tab buttons (the TabList's asChild element). */
function GlassBar({ target, bottom, lift, hidden, onWidth, pill, children }: {
  target: React.RefObject<React.ComponentRef<typeof View> | null>; bottom: number; lift: object; hidden: boolean;
  onWidth: (w: number) => void; pill: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <Animated.View pointerEvents={hidden ? 'none' : 'box-none'} style={[{ position: 'absolute', left: 14, right: 14, bottom, height: GLASS_BAR_HEIGHT }, lift]}>
      <Glass target={target} radius={GLASS_BAR_HEIGHT / 2} style={{ flex: 1 }} night>
        <View onLayout={(e: LayoutChangeEvent) => onWidth(e.nativeEvent.layout.width - 12)} style={{ flex: 1, paddingHorizontal: 6, flexDirection: 'row' }} accessibilityRole="tablist">
          {pill}
          {children}
        </View>
      </Glass>
    </Animated.View>
  );
}
