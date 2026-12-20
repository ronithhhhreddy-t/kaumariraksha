// The one switch between the real app and the internal test build. There is no demo mode in the app any more: a normal
// build always works for real. A build made with MOTHER_TEST_BUILD=true (automated UI tests) or MOTHER_BUILD=staging
// (synthetic accounts) simulates every text, call and position instead, so a test run can never alert anyone.
// It is fixed when the app is built and cannot be changed from inside the app.
import Constants from 'expo-constants';

export const TEST_BUILD: boolean = (Constants.expoConfig?.extra as { testBuild?: boolean } | undefined)?.testBuild === true;
