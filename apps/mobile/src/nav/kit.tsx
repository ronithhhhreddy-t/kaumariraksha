// Small building blocks shared by the screens opened from the menu, so every one looks and behaves the same:
// a native header with a back button, a calm intro line, honest status pills, switch rows, and demo-safe calling.
import { Alert, Linking, Pressable, Switch, TextInput, View, StyleSheet } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { agent } from '@mother/core';
import { Screen, T, Icon, type SFSymbol } from '../ui';
import { useTheme, radii, space, useT } from '../theme';
import { getState } from '../state/store';

/** Page = header title + scrolling screen + optional one-line intro. */
export function Page({ title, intro, children, right }: { title: string; intro?: string; children: React.ReactNode; right?: () => React.ReactNode }) {
  const { c } = useTheme();
  return (
    <>
      <Stack.Screen options={{ title, headerLargeTitle: false, headerRight: right }} />
      <Screen>
        {intro ? <T style={{ marginBottom: 6, fontSize: 17, lineHeight: 24, color: c.ink2 }}>{intro}</T> : null}
        {children}
      </Screen>
    </>
  );
}

/** Segmented control (2–4 choices), the selected one raised on a white chip. */
export function Segmented<K extends string>({ value, options, onChange, label }: { value: K; options: { key: K; title: string; icon?: SFSymbol }[]; onChange: (k: K) => void; label: string }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: c.surface3, borderRadius: radii.pill, padding: 4 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={o.title}
            style={{ flex: 1, height: 38, borderRadius: radii.pill, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.surface : 'transparent',
              shadowColor: '#2B1A2E', shadowOpacity: on ? 0.1 : 0, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: on ? 2 : 0 }}>
            {o.icon ? <Icon name={o.icon} size={13} color={on ? c.accent : c.ink2} /> : null}
            <T v="small" w={on ? 'bold' : 'semi'} color={on ? c.ink : c.ink2} numberOfLines={1}>{o.title}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Honest state pill: live / ready / pending / off / unavailable. */
export function Pill({ tone, text }: { tone: 'ok' | 'warn' | 'bad' | 'muted' | 'info'; text: string }) {
  const { c } = useTheme();
  const bg = { ok: c.successSoft, warn: c.warningSoft, bad: c.accentSoft, muted: c.surface2, info: c.infoSoft }[tone];
  const fg = { ok: c.success, warn: c.warning, bad: c.accent, muted: c.muted, info: c.info }[tone];
  return <View style={{ paddingHorizontal: 10, height: 24, justifyContent: 'center', borderRadius: 12, backgroundColor: bg }}><T v="caption" w="bold" color={fg}>{text}</T></View>;
}

/** A row with a leading icon tile, title, subtitle and something on the right. Tappable rows get a chevron and a
 *  pressed highlight; `boxed` gives a standalone row its own card (never a card inside a card). */
export function Line({ icon, title, sub, right, tint, onPress, boxed }: { icon: SFSymbol; title: string; sub?: string; right?: React.ReactNode; tint?: string; onPress?: () => void; boxed?: boolean }) {
  const { c } = useTheme();
  const inner = (
    <>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: (tint ?? c.ink) + '12', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={16} color={tint ?? c.ink} /></View>
      <View style={{ flex: 1, gap: 1 }}><T w="semi">{title}</T>{sub ? <T v="small" muted>{sub}</T> : null}</View>
      {right ?? (onPress ? <Icon name="chevron.right" size={12} color={c.muted} /> : null)}
    </>
  );
  const box = boxed ? { backgroundColor: c.surface, borderRadius: 24, paddingHorizontal: space.lg, paddingVertical: 14 } : null;
  if (!onPress) return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 }, box]}>{inner}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={sub ? `${title}, ${sub}` : title}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderRadius: radii.md, opacity: pressed ? 0.6 : 1 }, box]}>
      {inner}
    </Pressable>
  );
}

export function Toggle({ icon, title, sub, value, onChange, disabled }: { icon: SFSymbol; title: string; sub?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { c } = useTheme();
  return <Line icon={icon} title={title} sub={sub} tint={value ? c.success : undefined} right={<Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: c.success }} accessibilityLabel={title} />} />;
}

export const Divider = () => { const { c } = useTheme(); return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line2 }} />; };

/** Numbered steps (first-hour checklists, guidance). */
export function Steps({ items }: { items: string[] }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {items.map((x, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line2, alignItems: 'center', justifyContent: 'center', marginTop: 0 }}><T v="caption" w="bold">{i + 1}</T></View>
          <T style={{ flex: 1 }}>{x}</T>
        </View>
      ))}
    </View>
  );
}

export function Note({ text, icon = 'info.circle' }: { text: string; icon?: SFSymbol }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line2 }}>
      <Icon name={icon} size={16} color={c.muted} /><T v="small" color={c.ink2} style={{ flex: 1 }}>{text}</T>
    </View>
  );
}

/** Call a number the safe way: demo mode routes to the test number or simulates; never claims the call happened. */
export function useDial() {
  const { tr } = useT();
  return async (number: string, label = number) => {
    const s = getState().settings;
    const routed = agent.routeNumber(number, { demo: s.demo, demoPhone: s.demoPhone });
    if (!routed.number) { Alert.alert(tr('Demo mode', 'డెమో మోడ్', 'डेमो मोड'), routed.note || tr(`${label} is not dialled in demo mode.`, `డెమోలో ${label}కి కాల్ వెళ్లదు.`, `डेमो में ${label} पर कॉल नहीं होती।`)); return; }
    const url = `tel:${routed.number.replace(/[^\d+]/g, '')}`;
    if (await Linking.canOpenURL(url)) await Linking.openURL(url);
    else Alert.alert(tr('Calls are not available on this device', 'ఈ పరికరంలో కాల్స్ లేవు', 'इस डिवाइस पर कॉल नहीं हो सकती'), routed.note || number);
  };
}

/** Labelled text field (accounts, forms): large touch target, error line under it, theme colours. */
export function Field({ label, error, ...input }: React.ComponentProps<typeof TextInput> & { label: string; error?: string | null }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T v="small" w="semi" color={c.ink2}>{label}</T>
      <TextInput placeholderTextColor={c.muted} accessibilityLabel={label} {...input}
        style={[{ minHeight: 48, borderRadius: radii.md, paddingHorizontal: space.md, fontSize: 16, color: c.ink, backgroundColor: c.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: error ? c.accent : c.line2 }, input.style]} />
      {error ? <T v="small" color={c.accent}>{error}</T> : null}
    </View>
  );
}

/** "Ask Sakhi about this screen": opens Sakhi with only this screen's feature id (never her data) and Sakhi explains
 *  how to use it. Leaving and coming back keeps whatever she had typed here. */
export function AskSakhi({ feature }: { feature: string }) {
  const router = useRouter();
  const { c } = useTheme();
  const { tr } = useT();
  return (
    <Pressable onPress={() => router.navigate({ pathname: '/(tabs)/sakhi', params: { about: feature } } as never, { withAnchor: true })} accessibilityRole="button"
      accessibilityLabel={tr('Ask Sakhi how this screen works', 'ఈ స్క్రీన్ ఎలా పనిచేస్తుందో సఖిని అడగండి', 'सखी से पूछें यह स्क्रीन कैसे चलती है')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: c.infoSoft, opacity: pressed ? 0.6 : 1 })}>
      <Icon name="sparkles" size={14} color={c.info} />
      <T v="small" w="semi" color={c.info}>{tr('Ask Sakhi how this works', 'ఇది ఎలా పనిచేస్తుందో సఖిని అడగండి', 'सखी से पूछें यह कैसे चलता है')}</T>
    </Pressable>
  );
}
