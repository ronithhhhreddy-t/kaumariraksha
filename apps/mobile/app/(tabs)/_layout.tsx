// Native bottom tabs → UITabBarController (Liquid Glass on iOS 26+). Five tabs: Shield, Safe Map, Mother,
// Yojana, Sakhi. Expo Router 58 ships its own navigation core, so we use its NativeTabs — the same
// react-native-screens native tab bar as React Navigation's createNativeBottomTabNavigator, with the same
// features from that guide:
//   • SF Symbols with filled "selected" variants, tinted with our accent colour
//   • Sakhi has the system "search" role: like Apple's Music / App Store / TV it is the separate glass circle
//     and tapping it opens "Ask Sakhi or search" (iOS 26.1+). SOS stays one hold away in the accessory.
//   • the bar minimises when you scroll down (minimizeBehavior="onScrollDown")
//   • a bottom accessory (like Apple Music's mini player) with the protection status and hold-to-SOS,
//     in a regular and an inline (minimised) placement
import { NativeTabs } from 'expo-router/native-tabs';
import { useT, useTheme } from '../../src/theme';
import { SosAccessory } from '../../src/ui/sos-accessory';

function Accessory() {
  const placement = NativeTabs.BottomAccessory.usePlacement();
  return <SosAccessory placement={placement} />;
}

export default function TabLayout() {
  const { t } = useT();
  const { c } = useTheme();
  // Pure system Liquid Glass: only the selected tint is ours (MOTHER:001 rose). Unselected icons, labels
  // (SF Pro — also covers Telugu and Devanagari), the glass material, the separate prominent Shield button and
  // the minimise animation are all drawn by iOS, exactly like Apple's own apps.
  return (
    <NativeTabs tintColor={c.accent} minimizeBehavior="onScrollDown">
      <NativeTabs.BottomAccessory>
        <Accessory />
      </NativeTabs.BottomAccessory>
      <NativeTabs.Trigger name="shield">
        <NativeTabs.Trigger.Icon sf={{ default: 'shield', selected: 'shield.lefthalf.filled' }} />
        <NativeTabs.Trigger.Label>{t('tabShield')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="map">
        <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} />
        <NativeTabs.Trigger.Label>{t('tabMap')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="mother">
        <NativeTabs.Trigger.Icon sf={{ default: 'heart.text.square', selected: 'heart.text.square.fill' }} />
        <NativeTabs.Trigger.Label>{t('tabMother')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="yojana">
        <NativeTabs.Trigger.Icon sf={{ default: 'building.columns', selected: 'building.columns.fill' }} />
        <NativeTabs.Trigger.Label>{t('tabYojana')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="sakhi" role="search">
        <NativeTabs.Trigger.Icon sf="sparkles" />
        <NativeTabs.Trigger.Label>{t('tabSakhi')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
