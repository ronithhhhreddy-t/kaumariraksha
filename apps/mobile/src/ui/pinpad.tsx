// PIN pad used by the cancel screens, the vault and PIN setup. Big 72 pt keys (≥ 48 dp), haptics, VoiceOver.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { T, Icon } from './index';
import { useTheme } from '../theme';

export function PinPad({ onSubmit, min = 4, max = 6, dark = false, title, message, submitLabel = 'OK' }: { onSubmit: (pin: string) => void | Promise<void>; min?: number; max?: number; dark?: boolean; title?: string; message?: string | null; submitLabel?: string }) {
  const { c } = useTheme();
  const [pin, setPin] = useState('');
  const fg = dark ? '#fff' : c.ink;
  const keyBg = dark ? 'rgba(255,255,255,0.12)' : c.surface;
  const press = async (k: string) => {
    Haptics.selectionAsync().catch(() => {});
    if (k === 'del') return setPin((p) => p.slice(0, -1));
    if (k === 'ok') { if (pin.length >= min) { const p = pin; setPin(''); await onSubmit(p); } return; }
    setPin((p) => (p.length < max ? p + k : p));
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
  return (
    <View style={{ alignItems: 'center', gap: 18 }}>
      {title ? <T v="h2" color={fg} center>{title}</T> : null}
      <View style={{ flexDirection: 'row', gap: 12, height: 16 }} accessibilityLabel={`${pin.length} digits entered`}>
        {Array.from({ length: Math.max(min, pin.length) }, (_, i) => <View key={i} style={{ width: 13, height: 13, borderRadius: 7, backgroundColor: i < pin.length ? fg : 'transparent', borderWidth: 1.5, borderColor: fg }} />)}
      </View>
      {message ? <T v="small" color={dark ? '#ffb3c1' : c.accent} center>{message}</T> : <View style={{ height: 19 }} />}
      <View style={{ width: 276, flexDirection: 'row', flexWrap: 'wrap', gap: 18, justifyContent: 'center' }}>
        {keys.map((k) => (
          <Pressable key={k} onPress={() => press(k)} accessibilityRole="button" accessibilityLabel={k === 'del' ? 'Delete' : k === 'ok' ? submitLabel : k}
            style={({ pressed }) => ({ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: k === 'ok' ? (pin.length >= min ? c.accent : keyBg) : keyBg, opacity: pressed ? 0.6 : 1, borderWidth: dark ? 0 : 1, borderColor: c.line2 })}>
            {k === 'del' ? <Icon name="delete.left" size={22} color={fg} /> : k === 'ok' ? <T w="bold" color={pin.length >= min ? '#fff' : fg}>{submitLabel}</T> : <T v="title" w="semi" color={fg}>{k}</T>}
          </Pressable>
        ))}
      </View>
    </View>
  );
}
