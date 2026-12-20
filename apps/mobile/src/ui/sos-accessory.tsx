// Hold-to-SOS: hold 3 s, the ring fills (haptic tick each second), or tap 5 times quickly; a single tap does nothing. Used in the tab bar's
// bottom accessory (every screen) and as the big button on the Shield dashboard.
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { useSharedValue, useAnimatedProps, withTiming, Easing, cancelAnimation, runOnJS, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { motion } from '@mother/ui-tokens';
import { agent } from '@mother/core';
import { T, Icon } from './index';
import { useTheme, useT, springFor } from '../theme';
import { useStore } from '../state/store';
import { trigger, readinessScore } from '../sos/engine';
import { setFinger } from './finger';

const ACircle = Animated.createAnimatedComponent(Circle);

export function HoldToSOS({ size = 56, label, onFire, silent = false }: { size?: number; label?: string; onFire?: () => void; silent?: boolean }) {
  const { c, reduceMotion } = useTheme();
  const { t } = useT();
  const p = useSharedValue(0);
  const scale = useSharedValue(1);
  const [holding, setHolding] = useState(false);
  const ticks = useRef<ReturnType<typeof setInterval> | null>(null);
  const r = size / 2 - 4;
  const len = 2 * Math.PI * r;
  const ap = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - p.value) }));
  const fifth = useRef(agent.pressCounter()).current;
  const downAt = useRef(0);
  const fire = (source: 'hold' | 'taps' = 'hold') => {
    setHolding(false);
    if (ticks.current) clearInterval(ticks.current);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    if (onFire) onFire(); else trigger(silent ? 'silent-button' : source, { silent });
    p.value = 0;
  };
  const start = () => {
    downAt.current = Date.now();
    setHolding(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    let n = 0;
    ticks.current = setInterval(() => { n++; if (n < 3) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); }, 1000);
    if (!reduceMotion) scale.value = withSpring(0.92, springFor('press'));
    p.value = withTiming(1, { duration: motion.holdSosMs, easing: Easing.linear }, (done) => { if (done) runOnJS(fire)('hold'); });
  };
  const cancel = () => {
    if (ticks.current) clearInterval(ticks.current);
    setHolding(false);
    cancelAnimation(p);
    p.value = withSpring(0, springFor('ring'));
    scale.value = withSpring(1, springFor('press'));
    // a tap, not a hold she gave up on
    if (Date.now() - downAt.current < 600 && fifth(Date.now())) fire('taps');
  };
  useEffect(() => () => { if (ticks.current) clearInterval(ticks.current); }, []);
  return (
    <Pressable focusable={false} onPressIn={start} onPressOut={cancel} onTouchStart={() => setFinger(true)} onTouchEnd={() => setFinger(false)} onTouchCancel={() => setFinger(false)} accessibilityRole="button" accessibilityLabel={label ?? t('holdSos')} accessibilityHint="Touch and hold for 3 seconds" accessibilityActions={[{ name: 'activate', label: label ?? t('holdSos') }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') fire(); }} hitSlop={8}>
      {/* pointerEvents none is safety-critical: the picture changes while she holds, and if the changed part were the touch
          target Android would drop the lift: a 1-second touch then ran on to a full SOS (found on a device, 2026-12-19) */}
      <Animated.View pointerEvents="none" style={{ width: size, height: size, transform: [{ scale: scale }] as never, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', width: size - 10, height: size - 10, borderRadius: size, backgroundColor: silent ? c.ink : c.accent }} />
        <Svg width={size} height={size} style={{ position: 'absolute' }}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.accent + '33'} strokeWidth={4} fill="none" />
          <ACircle cx={size / 2} cy={size / 2} r={r} stroke={silent ? c.ink : c.accent} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={`${len} ${len}`} animatedProps={ap} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        </Svg>
        {holding ? <T v="caption" w="bold" color="#fff">{t('keepHolding').replace('…', '')}</T> : <Icon name={silent ? 'bell.slash.fill' : 'sos'} size={size * 0.36} color="#fff" weight="bold" />}
      </Animated.View>
    </Pressable>
  );
}

/** Bottom accessory above the native tab bar: status on the left, hold-to-SOS on the right. */
export function SosAccessory({ placement }: { placement: 'regular' | 'inline' }) {
  const { c } = useTheme();
  const { t } = useT();
  const router = useRouter();
  const inc = useStore((s) => s.incident);
  const demo = useStore((s) => s.settings.demo);
  const readiness = useStore((s) => readinessScore(s).score);
  const active = inc && inc.phase === 'active' && !inc.silent && !inc.displayCancelled;
  const inline = placement === 'inline';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10, flex: 1, height: inline ? 40 : 52 }}>
      <Pressable style={{ flex: 1 }} onPress={() => (active ? router.push('/sos') : router.navigate('/(tabs)/home', { withAnchor: true }))} accessibilityRole="button">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: active ? c.accent : readiness >= 0.8 ? c.success : readiness >= 0.5 ? c.warning : c.accent }} />
          <View style={{ flex: 1 }}>
            <T v="small" w="bold" numberOfLines={1}>{active ? t('sosActive') : t('protected')}</T>
            {!inline ? <T v="caption" muted numberOfLines={1}>{active ? t('helpOnWay') : demo ? t('demoBanner') : `${t('holdSos')}`}</T> : null}
          </View>
        </View>
      </Pressable>
      <HoldToSOS size={inline ? 34 : 42} />
    </View>
  );
}
