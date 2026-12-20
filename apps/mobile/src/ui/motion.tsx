// Gentle entrance motion shared by the main screens: cards fade and rise into place one after another. Off when
// Reduce Motion is on (system or app setting), so nothing moves for people who asked for stillness.
import Animated, { FadeInDown } from 'react-native-reanimated';
import type { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../theme';

export function Rise({ i = 0, children, style }: { i?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { reduceMotion } = useTheme();
  return (
    <Animated.View style={style} entering={reduceMotion ? undefined : FadeInDown.delay(Math.min(i, 8) * 55).duration(380).springify().damping(18)}>
      {children}
    </Animated.View>
  );
}
