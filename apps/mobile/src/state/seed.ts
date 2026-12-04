// Test + demo hook (iOS). Launch arguments become NSUserDefaults, which React Native's Settings API reads:
//   xcrun simctl launch booted in.mother001.app -motherDemoSeed YES -motherOpen "/(tabs)/map"
// Seeds a DEMO profile (demo PINs 1234 / 9999, fake contacts) only when onboarding hasn't been done, so it
// can never overwrite a real user's data. Used by docs/RUN_IOS_AND_WATCH.md and the Maestro flows.
import { Platform, Settings } from 'react-native';
import { crypto as C } from '@mother/core';
import { getState, update } from './store';

const arg = (k: string): unknown => (Platform.OS === 'ios' ? Settings.get(k) : undefined);

export async function maybeSeedDemo() {
  // test hook: -motherDisguise none|calc|… sets the decoy (only in demo mode, never on a real profile)
  const dz = arg('motherDisguise');
  if (typeof dz === 'string' && getState().settings.demo) update((s) => ({ settings: { ...s.settings, disguise: dz as never } }), { now: true });
  const flag = arg('motherDemoSeed');
  if (!flag || getState().onboarding.done) return;
  const [real, duress] = await Promise.all([C.makePinRecord('1234'), C.makePinRecord('9999')]);
  const dob = new Date(Date.now() - 50 * 86400_000).toISOString().slice(0, 10);
  update((s) => ({
    onboarding: { done: true, step: 0, path: 'quick', skipped: [] },
    profile: { ...s.profile, name: 'Sravani', phone: '+915555500000', sosLang: 'te', home: { lat: 17.7231, lng: 83.3012, label: 'Home · Dwaraka Nagar' } },
    contacts: [
      { id: 'c1', name: 'Amma', phone: '+915555500001', relation: 'Mother', order: 1, whatsapp: true, liveLocation: true },
      { id: 'c2', name: 'Ravi', phone: '+915555500002', relation: 'Brother', order: 2, whatsapp: true, liveLocation: true },
      { id: 'c3', name: 'Lakshmi', phone: '+915555500003', relation: 'Friend', order: 3, whatsapp: false, liveLocation: true },
    ],
    pins: { real, duress, recoveryHash: null },
    medical: { ...s.medical, blood: 'B+', pregnant: true, dueDate: new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10), conditions: 'Mild anaemia' },
    children: [{ id: 'k1', name: 'Chinni', dob, qrToken: C.token(12) }],
    vaccineGiven: { 'k1:birth': Date.now() - 49 * 86400_000 },
    asha: { name: 'Lakshmi (ASHA)', phone: '+915555500009', share: true },
    settings: { ...s.settings, demo: true, lang: (arg('motherLang') as 'en' | 'te' | 'hi') || s.settings.lang },
  }), { now: true });
}

/** Demo only: start an SOS on launch (-motherTrigger hold|sound|duress-pin) for demos and screenshots. */
export function launchTrigger(): string | null {
  const t = arg('motherTrigger');
  return getState().settings.demo && typeof t === 'string' ? t : null;
}

let opened = false;
/** One-shot route to open after launch (testing / demo). */
export function launchRoute(): string | null {
  if (opened) return null;
  opened = true;
  const r = arg('motherOpen');
  return typeof r === 'string' && r.startsWith('/') ? r : null;
}
