// Apple Watch companion app (SwiftUI), added to the Xcode project by @bacons/apple-targets on `expo prebuild`.
// The installed watch app name cannot change per disguise, so it uses the neutral name "MOTHER".
/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'watch',
  name: 'MotherWatch',
  displayName: 'MOTHER',
  bundleIdentifier: '.watchkitapp',
  deploymentTarget: '26.0', // latest watchOS (27) minus one
  icon: '../../assets/icon.png',
  colors: { $accent: '#ff3d67' },
  frameworks: ['SwiftUI', 'WatchConnectivity', 'HealthKit', 'CoreMotion', 'CoreLocation', 'UserNotifications', 'AppIntents', 'WidgetKit', 'AVFoundation', 'WatchKit'],
  entitlements: {
    'com.apple.developer.healthkit': true,
    'com.apple.developer.healthkit.access': [],
    'com.apple.security.application-groups': [`group.${config.ios?.bundleIdentifier ?? 'in.mother001.app'}`],
  },
});
