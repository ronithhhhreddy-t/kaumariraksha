// One native stack definition for all five tabs. iOS: large titles under a translucent (Liquid Glass) header.
// Android: a solid header in the canvas colour (Android has no large titles and a transparent header would sit on
// top of the content), the same fonts and accent, and a slide from the right like iOS. The tab's first screen
// gets the ☰ menu button; pushed screens get the system back button (and swipe-back / the hardware back key).
import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { useTheme, fonts } from '../theme';
import { MenuButton } from './drawer';

const IOS = Platform.OS === 'ios';

export function TabStack() {
  const { c } = useTheme();
  return (
    <Stack
      screenOptions={({ route }) => ({
        headerLargeTitle: IOS,
        headerTransparent: IOS,
        headerShadowVisible: false,
        headerLargeTitleShadowVisible: false,
        headerTintColor: c.accent,
        headerStyle: IOS ? undefined : { backgroundColor: c.bg },
        headerTitleStyle: { fontFamily: fonts.uiBold, color: c.ink },
        headerLargeTitleStyle: { fontFamily: fonts.uiXBold, color: c.ink },
        contentStyle: { backgroundColor: c.bg },
        animation: IOS ? 'default' : 'slide_from_right',
        ...(route.name === 'index' ? { headerLeft: () => <MenuButton /> } : {}),
      })}
    />
  );
}

/** Every tab stack opens on its index, so a deep link straight to a sub-screen still has "back" to the tab's home. */
export const tabStackSettings = { initialRouteName: 'index' };
