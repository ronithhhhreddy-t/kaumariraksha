// Native stack inside the "mother" tab: large titles, translucent header (Liquid Glass on iOS 26+).
import { Stack } from 'expo-router';
import { useTheme, fonts } from '../../../src/theme';

export default function Layout() {
  const { c } = useTheme();
  return (
    <Stack screenOptions={{ headerLargeTitle: true, headerTransparent: true, headerShadowVisible: false, headerLargeTitleShadowVisible: false, headerTintColor: c.accent, headerTitleStyle: { fontFamily: fonts.uiBold, color: c.ink }, headerLargeTitleStyle: { fontFamily: fonts.uiXBold, color: c.ink }, contentStyle: { backgroundColor: c.bg } }} />
  );
}
