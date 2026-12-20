// Countdown for automatic triggers: 5 s for a spoken help word or a distress sound, 10 s for shake, fall, a missed
// check-in and the arrival timer (the coordinator decides; this screen only shows it).
// Cancel needs the normal PIN. The SOS PIN "cancels" on screen but starts a silent SOS.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { T, Button, Ring } from '../src/ui';
import { PinPad } from '../src/ui/pinpad';
import { useStore } from '../src/state/store';
import { dispatch } from '../src/sos/engine';
import { verifyPin, lockedSeconds } from '../src/state/pin-core';
import { useT } from '../src/theme';

export default function Countdown() {
  const router = useRouter();
  const { t } = useT();
  const inc = useStore((s) => s.incident);
  const hasPin = useStore((s) => Boolean(s.pins.real));
  const [now, setNow] = useState(Date.now());
  const [msg, setMsg] = useState<string | null>(null);
  const [shownCancelled, setShownCancelled] = useState(false);
  useEffect(() => { const iv = setInterval(() => { setNow(Date.now()); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); }, 1000); return () => clearInterval(iv); }, []);
  useEffect(() => {
    if (!inc || (inc.phase !== 'countdown' && !shownCancelled)) { if (inc?.phase === 'active' && !inc.silent) router.replace('/sos'); else if (router.canGoBack()) router.back(); else router.replace('/'); }
  }, [inc?.phase]);
  const total = Math.max(1, Math.round(((inc?.countdownEndsAt ?? 0) - (inc?.startedAt ?? 0)) / 1000) || 10);
  const left = Math.max(0, Math.ceil(((inc?.countdownEndsAt ?? now) - now) / 1000));

  const submit = async (pin: string) => {
    const r = await verifyPin(pin);
    if (r === 'real' || r === 'nopin') { dispatch({ type: 'CANCEL', pin: 'real' }); } // the phase change above closes this screen, once
    else if (r === 'duress') { setShownCancelled(true); dispatch({ type: 'CANCEL', pin: 'duress' }); setTimeout(() => router.dismissAll(), 1200); }
    else if (r === 'locked') setMsg(t('tooManyTries', { s: lockedSeconds() }));
    else setMsg(t('wrongPin'));
  };

  if (shownCancelled) return <View style={{ flex: 1, backgroundColor: '#0b0b10', alignItems: 'center', justifyContent: 'center' }}><T v="title" color="#fff">{t('sosCancelled')}</T></View>;
  return (
    <View style={{ flex: 1 }}>
      <LinearGradient colors={['#1d040c', '#7d1033', '#c2185b']} style={{ position: 'absolute', inset: 0 } as never} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 }}>
        <T v="title" color="#fff" center>{t('countdownTitle')}</T>
        <Ring value={left / total} size={150} stroke={10} color="#fff" track="rgba(255,255,255,0.2)"><T v="hero" color="#fff">{String(left)}</T></Ring>
        {inc?.timeline.at(-1) ? <T v="small" color="#ffd6e6" center>{inc.timeline.find((e) => e.origin === 'sensor')?.text ?? inc.timeline[0].text}</T> : null}
        {hasPin ? <PinPad dark title={t('countdownSub')} message={msg} onSubmit={submit} submitLabel={t('cancel')} /> : <Button title={t('cancel')} kind="primary" onPress={() => dispatch({ type: 'CANCEL', pin: 'real' })} />}
        <Button title={t('callNow')} kind="soft" icon="sos" onPress={() => dispatch({ type: 'TRIGGER', source: 'hold' })} />
      </View>
    </View>
  );
}
