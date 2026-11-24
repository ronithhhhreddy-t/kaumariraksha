// Watch complications / Smart Stack widgets (WidgetKit), embedded in the watch app by @bacons/apple-targets.
/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'watch-widget',
  name: 'MotherComplications',
  displayName: 'MOTHER',
  bundleIdentifier: '.watchkitapp.complications',
  deploymentTarget: '26.0',
  colors: { $accent: '#ff3d67', $widgetBackground: '#0b0b10' },
  frameworks: ['SwiftUI', 'WidgetKit'],
  entitlements: { 'com.apple.security.application-groups': [`group.${config.ios?.bundleIdentifier ?? 'in.mother001.app'}`] },
});
