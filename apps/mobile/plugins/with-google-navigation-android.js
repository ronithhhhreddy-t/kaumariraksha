// Android-only native setup for Google's Navigation SDK (@googlemaps/react-native-navigation-sdk).
// The package's own Expo plugin also edits the iOS AppDelegate and requires an iOS Google key; MOTHER:001 uses Apple
// MapKit on iPhone (the package is excluded from iOS autolinking), so only the Android steps are applied here:
// core library desugaring (required by the SDK) and Jetifier. The Android key itself is written by Expo from
// android.config.googleMaps.apiKey (see app.config.ts).
const { withAppBuildGradle, withGradleProperties, withPlugins } = require('expo/config-plugins');
const { addCoreLibraryDesugaring } = require('@googlemaps/react-native-navigation-sdk/plugin/buildGradle');
const { enableJetifier } = require('@googlemaps/react-native-navigation-sdk/plugin/gradleProperties');

const withDesugaring = (config) => withAppBuildGradle(config, (mod) => {
  mod.modResults.contents = addCoreLibraryDesugaring(mod.modResults.contents);
  return mod;
});
const withJetifier = (config) => withGradleProperties(config, (mod) => {
  mod.modResults = enableJetifier(mod.modResults);
  return mod;
});

module.exports = (config) => withPlugins(config, [withDesugaring, withJetifier]);
