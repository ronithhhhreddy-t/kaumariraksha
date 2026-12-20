// MOTHER:001 React Native UI kit — the same visual language as the web app: warm canvas, white hairline
// cards, black pill buttons, gradient hero cards, big numbers with grey decimals, colour tick bars, dials,
// ring calendars, sparklines and scalloped "bloom" avatars. SF Symbols for icons on iOS, the matching Material
// Symbols on Android (expo-symbols, map in ./material.ts).
import React, { useEffect, useMemo } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type TextProps, type ViewStyle, type StyleProp, type TextStyle, type PressableProps, type ScrollViewProps } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import medium from 'expo-symbols/androidWeights/medium';
import { materialFor } from './material';
import Svg, { Circle, Path, G, Defs, LinearGradient as SvgLG, Stop } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withTiming, withSpring, Easing, useAnimatedStyle } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { ticks as TICKS, gradients, radii, space, type GradientName } from '@mother/ui-tokens';
import { useTheme, fontFor, typeStyle, springFor } from '../theme';

/* ───────── text ───────── */
type TProps = TextProps & { v?: 'hero' | 'title' | 'h2' | 'body' | 'small' | 'caption' | 'bigNumber'; w?: 'regular' | 'semi' | 'bold' | 'xbold'; color?: string; muted?: boolean; center?: boolean };
export function T({ v = 'body', w, color, muted, center, style, children, ...rest }: TProps) {
  const { c, scale } = useTheme();
  const str = typeof children === 'string' ? children : Array.isArray(children) ? children.filter((x) => typeof x === 'string').join('') : '';
  const weight = w ?? (v === 'hero' || v === 'title' || v === 'bigNumber' ? 'xbold' : v === 'h2' ? 'bold' : 'regular');
  return (
    <Text maxFontSizeMultiplier={1.6} style={[typeStyle(v, scale), { fontFamily: fontFor(str, weight), color: color ?? (muted ? c.muted : c.ink), textAlign: center ? 'center' : undefined }, style]} {...rest}>
      {children}
    </Text>
  );
}

/* ───────── icons ───────── */
export function Icon({ name, size = 20, color, weight = 'semibold' }: { name: SFSymbol; size?: number; color?: string; weight?: 'regular' | 'medium' | 'semibold' | 'bold' }) {
  const { c } = useTheme();
  return <SymbolView name={{ ios: name, android: materialFor(name) as never, web: materialFor(name) as never }} size={size} tintColor={color ?? c.ink} weight={{ ios: weight, android: medium }} resizeMode="scaleAspectFit" style={{ width: size, height: size }} />;
}

/* ───────── layout ───────── */
export function Screen({ children, contentStyle, scrollRef, ...rest }: ScrollViewProps & { contentStyle?: StyleProp<ViewStyle>; scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>> }) {
  const { c } = useTheme();
  return (
    <ScrollView ref={scrollRef} contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[{ paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: Platform.OS === 'android' ? 190 : 140, gap: 14 }, contentStyle]} keyboardShouldPersistTaps="handled" {...rest}>
      {children}
    </ScrollView>
  );
}
export function Card({ children, style, onPress, a11y }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; a11y?: string }) {
  const { c } = useTheme();
  const body = <View style={[{ backgroundColor: c.surface, borderRadius: 24, padding: space.xl, gap: space.sm, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 }, style]}>{children}</View>;
  return onPress ? <PressScale onPress={onPress} accessibilityLabel={a11y} accessibilityRole="button">{body}</PressScale> : body;
}
export function Section({ title, action, onAction, children }: { title: string; action?: string; onAction?: () => void; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.sm, marginTop: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 }}>
        <T v="h2">{title}</T>
        {action ? <Pressable onPress={onAction} hitSlop={12} accessibilityRole="button"><T v="small" w="semi" color={c.accent}>{action}</T></Pressable> : null}
      </View>
      {children}
    </View>
  );
}
export const Row = ({ children, gap = space.sm, style }: { children: React.ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
export const Spacer = () => <View style={{ flex: 1 }} />;

/* ───────── press feedback (spring scale) ───────── */
export function PressScale({ children, onPress, style, disabled, ...rest }: PressableProps & { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useSharedValue(1);
  const { reduceMotion } = useTheme();
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable style={style} disabled={disabled} onPressIn={() => { if (!reduceMotion) s.value = withSpring(0.97, springFor('press')); }} onPressOut={() => { s.value = withSpring(1, springFor('press')); }} onPress={(e) => { Haptics.selectionAsync().catch(() => {}); onPress?.(e); }} {...rest}>
      <Animated.View style={a}>{children}</Animated.View>
    </Pressable>
  );
}

/* ───────── buttons ───────── */
/** @param touchOnly for anything that sends an SOS: a key press (Enter after typing) can never reach it. TalkBack still can. */
export function Button({ title, onPress, kind = 'primary', icon, disabled, style, small, touchOnly }: { touchOnly?: boolean; title: string; onPress: () => void; kind?: 'primary' | 'accent' | 'ghost' | 'soft' | 'danger'; icon?: SFSymbol; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const { c, dark } = useTheme();
  const bg = { primary: dark ? '#fff' : '#2b1a2e', accent: c.accent, ghost: 'transparent', soft: c.surface3, danger: c.accent }[kind];
  const fg = { primary: dark ? '#111' : '#fff', accent: '#fff', ghost: c.ink, soft: c.ink, danger: '#fff' }[kind];
  // layout keys (flex, width, margins) belong on the outer pressable so buttons can share a row evenly
  const { flex, flexGrow, flexShrink, flexBasis, alignSelf, width, margin, marginTop, marginBottom, marginLeft, marginRight, marginHorizontal, marginVertical, ...visual } = StyleSheet.flatten(style) ?? {};
  const outer = { flex, flexGrow, flexShrink, flexBasis, alignSelf, width, margin, marginTop, marginBottom, marginLeft, marginRight, marginHorizontal, marginVertical };
  return (
    <PressScale onPress={onPress} disabled={disabled} focusable={!touchOnly} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled }} style={outer}>
      <View style={[{ minHeight: 48, paddingHorizontal: small ? 16 : 22, borderRadius: radii.pill, backgroundColor: bg, borderWidth: kind === 'ghost' ? 1 : 0, borderColor: c.line2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: disabled ? 0.4 : 1 }, visual]}>
        {icon ? <Icon name={icon} size={small ? 15 : 18} color={fg} /> : null}
        <T v={small ? 'small' : 'body'} w="bold" color={fg} numberOfLines={1}>{title}</T>
      </View>
    </PressScale>
  );
}

/* ───────── gradient hero card ───────── */
export function Hero({ g = 'dusk', children, style, onPress }: { g?: GradientName; children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const grad = gradients[g];
  const inner = (
    <View style={[{ borderRadius: radii.xl, overflow: 'hidden' }, style]}>
      <LinearGradient colors={grad.stops as unknown as [string, string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[grad.glow + '00', grad.glow + '66']} start={{ x: 0.3, y: 0.4 }} end={{ x: 1, y: 1.1 }} style={StyleSheet.absoluteFill} />
      <View style={{ padding: space.xl, gap: space.sm }}>{children}</View>
    </View>
  );
  return onPress ? <PressScale onPress={onPress} accessibilityRole="button">{inner}</PressScale> : inner;
}

/* ───────── big number with grey decimals ("79,1%") ───────── */
export function BigNumber({ value, decimals = 0, suffix = '', color, size = 'bigNumber' }: { value: number; decimals?: number; suffix?: string; color?: string; size?: 'bigNumber' | 'hero' | 'title' }) {
  const { c } = useTheme();
  const [int, dec] = value.toFixed(decimals).split('.');
  return (
    <Text accessibilityLabel={`${value.toFixed(decimals)}${suffix}`} style={[typeStyle(size), { fontFamily: fontFor('0', 'xbold'), color: color ?? c.ink, fontVariant: ['tabular-nums'] }]}>
      {int}
      {dec ? <Text style={{ color: (color ?? c.ink) + '66' }}>.{dec}</Text> : null}
      {suffix ? <Text style={{ fontSize: 22, color: (color ?? c.ink) + '99' }}>{suffix}</Text> : null}
    </Text>
  );
}

/* ───────── colour tick bar ───────── */
export function TickBar({ value, total = 40, height = 26, track }: { value: number; total?: number; height?: number; track?: string }) {
  const { c } = useTheme();
  const on = Math.round(Math.max(0, Math.min(1, value)) * total);
  return (
    <View style={{ flexDirection: 'row', gap: 3, height }} accessibilityLabel={`${Math.round(value * 100)} percent`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, borderRadius: 2, backgroundColor: i < on ? TICKS[Math.floor((i / total) * TICKS.length)] : track ?? c.surface3 }} />
      ))}
    </View>
  );
}

/* ───────── ring (progress) ───────── */
const ACircle = Animated.createAnimatedComponent(Circle);
export function Ring({ value, size = 64, stroke = 7, color, track, children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }) {
  const { c, reduceMotion } = useTheme();
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => { p.value = reduceMotion ? value : withTiming(value, { duration: 700, easing: Easing.out(Easing.cubic) }); }, [value, reduceMotion]);
  const ap = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - Math.max(0, Math.min(1, p.value))) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? c.surface3} strokeWidth={stroke} fill="none" />
        <ACircle cx={size / 2} cy={size / 2} r={r} stroke={color ?? c.accent} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${len} ${len}`} animatedProps={ap} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {children}
    </View>
  );
}

/* ───────── dial (safety score) ───────── */
export function Dial({ value, size = 150, label }: { value: number; size?: number; label?: string }) {
  const { c } = useTheme();
  const r = size / 2 - 12;
  const start = Math.PI * 0.75, sweep = Math.PI * 1.5;
  const arc = (t: number) => { const a = start + sweep * t; return [size / 2 + r * Math.cos(a), size / 2 + r * Math.sin(a)]; };
  const path = (t: number) => { const [x0, y0] = arc(0); const [x1, y1] = arc(t); return `M ${x0} ${y0} A ${r} ${r} 0 ${sweep * t > Math.PI ? 1 : 0} 1 ${x1} ${y1}`; };
  const v = Math.max(0.001, Math.min(1, value / 100));
  const col = value >= 65 ? c.success : value >= 45 ? c.warning : c.accent;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${label ?? 'Score'} ${Math.round(value)} out of 100`}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Path d={path(1)} stroke={c.surface3} strokeWidth={12} fill="none" strokeLinecap="round" />
        <Path d={path(v)} stroke={col} strokeWidth={12} fill="none" strokeLinecap="round" />
        {Array.from({ length: 21 }, (_, i) => { const [x, y] = arc(i / 20); const [x2, y2] = [size / 2 + (r - 16) * Math.cos(start + sweep * (i / 20)), size / 2 + (r - 16) * Math.sin(start + sweep * (i / 20))]; return <Path key={i} d={`M ${x2} ${y2} L ${x2 + (x - x2) * 0.3} ${y2 + (y - y2) * 0.3}`} stroke={c.line2} strokeWidth={2} />; })}
      </Svg>
      <BigNumber value={value} size="hero" />
      {label ? <T v="caption" muted>{label}</T> : null}
    </View>
  );
}

/* ───────── sparkline ───────── */
export function Sparkline({ data, width = 120, height = 36, color }: { data: number[]; width?: number; height?: number; color?: string }) {
  const { c } = useTheme();
  if (data.length < 2) return <View style={{ width, height }} />;
  const min = Math.min(...data), max = Math.max(...data), span = max - min || 1;
  const pts = data.map((d, i) => [(i / (data.length - 1)) * width, height - 3 - ((d - min) / span) * (height - 6)]);
  const dPath = pts.map((p, i) => `${i ? 'L' : 'M'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  return (
    <Svg width={width} height={height}>
      <Defs><SvgLG id="sg" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={color ?? c.accent} stopOpacity="0.25" /><Stop offset="1" stopColor={color ?? c.accent} stopOpacity="0" /></SvgLG></Defs>
      <Path d={`${dPath} L ${width} ${height} L 0 ${height} Z`} fill="url(#sg)" />
      <Path d={dPath} stroke={color ?? c.accent} strokeWidth={2} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

/* ───────── ring calendar (vaccine visits) ───────── */
export function RingCalendar({ items, size = 168 }: { items: { done: boolean; due: boolean; overdue: boolean }[]; size?: number }) {
  const { c } = useTheme();
  const r = size / 2 - 14;
  return (
    <Svg width={size} height={size}>
      {items.map((it, i) => {
        const a0 = -Math.PI / 2 + (i / items.length) * Math.PI * 2 + 0.06;
        const a1 = -Math.PI / 2 + ((i + 1) / items.length) * Math.PI * 2 - 0.06;
        const p = (a: number) => [size / 2 + r * Math.cos(a), size / 2 + r * Math.sin(a)];
        const [x0, y0] = p(a0); const [x1, y1] = p(a1);
        const col = it.done ? c.success : it.overdue ? c.accent : it.due ? c.warning : c.surface3;
        return <Path key={i} d={`M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`} stroke={col} strokeWidth={14} strokeLinecap="round" fill="none" />;
      })}
    </Svg>
  );
}

/* ───────── bloom avatar (scalloped flower) ───────── */
export function Bloom({ name, size = 48, hue = 'rose' }: { name: string; size?: number; hue?: GradientName }) {
  const g = gradients[hue];
  const petals = 9, R = size / 2, r = R * 0.82;
  const d = useMemo(() => {
    let s = '';
    for (let i = 0; i < petals; i++) {
      const a0 = (i / petals) * Math.PI * 2, a1 = ((i + 1) / petals) * Math.PI * 2, am = (a0 + a1) / 2;
      const p0 = [R + r * Math.cos(a0), R + r * Math.sin(a0)], p1 = [R + r * Math.cos(a1), R + r * Math.sin(a1)], cp = [R + R * 1.08 * Math.cos(am), R + R * 1.08 * Math.sin(am)];
      s += `${i ? '' : `M ${p0[0]} ${p0[1]} `}Q ${cp[0]} ${cp[1]} ${p1[0]} ${p1[1]} `;
    }
    return s + 'Z';
  }, [size]);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={name}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs><SvgLG id={`b${hue}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={g.stops[1]} /><Stop offset="1" stopColor={g.stops[2]} /></SvgLG></Defs>
        <Path d={d} fill={`url(#b${hue})`} />
      </Svg>
      <T v="body" w="bold" color="#fff">{(name || '?').trim().slice(0, 1).toUpperCase()}</T>
    </View>
  );
}

/* ───────── tags, list rows, empty states ───────── */
export function Tag({ text, tone = 'info', icon }: { text: string; tone?: 'info' | 'ok' | 'warn' | 'bad' | 'muted'; icon?: SFSymbol }) {
  const { c } = useTheme();
  const map = { info: [c.infoSoft, c.info], ok: [c.successSoft, c.success], warn: [c.warningSoft, c.warning], bad: [c.accentSoft, c.accent], muted: [c.surface3, c.ink2] } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radii.pill, alignSelf: 'flex-start' }}>
      {icon ? <Icon name={icon} size={12} color={fg} /> : null}
      <T v="caption" w="semi" color={fg}>{text}</T>
    </View>
  );
}
export function ListRow({ icon, title, sub, right, onPress, tint }: { icon?: SFSymbol; title: string; sub?: string; right?: React.ReactNode; onPress?: () => void; tint?: string }) {
  const { c } = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8 }}>
      {icon ? <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: (tint ?? c.accent) + '1f', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={18} color={tint ?? c.accent} /></View> : null}
      <View style={{ flex: 1 }}>
        <T w="semi">{title}</T>
        {sub ? <T v="small" muted>{sub}</T> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron.right" size={14} color={c.muted} /> : null)}
    </View>
  );
  return onPress ? <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={title}>{body}</PressScale> : body;
}
export function Empty({ icon = 'tray', title, sub, action, onAction }: { icon?: SFSymbol; title: string; sub?: string; action?: string; onAction?: () => void }) {
  const { c } = useTheme();
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space.xxl }}>
      <Icon name={icon} size={30} color={c.muted} />
      <T w="semi" center>{title}</T>
      {sub ? <T v="small" muted center>{sub}</T> : null}
      {action && onAction ? <Button title={action} onPress={onAction} small /> : null}
    </Card>
  );
}
export function Banner({ text, tone = 'warn', icon = 'exclamationmark.triangle.fill' }: { text: string; tone?: 'warn' | 'info' | 'bad' | 'ok'; icon?: SFSymbol }) {
  const { c } = useTheme();
  const [bg, fg] = { warn: [c.warningSoft, c.warning], info: [c.infoSoft, c.info], bad: [c.accentSoft, c.accent], ok: [c.successSoft, c.success] }[tone];
  return <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: bg, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20 }}><Icon name={icon} size={16} color={fg} /><T v="small" color={fg} style={{ flex: 1 }}>{text}</T></View>;
}

export const styles = StyleSheet.create({ grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md } });
export type { SFSymbol };
export { G };
export const textStyle = (s: TextStyle) => s;
