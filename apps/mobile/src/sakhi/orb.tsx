// The Sakhi orb. Idle: slow breathing. Listening: rings follow the microphone level. Speaking: soft pulses.
// Reduce Motion: a still orb with a colour change only. Critically damped springs, no bounce (UI rules).
import { useEffect } from 'react';
import { View, Pressable } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, withSpring, Easing, cancelAnimation, interpolate } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { gradients } from '@mother/ui-tokens';
import { Icon } from '../ui';
import { useTheme, springFor } from '../theme';

export type OrbMode = 'idle' | 'listening' | 'thinking' | 'speaking';

export function SakhiOrb({ mode, level = 0, size = 76, onPress, onLongPress, onPressOut, a11y }: { mode: OrbMode; level?: number; size?: number; onPress?: () => void; onLongPress?: () => void; onPressOut?: () => void; a11y: string }) {
  const { reduceMotion } = useTheme();
  const breath = useSharedValue(0);
  const lvl = useSharedValue(0);
  const ring = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(breath); cancelAnimation(ring);
    if (reduceMotion) { breath.value = 0; ring.value = 0; return; }
    if (mode === 'idle') breath.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true);
    else if (mode === 'thinking') breath.value = withRepeat(withTiming(1, { duration: 700, easing: Easing.inOut(Easing.sin) }), -1, true);
    else if (mode === 'speaking') ring.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }), -1, false);
    else breath.value = withTiming(0, { duration: 200 });
  }, [mode, reduceMotion]);
  useEffect(() => { lvl.value = reduceMotion ? 0 : withSpring(mode === 'listening' ? level : 0, springFor('ui')); }, [level, mode, reduceMotion]);

  const core = useAnimatedStyle(() => ({ transform: [{ scale: 1 + breath.value * 0.05 + lvl.value * 0.12 }] }));
  const halo1 = useAnimatedStyle(() => ({ opacity: mode === 'listening' ? 0.25 + lvl.value * 0.5 : interpolate(ring.value, [0, 1], [0.35, 0]), transform: [{ scale: mode === 'listening' ? 1.15 + lvl.value * 0.45 : 1 + ring.value * 0.6 }] }));
  const halo2 = useAnimatedStyle(() => ({ opacity: mode === 'listening' ? 0.12 + lvl.value * 0.3 : interpolate(ring.value, [0, 1], [0.2, 0]) * 0.8, transform: [{ scale: mode === 'listening' ? 1.35 + lvl.value * 0.7 : 1 + ring.value * 0.95 }] }));
  const g = mode === 'listening' ? gradients.rose : mode === 'speaking' ? gradients.sky : gradients.violet;

  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} onPressOut={onPressOut} delayLongPress={250} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={12}
      style={{ width: size * 1.9, height: size * 1.9, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: g.glow }, halo2]} />
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: g.glow }, halo1]} />
      <Animated.View style={[{ width: size, height: size, borderRadius: size, overflow: 'hidden', shadowColor: g.glow, shadowOpacity: 0.55, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } }, core]}>
        <LinearGradient colors={g.stops as unknown as [string, string, string]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ opacity: mode === 'thinking' ? 0.7 : 1 }}>
            <Icon name={mode === 'listening' ? 'waveform' : mode === 'speaking' ? 'speaker.wave.2.fill' : 'sparkles'} size={size * 0.36} color="#fff" />
          </View>
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
}
