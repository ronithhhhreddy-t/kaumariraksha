// Five primary tabs on both platforms, same order, labels and icons (src/nav/tabs.ts):
//   Home · Protect · Map · Sakhi · More
// iOS: Apple's own tab bar (UITabBarController → Liquid Glass on iOS 26+) via Expo Router's NativeTabs, with the
//   bar minimising on scroll and a bottom accessory (protection status + hold-to-SOS), like Apple Music's mini player.
// Android: our floating glass capsule (src/nav/glass-tabs.tsx) with the same accessory above it, because the
//   native Android bar is Material and cannot look like the iOS one.
import { Platform } from 'react-native';
import { NativeTabs } from 'expo-router/native-tabs';
import { useT, useTheme } from '../../src/theme';
import { SosAccessory } from '../../src/ui/sos-accessory';
import { usePathname } from 'expo-router';
import { TABS, tabForPath } from '../../src/nav/tabs';
import { GlassTabs } from '../../src/nav/glass-tabs';

function Accessory() {
  const placement = NativeTabs.BottomAccessory.usePlacement();
  return <SosAccessory placement={placement} />;
}

function IosTabs() {
  const { t } = useT();
  const { c } = useTheme();
  // Home has its own SOS button in the hero, so the SOS accessory is shown on every OTHER tab (never twice on screen)
  const onHome = tabForPath(usePathname()) === 'home';
  // Only the selected tint is ours (the berry accent); the glass material, label font and minimise animation are
  // drawn by iOS. Sakhi stays a normal tab (not the separate "search" circle) so the order matches Android.
  return (
    <NativeTabs tintColor={c.accent} minimizeBehavior="onScrollDown">
      {!onHome ? (
        <NativeTabs.BottomAccessory>
          <Accessory />
        </NativeTabs.BottomAccessory>
      ) : null}
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Icon sf={{ default: tab.icon, selected: tab.selected }} />
          <NativeTabs.Trigger.Label>{t(tab.label)}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}

export default function TabLayout() {
  return Platform.OS === 'ios' ? <IosTabs /> : <GlassTabs />;
}
