// Start-up gate: first run → onboarding; disguise on and locked → the decoy; otherwise the dashboard.
import { Redirect } from 'expo-router';
import { useStore } from '../src/state/store';
import { isUnlocked } from '../src/state/session';
import { launchRoute } from '../src/state/seed';

export default function Gate() {
  const done = useStore((s) => s.onboarding.done);
  const disguise = useStore((s) => s.settings.disguise);
  const demo = useStore((s) => s.settings.demo);
  if (!done) return <Redirect href="/onboarding" />;
  const open = demo ? launchRoute() : null; // test hook: demo mode only, so it can never skip a real disguise
  if (open) return <Redirect href={open as never} />;
  if (disguise !== 'none' && !isUnlocked()) return <Redirect href="/disguise" />;
  return <Redirect href="/(tabs)/shield" />;
}
