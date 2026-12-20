// Root: fonts (bundled, offline), encrypted state, the SOS engine, the evidence recorder, and the screens
// that sit above the tabs (countdown, check-in, SOS status sheet, onboarding, disguise).
import 'react-native-gesture-handler';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { Stack, useRouter, usePathname, useGlobalSearchParams } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { InterTight_600SemiBold, InterTight_700Bold } from '@expo-google-fonts/inter-tight';
import { NotoSansTelugu_500Medium, NotoSansTelugu_700Bold } from '@expo-google-fonts/noto-sans-telugu';
import { NotoSansDevanagari_500Medium, NotoSansDevanagari_700Bold } from '@expo-google-fonts/noto-sans-devanagari';
import { InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif';
import { Accelerometer } from 'expo-sensors';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { crypto as C } from '@mother/core';
import { loadState, getState, useStore, subscribe } from '../src/state/store';
import { startEngine, onIncident, pushWatchContext } from '../src/sos/engine';
import { markBackground, shouldRelock, setUnlocked } from '../src/state/session';
import { useTheme } from '../src/theme';
import { pbkdf2Native } from '../modules/mother-native';
import { maybeSeedDemo, launchTrigger } from '../src/state/seed';
import { trigger } from '../src/sos/engine';
import { initListening } from '../src/sos/listening';
import { initPowerPress } from '../src/sos/power-press';
import { TEST_BUILD } from '../src/platform/test-build';
import { faceDown } from '../src/state/session';
import { NavDrawer } from '../src/nav/drawer';
import { loadSession } from '../src/platform/auth';
import { useRealtime } from '../src/platform/realtime';
import { LiveAlerts } from '../src/ui/live-alerts';
import { log, setLogDemo } from '../src/platform/log';

SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 400, fade: true });

// CommonCrypto PBKDF2 (≈ 50× faster than JS), byte-identical to the shared JS implementation.
if (pbkdf2Native) C.setPbkdf2(async (pw, salt, it, len) => C.b64.to(await pbkdf2Native!(pw, C.b64.from(salt), it, len)));

/** Shows the countdown / check-in / status screens when the incident changes. A silent SOS shows nothing.
 *  onIncident fires on every step update (ticks, tool results), often faster than a modal can present.
 *  Pushing again while the last push is still animating made UIKit log "Attempt to present … whose view is
 *  not in the window hierarchy" and stacked several SOS sheets. So: one push per incident + screen, and the
 *  current path is read from a ref (the closure's path is stale until the transition finishes). */
/** Internal test build only: the current screen path (a route name, no personal data) goes to Documents/nav-trace.txt so
 *  scripts/nav-test.sh can check from the Mac that each menu route really mounted. Release builds do not send
 *  console.log to the system log, so a file is the reliable probe. */
function NavLog() {
  const path = usePathname();
  const params = JSON.stringify(useGlobalSearchParams());
  const demo = TEST_BUILD;
  useEffect(() => { setLogDemo(demo); }, [demo]);
  useEffect(() => {
    if (!demo) return;
    try { new File(Paths.document, 'nav-trace.txt').write(`${Date.now()} ${path} ${params}\n`); } catch { /* not critical */ }
    log.trace('nav', path); // Android: logcat is readable from the Mac (the app's files are not, in a release build)
  }, [path, params, demo]);
  return null;
}

function IncidentPresenter() {
  const router = useRouter();
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;
  const shown = useRef('');
  useEffect(() => onIncident((inc) => {
    if (!inc) { shown.current = ''; return; }
    // a code-word countdown is secret: somebody may be looking at the screen
    const want = inc.phase === 'countdown' && !inc.silent ? '/countdown' : inc.phase === 'checkin' ? '/checkin'
      : inc.phase === 'active' && !inc.silent && !inc.displayCancelled ? '/sos' : null;
    if (!want) { shown.current = ''; return; }
    const key = `${inc.id}:${want}`;
    if (shown.current === key || pathRef.current === want) return;
    if (want === '/sos' && pathRef.current === '/countdown') return; // the countdown screen replaces itself with /sos
    shown.current = key;
    router.push(want);
  }), []);
  return null;
}

/** Auto-lock after 60 s in the background and panic close (phone flipped face-down) when a disguise is on. */
function LockGuard() {
  const router = useRouter();
  const disguise = useStore((s) => s.settings.disguise);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') markBackground();
      const inc = getState().incident;
      const helping = inc && !inc.silent && ['countdown', 'checkin', 'active'].includes(inc.phase); // never hide a running SOS behind the decoy
      if (st === 'active' && disguise !== 'none' && !helping && shouldRelock()) { setUnlocked(false); router.replace('/disguise'); }
    });
    return () => sub.remove();
  }, [disguise]);
  useEffect(() => {
    if (disguise === 'none') return;
    let faceDownSince = 0;
    Accelerometer.setUpdateInterval(200);
    const s = Accelerometer.addListener(({ x, y, z }) => {
      if (faceDown({ x, y, z }, Platform.OS)) { faceDownSince ||= Date.now(); if (Date.now() - faceDownSince > 800) { faceDownSince = 0; setUnlocked(false); router.replace('/disguise'); } }
      else faceDownSince = 0;
    });
    return () => s.remove();
  }, [disguise]);
  return null;
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [fontsLoaded] = useFonts({ PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, InterTight_600SemiBold, InterTight_700Bold, NotoSansTelugu_500Medium, NotoSansTelugu_700Bold, NotoSansDevanagari_500Medium, NotoSansDevanagari_700Bold, InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic });
  const { c, dark } = useTheme();
  useRealtime(); // live account updates while signed in (never needed for SOS)

  useEffect(() => {
    loadSession().catch(() => null); // optional account: restore the signed-in session (never blocks start-up)
    loadState().then(() => maybeSeedDemo()).then(() => { setReady(true); startEngine(); initListening(); initPowerPress(); const tr = launchTrigger(); if (tr) setTimeout(() => trigger(tr as never, { silent: tr === 'duress-pin' }), 2500); });
    // keep the watch's copy of settings / contacts / PIN hashes fresh
    let t: ReturnType<typeof setTimeout> | null = null;
    return subscribe(() => { if (t) clearTimeout(t); t = setTimeout(() => pushWatchContext(), 1500); });
  }, []);
  useEffect(() => { if (ready && fontsLoaded) SplashScreen.hideAsync().catch(() => {}); }, [ready, fontsLoaded]);

  if (!ready || !fontsLoaded) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <IncidentPresenter />
      <NavLog />
      <LockGuard />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(tabs)" options={{ title: 'MOTHER:001' }} />{/* a pushed screen's back button never shows the raw group name "(tabs)" */}
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="disguise" options={{ gestureEnabled: false, animation: 'none' }} />
        <Stack.Screen name="countdown" options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="checkin" options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="sos" options={{ presentation: 'formSheet', // Android: full height, so Cancel + the PIN pad are always on screen (a half sheet hid them and a swipe dismissed it)
          sheetAllowedDetents: Platform.OS === 'android' ? [1] : [0.5, 1], sheetGrabberVisible: true, sheetCornerRadius: 28, sheetInitialDetentIndex: 0 }} />
        <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
        <Stack.Screen name="fake-call" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', statusBarStyle: 'light' }} />
      </Stack>
      <NavDrawer />
      <LiveAlerts />
    </GestureHandlerRootView>
  );
}

export { getState };
