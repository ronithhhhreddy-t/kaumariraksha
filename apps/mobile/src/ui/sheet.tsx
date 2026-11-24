// Apple-Maps-style bottom sheet: three snap points, interruptible drags (grab it mid-animation), velocity
// projection to choose the snap point, rubber-banding past the ends. Gesture Handler + Reanimated springs.
import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useTheme, springFor } from '../theme';
import { radii } from '@mother/ui-tokens';

export function BottomSheet({ children, snaps = [0.18, 0.5, 0.88], initial = 0, bottomInset = 150 }: { children: React.ReactNode; snaps?: number[]; initial?: number; bottomInset?: number }) {
  const { height } = useWindowDimensions();
  const { c } = useTheme();
  const points = snaps.map((s) => height - s * height - bottomInset); // translateY for each snap
  const y = useSharedValue(points[initial]);
  const start = useSharedValue(0);
  const cfg = springFor('sheet');
  const pan = Gesture.Pan()
    .onBegin(() => { start.value = y.value; }) // interruptible: start from wherever the spring is now
    .onUpdate((e) => {
      const next = start.value + e.translationY;
      const min = points[points.length - 1], max = points[0];
      // rubber band past the ends
      if (next < min) y.value = min - Math.sqrt(min - next) * 4;
      else if (next > max) y.value = max + Math.sqrt(next - max) * 4;
      else y.value = next;
    })
    .onEnd((e) => {
      const projected = y.value + (e.velocityY / 1000) * 0.998 / (1 - 0.998) * 0.1;
      let best = points[0];
      for (const p of points) if (Math.abs(p - projected) < Math.abs(best - projected)) best = p;
      y.value = withSpring(best, { ...cfg, velocity: e.velocityY });
    });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, height, backgroundColor: c.surface, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: -4 } }, style]}>
      <GestureDetector gesture={pan}>
        <View style={{ alignItems: 'center', paddingVertical: 10 }} accessibilityRole="adjustable" accessibilityLabel="Sheet handle">
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.line2 }} />
        </View>
      </GestureDetector>
      <View style={{ flex: 1, paddingHorizontal: 16 }}>{children}</View>
    </Animated.View>
  );
}
