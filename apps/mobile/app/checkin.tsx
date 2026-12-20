// "Are you okay?" — voice + vibration. One tap yes / two taps no for users who can't speak or look.
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { T, Button } from '../src/ui';
import { useStore } from '../src/state/store';
import { dispatch } from '../src/sos/engine';
import { playPrompt, stopPrompt } from '../src/audio/prompts';
import { useT, useTheme } from '../src/theme';

export default function CheckIn() {
  const router = useRouter();
  const { t, lang } = useT();
  const { c } = useTheme();
  const inc = useStore((s) => s.incident);
  const [now, setNow] = useState(Date.now());
  const taps = useRef<number[]>([]);
  useEffect(() => { playPrompt('are-you-ok', lang); const iv = setInterval(() => { setNow(Date.now()); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); }, 2000); return () => { clearInterval(iv); stopPrompt(); }; }, []);
  useEffect(() => { if (!inc || inc.phase !== 'checkin') router.back(); }, [inc?.phase]);
  const left = Math.max(0, Math.ceil(((inc?.checkin?.endsAt ?? now) - now) / 1000));
  const reply = (a: 'ok' | 'help') => dispatch({ type: 'CHECKIN_REPLY', answer: a });
  // silent tap replies: 1 tap = OK, 2 quick taps = need help
  const tapArea = () => {
    const n = Date.now();
    taps.current = [...taps.current.filter((x) => n - x < 600), n];
    setTimeout(() => { if (taps.current.length === 1 && Date.now() - taps.current[0] >= 600) { taps.current = []; reply('ok'); } }, 650);
    if (taps.current.length >= 2) { taps.current = []; reply('help'); }
  };
  return (
    <Pressable onPress={tapArea} style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 18 }} accessibilityHint="Tap once for OK, twice for help">
      <T v="hero" center>{inc?.checkin?.question ?? t('areYouOk')}</T>
      <T v="h2" muted>{left} s</T>
      <T v="small" muted center>{inc?.checkin?.reason}</T>
      <View style={{ width: '100%', gap: 12 }}>
        <Button title={t('imOk')} icon="checkmark.circle.fill" onPress={() => reply('ok')} />
        <Button title={t('needHelp')} kind="accent" icon="sos" onPress={() => reply('help')} />
      </View>
      <T v="caption" muted center>1 tap anywhere = OK · 2 taps = need help</T>
    </Pressable>
  );
}
