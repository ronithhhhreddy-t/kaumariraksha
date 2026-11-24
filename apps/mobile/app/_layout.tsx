// Root: fonts (bundled, offline), encrypted state, the SOS engine, the evidence recorder, and the screens
// that sit above the tabs (countdown, check-in, SOS status sheet, onboarding, disguise).
import 'react-native-gesture-handler';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { Stack, useRouter, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { InterTight_600SemiBold, InterTight_700Bold } from '@expo-google-fonts/inter-tight';
import { NotoSansTelugu_500Medium, NotoSansTelugu_700Bold } from '@expo-google-fonts/noto-sans-telugu';
import { NotoSansDevanagari_500Medium, NotoSansDevanagari_700Bold } from '@expo-google-fonts/noto-sans-devanagari';
import { useAudioRecorder, RecordingPresets } from 'expo-audio';
import { Accelerometer } from 'expo-sensors';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { crypto as C } from '@mother/core';
import { loadState, getState, useStore, subscribe } from '../src/state/store';
import { startEngine, onIncident, registerRecorder, pushWatchContext } from '../src/sos/engine';
import { markBackground, shouldRelock, setUnlocked } from '../src/state/session';
import { useTheme } from '../src/theme';
import { pbkdf2Native } from '../modules/mother-native';
import { maybeSeedDemo, launchTrigger } from '../src/state/seed';
import { trigger } from '../src/sos/engine';

SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 400, fade: true });

// CommonCrypto PBKDF2 (≈ 50× faster than JS), byte-identical to the shared JS implementation.
if (pbkdf2Native) C.setPbkdf2(async (pw, salt, it, len) => C.b64.to(await pbkdf2Native!(pw, C.b64.from(salt), it, len)));

function EvidenceRecorder() {
  const rec = useAudioRecorder({ ...RecordingPresets.LOW_QUALITY, isMeteringEnabled: false });
  useEffect(() => { registerRecorder(rec); return () => registerRecorder(null); }, [rec]);
  return null;
}

/** Shows the countdown / check-in / status screens when the incident changes. A silent SOS shows nothing. */
function IncidentPresenter() {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => onIncident((inc) => {
    if (!inc) return;
    if (inc.phase === 'countdown' && path !== '/countdown') router.push('/countdown');
    else if (inc.phase === 'checkin' && path !== '/checkin') router.push('/checkin');
    else if (inc.phase === 'active' && !inc.silent && !inc.displayCancelled && path !== '/sos' && path !== '/countdown') router.push('/sos');
  }), [path]);
  return null;
}

/** Auto-lock after 60 s in the background and panic close (phone flipped face-down) when a disguise is on. */
function LockGuard() {
  const router = useRouter();
  const disguise = useStore((s) => s.settings.disguise);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') markBackground();
      if (st === 'active' && disguise !== 'none' && shouldRelock()) { setUnlocked(false); router.replace('/disguise'); }
    });
    return () => sub.remove();
  }, [disguise]);
  useEffect(() => {
    if (disguise === 'none') return;
    let faceDownSince = 0;
    Accelerometer.setUpdateInterval(200);
    const s = Accelerometer.addListener(({ z }) => {
      if (z > 0.92) { faceDownSince ||= Date.now(); if (Date.now() - faceDownSince > 800) { faceDownSince = 0; setUnlocked(false); router.replace('/disguise'); } }
      else faceDownSince = 0;
    });
    return () => s.remove();
  }, [disguise]);
  return null;
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [fontsLoaded] = useFonts({ PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, InterTight_600SemiBold, InterTight_700Bold, NotoSansTelugu_500Medium, NotoSansTelugu_700Bold, NotoSansDevanagari_500Medium, NotoSansDevanagari_700Bold });
  const { c, dark } = useTheme();

  useEffect(() => {
    loadState().then(() => maybeSeedDemo()).then(() => { setReady(true); startEngine(); const tr = launchTrigger(); if (tr) setTimeout(() => trigger(tr as never, { silent: tr === 'duress-pin' }), 2500); });
    // keep the watch's copy of settings / contacts / PIN hashes fresh
    let t: ReturnType<typeof setTimeout> | null = null;
    return subscribe(() => { if (t) clearTimeout(t); t = setTimeout(() => pushWatchContext(), 1500); });
  }, []);
  useEffect(() => { if (ready && fontsLoaded) SplashScreen.hideAsync().catch(() => {}); }, [ready, fontsLoaded]);

  if (!ready || !fontsLoaded) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <EvidenceRecorder />
      <IncidentPresenter />
      <LockGuard />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="disguise" options={{ gestureEnabled: false, animation: 'none' }} />
        <Stack.Screen name="countdown" options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="checkin" options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="sos" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true, sheetCornerRadius: 28, sheetInitialDetentIndex: 0 }} />
        <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
        <Stack.Screen name="fake-call" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}

export { getState };
