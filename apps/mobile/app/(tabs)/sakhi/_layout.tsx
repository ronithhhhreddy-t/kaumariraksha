// Sakhi tab = the system search tab. Its first screen sets headerSearchBarOptions, so on iOS 26+ the
// native tab bar turns into the "Ask Sakhi or search" field when this tab is selected.
import { Stack } from 'expo-router';
import { useTheme, fonts } from '../../../src/theme';

export default function Layout() {
  const { c } = useTheme();
  return <Stack screenOptions={{ headerLargeTitle: true, headerTransparent: true, headerShadowVisible: false, headerTintColor: c.accent, headerTitleStyle: { fontFamily: fonts.uiBold, color: c.ink }, headerLargeTitleStyle: { fontFamily: fonts.uiXBold, color: c.ink }, contentStyle: { backgroundColor: c.bg } }} />;
}
