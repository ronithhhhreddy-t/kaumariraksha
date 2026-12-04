// Map UI kit in the iOS 26 Maps language (Figma reference "Apple Maps iOS26" + the Directions screenshot): a floating
// rounded sheet with three detents, glass control stacks, a floating search pill, round action buttons, a stats row
// and the transport-mode segmented control. Original MOTHER:001 drawing; SF Symbols on iOS, Material on Android.
import React, { useEffect } from 'react';
import { View, Pressable, Text, Platform, useWindowDimensions, type ViewStyle, type StyleProp } from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, runOnJS } from 'react-native-reanimated';
import { fonts } from '@mother/ui-tokens';
import { T, Icon, type SFSymbol } from '../ui';
import { useTheme } from '../theme';

export const tap = () => { if (Platform.OS === 'ios') Haptics.selectionAsync().catch(() => {}); };

/** Translucent material (blur on iOS, solid on Android where blur is costly). */
export function Material({ children, style, radius = 26 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; radius?: number }) {
  const { c, dark } = useTheme();
  if (Platform.OS === 'ios') {
    return (
      <View style={[{ borderRadius: radius, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } }, style]}>
        <BlurView intensity={80} tint={dark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'} style={{ ...absoluteFill }} />
        <View style={{ ...absoluteFill, backgroundColor: dark ? 'rgba(30,30,34,0.35)' : 'rgba(255,255,255,0.45)' }} />
        {children}
      </View>
    );
  }
  return <View style={[{ borderRadius: radius, backgroundColor: c.surface, elevation: 10 }, style]}>{children}</View>;
}
const absoluteFill = { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 };

/** Vertical stack of round controls (Look Around / locate / layers), like the reference's right-hand pill. */
export function ControlStack({ items }: { items: { icon: SFSymbol; label: string; onPress: () => void; active?: boolean; tint?: string }[] }) {
  const { c } = useTheme();
  return (
    <Material radius={24} style={{ width: 48 }}>
      {items.map((it, i) => (
        <Pressable key={it.label} onPress={() => { tap(); it.onPress(); }} accessibilityRole="button" accessibilityLabel={it.label} accessibilityState={{ selected: !!it.active }}
          style={{ height: 48, alignItems: 'center', justifyContent: 'center', borderTopWidth: i ? 0.5 : 0, borderTopColor: c.line2 }}>
          <Icon name={it.icon} size={19} color={it.active ? '#1a73e8' : it.tint ?? c.ink} />
        </Pressable>
      ))}
    </Material>
  );
}

/** Small glass chip at the top-left (the reference shows weather there; we show the area safety check). */
export function CornerChip({ text, sub, dot, onPress, label }: { text: string; sub?: string; dot?: string; onPress?: () => void; label: string }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Material radius={16} style={{ paddingHorizontal: 12, paddingVertical: 7 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {dot ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: dot }} /> : null}
          <Text style={{ fontFamily: fonts.numBold, fontSize: 17, color: c.ink }}>{text}</Text>
        </View>
        {sub ? <Text style={{ fontFamily: fonts.ui, fontSize: 11, color: c.muted }}>{sub}</Text> : null}
      </Material>
    </Pressable>
  );
}

/** Search pill: magnifier, placeholder, mic, avatar initials (the avatar opens the menu). */
export function SearchPill({ placeholder, onPress, onMic, initials, onAvatar }: { placeholder: string; onPress: () => void; onMic?: () => void; initials: string; onAvatar: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Pressable onPress={onPress} style={{ flex: 1 }} accessibilityRole="search" accessibilityLabel={placeholder}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 23, paddingHorizontal: 14, backgroundColor: c.surface2 }}>
          <Icon name="magnifyingglass" size={17} color={c.muted} />
          <Text style={{ flex: 1, fontFamily: fonts.ui, fontSize: 17, color: c.muted }} numberOfLines={1}>{placeholder}</Text>
          {onMic ? <Pressable onPress={onMic} hitSlop={10} accessibilityLabel="Ask Sakhi"><Icon name="mic.fill" size={16} color={c.muted} /></Pressable> : null}
        </View>
      </Pressable>
      <Pressable onPress={onAvatar} accessibilityRole="button" accessibilityLabel="Menu and account">
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#8e9bb0', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.uiXBold, fontSize: 15, color: '#fff' }}>{initials}</Text>
        </View>
      </Pressable>
    </View>
  );
}

/** Floating sheet with detents (heights in points measured from the bottom inset). Drag the grabber/header to move it;
 *  `detent` is controlled so screens can open it to the right height. Interruptible spring, velocity aware. */
export function MapSheet({ detents, detent, onDetent, bottomInset, header, children }: { detents: number[]; detent: number; onDetent: (i: number) => void; bottomInset: number; header?: React.ReactNode; children?: React.ReactNode }) {
  const { height } = useWindowDimensions();
  const { c } = useTheme();
  const max = detents[detents.length - 1];
  const yFor = (i: number) => max - detents[i]; // translateY inside a box of height `max`
  const y = useSharedValue(yFor(detent));
  const start = useSharedValue(0);
  useEffect(() => { y.value = withSpring(yFor(detent), { damping: 26, stiffness: 260, mass: 0.9 }); }, [detent, detents.join(',')]);
  const pan = Gesture.Pan()
    .onBegin(() => { start.value = y.value; })
    .onUpdate((e) => { const n = start.value + e.translationY; y.value = n < 0 ? -Math.sqrt(-n) * 3 : n > max - detents[0] ? max - detents[0] + Math.sqrt(n - (max - detents[0])) * 3 : n; })
    .onEnd((e) => {
      const projected = y.value + e.velocityY * 0.12;
      let best = 0;
      for (let i = 0; i < detents.length; i++) if (Math.abs(max - detents[i] - projected) < Math.abs(max - detents[best] - projected)) best = i;
      y.value = withSpring(max - detents[best], { damping: 26, stiffness: 260, mass: 0.9, velocity: e.velocityY });
      runOnJS(onDetent)(best);
    });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: bottomInset, height: Math.min(max, height) }}>
      <Animated.View style={[{ position: 'absolute', left: 8, right: 8, top: 0, height: max }, style]}>
        <Material radius={32} style={{ flex: 1, backgroundColor: Platform.OS === 'ios' ? undefined : c.surface }}>
          <GestureDetector gesture={pan}>
            <View collapsable={false}>
              <View style={{ alignItems: 'center', paddingTop: 7, paddingBottom: 5 }} accessibilityRole="adjustable" accessibilityLabel="Sheet handle"
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => onDetent(Math.max(0, Math.min(detents.length - 1, detent + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}>
                <View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: c.line2 }} />
              </View>
              {header ? <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>{header}</View> : null}
            </View>
          </GestureDetector>
          {/* the sheet is as tall as its largest detent; keep content inside the part that is on screen */}
          <View style={{ flex: 1, paddingHorizontal: 14, paddingBottom: max - detents[Math.min(detent, detents.length - 1)] }}>{children}</View>
        </Material>
      </Animated.View>
    </View>
  );
}

/** Round icon button with a caption under it (Places row: Home / Work / Add; action rows). */
export function RoundAction({ icon, label, sub, onPress, tint = '#1a73e8', disabled }: { icon: SFSymbol; label: string; sub?: string; onPress?: () => void; tint?: string; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress?.(); }} disabled={disabled} accessibilityRole="button" accessibilityLabel={sub ? `${label}, ${sub}` : label} style={{ alignItems: 'center', width: 72, opacity: disabled ? 0.45 : 1 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={24} color={tint} /></View>
      <T v="caption" w="semi" style={{ marginTop: 5 }} numberOfLines={1}>{label}</T>
      {sub ? <T v="caption" color="#1a73e8" numberOfLines={1}>{sub}</T> : null}
    </Pressable>
  );
}

/** Wide action button (Directions / Call / Website) — the first one is filled. */
export function ActionButton({ icon, title, sub, onPress, filled, disabled }: { icon: SFSymbol; title: string; sub?: string; onPress?: () => void; filled?: boolean; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress?.(); }} disabled={disabled} accessibilityRole="button" accessibilityLabel={sub ? `${title}, ${sub}` : title}
      style={{ flex: 1, height: 56, borderRadius: 14, backgroundColor: filled ? '#1a73e8' : c.surface2, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : 1 }}>
      <Icon name={icon} size={17} color={filled ? '#fff' : '#1a73e8'} />
      <T v="caption" w="bold" color={filled ? '#fff' : '#1a73e8'} style={{ marginTop: 2 }} numberOfLines={1}>{sub ?? title}</T>
    </Pressable>
  );
}

/** Row of small stats separated by hairlines (Hours · Distance · Safety · Source). */
export function StatsRow({ items }: { items: { label: string; value: string; tone?: string }[] }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row' }}>
      {items.map((s, i) => (
        <View key={s.label} style={{ flex: 1, paddingHorizontal: 6, borderLeftWidth: i ? 0.5 : 0, borderLeftColor: c.line2 }} accessible accessibilityLabel={`${s.label}: ${s.value}`}>
          <T v="caption" muted numberOfLines={1}>{s.label}</T>
          <T v="small" w="bold" color={s.tone} numberOfLines={1}>{s.value}</T>
        </View>
      ))}
    </View>
  );
}

/** Transport-mode segmented control; only modes a provider really routes are passed in. */
export function ModeBar<M extends string>({ modes, value, onChange }: { modes: { k: M; icon: SFSymbol; label: string }[]; value: M; onChange: (m: M) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.surface2, borderRadius: 26, padding: 4 }} accessibilityRole="tablist">
      {modes.map((m) => {
        const on = m.k === value;
        return (
          <Pressable key={m.k} onPress={() => { tap(); onChange(m.k); }} accessibilityRole="tab" accessibilityLabel={m.label} accessibilityState={{ selected: on }}
            style={{ flex: 1, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.surface : 'transparent', shadowColor: '#000', shadowOpacity: on ? 0.12 : 0, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}>
            <Icon name={m.icon} size={20} color={on ? c.ink : c.muted} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Pill menu button ("Now ⌄", "Avoid ⌄"). */
export function MenuPill({ label, onPress, active }: { label: string; onPress: () => void; active?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: active ? '#1a73e8' : c.surface2 }}>
      <T w="semi" color={active ? '#fff' : c.ink}>{label}</T>
      <Icon name="chevron.down" size={12} color={active ? '#fff' : c.muted} />
    </Pressable>
  );
}

/** Close / share circle button for sheet headers. */
export function CircleButton({ icon, label, onPress }: { icon: SFSymbol; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}
      style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={15} color={c.muted} />
    </Pressable>
  );
}

/** Orange-dot list row (Recents) and result rows. */
export function PlaceRow({ icon, tint, title, sub, right, onPress, onMore }: { icon: SFSymbol; tint: string; title: string; sub?: string; right?: string; onPress: () => void; onMore?: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={[title, sub, right].filter(Boolean).join(', ')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={16} color="#fff" /></View>
      <View style={{ flex: 1, borderBottomWidth: 0.5, borderBottomColor: c.line2, paddingBottom: 10, marginBottom: -10 }}>
        <T w="semi" numberOfLines={1}>{title}</T>
        {sub ? <T v="small" muted numberOfLines={1}>{sub}</T> : null}
      </View>
      {right ? <T v="small" muted>{right}</T> : null}
      {onMore ? <Pressable onPress={onMore} hitSlop={10} accessibilityLabel={`More for ${title}`}><Icon name="ellipsis" size={16} color={c.muted} /></Pressable> : null}
    </Pressable>
  );
}

/** Section title with a chevron, e.g. "Places >". */
export function SectionTitle({ children, onPress }: { children: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 14, marginBottom: 6 }} accessibilityRole={onPress ? 'button' : 'header'}>
      <T w="bold" style={{ fontSize: 19 }}>{children}</T>
      {onPress ? <Icon name="chevron.right" size={13} color="#8e8e93" /> : null}
    </Pressable>
  );
}
