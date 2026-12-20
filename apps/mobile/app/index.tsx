// Start-up gate: first run → onboarding; disguise on and locked → the decoy; otherwise the dashboard.
import { Redirect } from 'expo-router';
import { useStore } from '../src/state/store';
import { isUnlocked } from '../src/state/session';
import { launchRoute } from '../src/state/seed';
import { TEST_BUILD } from '../src/platform/test-build';

export default function Gate() {
  const done = useStore((s) => s.onboarding.done);
  const disguise = useStore((s) => s.settings.disguise);
  const hasPin = useStore((s) => Boolean(s.pins.real));
  if (!done) return <Redirect href="/onboarding" />;
  const open = TEST_BUILD ? launchRoute() : null; // test hook: internal test build only, so it can never skip a real disguise
  if (open) return <Redirect href={open as never} />;
  if (disguise !== 'none' && hasPin && !isUnlocked()) return <Redirect href="/disguise" />;
  return <Redirect href="/(tabs)/home" />;
}
