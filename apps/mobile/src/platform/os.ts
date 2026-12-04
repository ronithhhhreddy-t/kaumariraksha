// Which phone we are on, for the few places where iPhone and Android genuinely behave differently (wording about
// platform rules, Apple Watch). Everything else is shared.
import { Platform } from 'react-native';
export const IOS = Platform.OS === 'ios';
export const ANDROID = Platform.OS === 'android';
