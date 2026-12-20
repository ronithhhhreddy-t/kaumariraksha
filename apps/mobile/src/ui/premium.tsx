// Premium layer of the MOTHER:001 kit (redesign, Nov 2026). Visual language taken from the reference set:
//   • atmospheric vertical gradients with soft glows (wellness reference) → <Atmosphere>, <Orb>, <WeekStrip>
//   • serif-italic accent words inside sans headlines → <Serif>
//   • dashed pill chips with serif text → <DashedChip>
//   • floating translucent controls and chips over maps → <Glass>, <GlassChip>, <GlassButton>
//   • white sheet that rises over a coloured top → <Sheet>
//   • calm grouped lists with hairline separators (monochrome reference) → <Group>, <GroupRow>
//   • compact status chips and timelines for live states → <StatusChip>, <Timeline>
// Glass is used only where something floats over content (map, gradient). Everything else is plain surface.
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle, type TextStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import Svg, { Circle, Defs, LinearGradient as SvgLG, RadialGradient, Stop, Rect } from 'react-native-svg';
import { gradients, fonts, radii, space, surfaces, type GradientName } from '@mother/ui-tokens';
import { T, Icon, PressScale, type SFSymbol } from './index';
import { useTheme, fontFor } from '../theme';

const IOS = Platform.OS === 'ios';

/* ───────── serif italic accent (Latin text only; Telugu / Devanagari fall back to the script font) ───────── */
export function Serif({ children, size, color, style }: { children: string; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const { c } = useTheme();
  const latin = !/[ऀ-ॿఀ-౿]/.test(children);
  return <Text style={[{ fontFamily: latin ? fonts.serifItalic : fontFor(children, 'regular'), fontSize: size, color: color ?? c.ink, letterSpacing: latin ? -0.2 : 0 }, style]}>{children}</Text>;
}

/** Headline that mixes a sans part and a serif-italic part: "Let's keep your days" + "safer". */
export function Headline({ sans, serif, after, size = 34, color, center }: { sans: string; serif?: string; after?: string; size?: number; color?: string; center?: boolean }) {
  const { c } = useTheme();
  const col = color ?? c.ink;
  return (
    <Text style={{ fontFamily: fontFor(sans, 'xbold'), fontSize: size, lineHeight: size * 1.08, letterSpacing: -size * 0.03, color: col, textAlign: center ? 'center' : undefined }} accessibilityRole="header">
      {sans}{serif ? ' ' : ''}{serif ? <Serif size={size * 1.12} color={col}>{serif}</Serif> : null}{after ? ` ${after}` : ''}
    </Text>
  );
}

/* ───────── atmosphere: full-bleed vertical gradient with two soft glows ───────── */
export function Atmosphere({ g = 'orchid', children, style, height }: { g?: GradientName; children?: React.ReactNode; style?: StyleProp<ViewStyle>; height?: number }) {
  const grad = gradients[g];
  return (
    <View style={[{ overflow: 'hidden' }, height ? { height } : null, style]}>
      <LinearGradient colors={grad.stops as unknown as [string, string, string]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id="glowA" cx="85%" cy="18%" r="55%"><Stop offset="0" stopColor="#ffffff" stopOpacity="0.28" /><Stop offset="1" stopColor="#ffffff" stopOpacity="0" /></RadialGradient>
          <RadialGradient id="glowB" cx="10%" cy="85%" r="60%"><Stop offset="0" stopColor={grad.glow} stopOpacity="0.22" /><Stop offset="1" stopColor={grad.glow} stopOpacity="0" /></RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#glowA)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#glowB)" />
      </Svg>
      {children}
    </View>
  );
}

/* ───────── glass orb with a progress arc (score / readiness / timer) ───────── */
export function Orb({ value, size = 250, children, glow, track = 'rgba(255,255,255,0.18)', label }: { value: number; size?: number; children?: React.ReactNode; glow?: string; track?: string; label?: string }) {
  const g = glow ?? gradients.orchid.glow;
  const stroke = 4;
  const r = size / 2 - stroke * 2;
  const len = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  const a = -Math.PI / 2 - (1 - v) * 0; // arc starts at top, clockwise
  const end = -Math.PI / 2 + v * Math.PI * 2;
  const knob = [size / 2 + r * Math.cos(end), size / 2 + r * Math.sin(end)];
  void a;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={label}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="orbFill" cx="50%" cy="40%" r="60%"><Stop offset="0" stopColor="#ffffff" stopOpacity="0.30" /><Stop offset="0.7" stopColor="#ffffff" stopOpacity="0.10" /><Stop offset="1" stopColor="#ffffff" stopOpacity="0.04" /></RadialGradient>
          <SvgLG id="orbArc" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={g} stopOpacity="0.55" /><Stop offset="1" stopColor={g} stopOpacity="1" /></SvgLG>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r - 1} fill="url(#orbFill)" stroke="rgba(255,255,255,0.35)" strokeWidth={1} />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="url(#orbArc)" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${len * v} ${len}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        {v > 0.01 ? <Circle cx={knob[0]} cy={knob[1]} r={6} fill="#ffffff" /> : null}
      </Svg>
      {children}
    </View>
  );
}

/* ───────── week strip: seven day circles, today filled ───────── */
export function WeekStrip({ marks = [], onDark = true, lang = 'en' }: { marks?: number[]; onDark?: boolean; lang?: 'en' | 'te' | 'hi' }) {
  const now = new Date();
  const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7)); monday.setHours(0, 0, 0, 0);
  const L = { en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], te: ['సో', 'మం', 'బు', 'గు', 'శు', 'శ', 'ఆ'], hi: ['सो', 'मं', 'बु', 'गु', 'शु', 'श', 'र'] }[lang];
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.sm }} accessibilityLabel="This week">
      {L.map((d, i) => {
        const day = new Date(monday); day.setDate(monday.getDate() + i);
        const today = day.toDateString() === now.toDateString();
        const past = day < now && !today;
        const mark = marks.some((t) => new Date(t).toDateString() === day.toDateString());
        return (
          <View key={i} style={{ alignItems: 'center', gap: 4 }}>
            <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: today ? '#ffffff' : onDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.05)', borderWidth: today ? 0 : 1, borderColor: onDark ? 'rgba(255,255,255,' + (past ? '0.35' : '0.18') + ')' : 'rgba(0,0,0,0.08)', borderStyle: past ? 'solid' : 'dashed' }}>
              <Text style={{ fontFamily: fonts.serif, fontSize: 15, color: today ? '#2b1a2e' : onDark ? 'rgba(255,255,255,0.9)' : '#2b1a2e' }}>{d}</Text>
            </View>
            <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: mark ? (onDark ? '#ffffff' : '#2b1a2e') : 'transparent' }} />
          </View>
        );
      })}
    </View>
  );
}

/* ───────── white sheet that overlaps a coloured top ───────── */
export function Sheet({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.surface, borderTopLeftRadius: surfaces.sheetRadius, borderTopRightRadius: surfaces.sheetRadius, marginTop: -surfaces.sheetRadius, paddingHorizontal: space.xl, paddingTop: space.xxl, gap: space.md }, style]}>{children}</View>;
}

/* ───────── dashed pill chip with serif-italic label (selection / suggestions) ───────── */
export function DashedChip({ label, onPress, selected, onDark, icon }: { label: string; onPress?: () => void; selected?: boolean; onDark?: boolean; icon?: SFSymbol }) {
  const { c } = useTheme();
  const ink = onDark ? '#ffffff' : c.ink;
  const latin = !/[ऀ-ॿఀ-౿]/.test(label);
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: radii.pill, borderWidth: 1.2, borderStyle: selected ? 'solid' : 'dashed', borderColor: selected ? (onDark ? '#fff' : c.ink) : onDark ? 'rgba(255,255,255,0.7)' : c.line2, backgroundColor: selected ? (onDark ? 'rgba(255,255,255,0.22)' : c.skySoft) : 'transparent' }}>
      {icon ? <Icon name={icon} size={14} color={ink} /> : null}
      <Text style={{ fontFamily: latin ? fonts.serifItalic : fontFor(label, 'regular'), fontSize: latin ? 18 : 14, color: ink }} numberOfLines={1}>{label}</Text>
    </View>
  );
  return onPress ? <PressScale focusable={false} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }}>{body}</PressScale> : body;
}

/* ───────── glass: translucent floating surface (iOS real blur; Android translucent, since a map can't be blurred) ───────── */
export function Glass({ children, style, radius = radii.pill, tint = 'light', strong }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; radius?: number; tint?: 'light' | 'dark'; strong?: boolean }) {
  const dark = tint === 'dark';
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 }, style]}>
      {IOS ? <BlurView intensity={strong ? 60 : 40} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: dark ? (IOS ? 'rgba(20,20,28,0.35)' : 'rgba(20,20,28,0.72)') : IOS ? 'rgba(255,255,255,0.30)' : 'rgba(255,255,255,0.86)' }]} />
      <LinearGradient pointerEvents="none" colors={[dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']} style={[StyleSheet.absoluteFill, { height: '60%' }]} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1, borderColor: dark ? surfaces.glassEdgeDark : surfaces.glassEdge }]} />
      {children}
    </View>
  );
}

/** Glass chip with an optional count bubble ("Police · 12"); the active one is solid white. */
export function GlassChip({ label, count, active, onPress, tint = 'dark' }: { label: string; count?: number; active?: boolean; onPress?: () => void; tint?: 'light' | 'dark' }) {
  const fg = active ? '#2b1a2e' : tint === 'dark' ? '#ffffff' : '#2b1a2e';
  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 18, paddingRight: count != null ? 6 : 18, height: 44 }}>
      <T w="bold" color={fg} numberOfLines={1}>{label}</T>
      {count != null ? <View style={{ minWidth: 30, height: 30, borderRadius: 15, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? '#2b1a2e' : '#ffffff' }}><T v="small" w="bold" color={active ? '#fff' : '#2b1a2e'}>{count}</T></View> : null}
    </View>
  );
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={count != null ? `${label}, ${count}` : label}>
      {active ? <View style={{ borderRadius: radii.pill, backgroundColor: '#ffffff', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 6 }}>{inner}</View> : <Glass tint={tint}>{inner}</Glass>}
    </Pressable>
  );
}

/** Round glass button for floating map controls (compass, locate, layers). */
export function GlassButton({ icon, onPress, label, size = 52, tint = 'light', children, color }: { icon?: SFSymbol; onPress?: () => void; label: string; size?: number; tint?: 'light' | 'dark'; children?: React.ReactNode; color?: string }) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Glass radius={size / 2} tint={tint} style={{ width: size, height: size }} strong>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{children ?? (icon ? <Icon name={icon} size={size * 0.4} color={color ?? (tint === 'dark' ? '#fff' : '#2b1a2e')} /> : null)}</View>
      </Glass>
    </PressScale>
  );
}

/* ───────── grouped list (monochrome reference): one surface, hairline separators, no card-in-card ───────── */
export function Group({ title, action, onAction, children, style, footer }: { title?: string; action?: string; onAction?: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle>; footer?: string }) {
  const { c } = useTheme();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[{ gap: 8 }, style]}>
      {title ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4 }}>
          <T v="h2">{title}</T>
          {action ? <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button"><T v="small" w="semi" color={c.sky}>{action}</T></Pressable> : null}
        </View>
      ) : null}
      <View style={{ backgroundColor: c.surface, borderRadius: radii.lg, paddingHorizontal: space.lg }}>
        {items.map((child, i) => (
          <View key={i}>
            {i ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line2, marginLeft: 48 }} /> : null}
            {child}
          </View>
        ))}
      </View>
      {footer ? <T v="caption" muted style={{ paddingHorizontal: 4 }}>{footer}</T> : null}
    </View>
  );
}
export function GroupRow({ icon, tint, title, sub, right, onPress, a11y, leading }: { icon?: SFSymbol; tint?: string; title: string; sub?: string; right?: React.ReactNode; onPress?: () => void; a11y?: string; leading?: React.ReactNode }) {
  const { c } = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 10 }}>
      {leading ?? (icon ? <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: (tint ?? c.ink) + '14', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={16} color={tint ?? c.ink} /></View> : null)}
      <View style={{ flex: 1, gap: 1 }}>
        <T w="semi" numberOfLines={2}>{title}</T>
        {sub ? <T v="small" muted numberOfLines={3}>{sub}</T> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron.right" size={13} color={c.muted} /> : null)}
    </View>
  );
  return onPress ? <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y ?? title}>{body}</PressScale> : body;
}

/* ───────── status chip: one meaning per colour, always with a word (never colour alone) ───────── */
export type StatusTone = 'ok' | 'progress' | 'waiting' | 'needs' | 'off' | 'bad' | 'sim';
export function StatusChip({ tone, text }: { tone: StatusTone; text: string }) {
  const { c } = useTheme();
  const map: Record<StatusTone, [string, string, SFSymbol]> = {
    ok: [c.successSoft, c.success, 'checkmark'], progress: [c.skySoft, c.sky, 'arrow.triangle.2.circlepath'], waiting: [c.warningSoft, c.warning, 'clock'],
    needs: [c.warningSoft, c.warning, 'hand.tap.fill'], off: [c.surface3, c.ink2, 'minus'], bad: [c.accentSoft, c.accent, 'exclamationmark'], sim: [c.infoSoft, c.info, 'theatermasks.fill'],
  };
  const [bg, fg, icon] = map[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, paddingHorizontal: 9, height: 24, borderRadius: 12 }}>
      <Icon name={icon} size={10} color={fg} weight="bold" />
      <T v="caption" w="bold" color={fg} numberOfLines={1}>{text}</T>
    </View>
  );
}

/* ───────── timeline: time column, dot + line, text ───────── */
export function Timeline({ items }: { items: { time: string; text: string; tone?: 'ok' | 'warn' | 'bad' | 'info' }[] }) {
  const { c } = useTheme();
  return (
    <View>
      {items.map((e, i) => {
        const col = e.tone === 'ok' ? c.success : e.tone === 'bad' ? c.accent : e.tone === 'warn' ? c.warning : c.muted;
        return (
          <View key={i} style={{ flexDirection: 'row', gap: 12 }}>
            <T v="caption" muted style={{ width: 58, fontVariant: ['tabular-nums'], paddingTop: 1 }}>{e.time}</T>
            <View style={{ alignItems: 'center', width: 10 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col, marginTop: 4 }} />
              {i < items.length - 1 ? <View style={{ flex: 1, width: 1, backgroundColor: c.line2, marginVertical: 2 }} /> : null}
            </View>
            <T v="small" style={{ flex: 1, paddingBottom: 14 }}>{e.text}</T>
          </View>
        );
      })}
    </View>
  );
}

/* ───────── dark pill button (primary call to action in the references) ───────── */
export function PillButton({ title, onPress, tone = 'dark', icon, disabled, style }: { title: string; onPress: () => void; tone?: 'dark' | 'light' | 'sos' | 'green'; icon?: SFSymbol; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const bg = { dark: '#2b1a2e', light: '#ffffff', sos: c.accent, green: c.success }[tone];
  const fg = tone === 'light' ? '#2b1a2e' : '#ffffff';
  return (
    <PressScale onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={title} style={style}>
      <View style={{ height: 58, borderRadius: radii.pill, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, opacity: disabled ? 0.4 : 1, paddingHorizontal: 22 }}>
        {icon ? <Icon name={icon} size={18} color={fg} /> : null}
        <T w="bold" color={fg} numberOfLines={1}>{title}</T>
      </View>
    </PressScale>
  );
}

/* ───────── small "eyebrow" label above a section ───────── */
export function Eyebrow({ children, color }: { children: string; color?: string }) {
  const { c } = useTheme();
  return <T v="caption" w="bold" color={color ?? c.muted} style={{ letterSpacing: 1.1, textTransform: 'uppercase' }}>{children}</T>;
}
