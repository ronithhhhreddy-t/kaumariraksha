import { Stack } from 'expo-router';
import { useTheme, fonts } from '../../src/theme';
export default function Layout() {
  const { c } = useTheme();
  return <Stack screenOptions={{ headerTintColor: c.accent, headerTitleStyle: { fontFamily: fonts.uiBold, color: c.ink }, headerStyle: { backgroundColor: c.bg }, contentStyle: { backgroundColor: c.bg } }} />;
}
