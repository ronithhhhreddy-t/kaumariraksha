// The hold button must keep one touch target for the whole hold. Its picture changes while she holds (icon → "Keep holding"),
// so the picture must not take touches itself: otherwise the lift is lost and a short touch becomes a full SOS.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('the changing picture inside the hold-for-SOS button never takes the touch', () => {
  const src = readFileSync(new URL('../src/ui/sos-accessory.tsx', import.meta.url), 'utf8');
  const button = src.slice(src.indexOf('onPressIn={start}'), src.indexOf('</Pressable>'));
  const picture = button.slice(button.indexOf('<Animated.View'));
  expect(picture).toMatch(/^<Animated\.View pointerEvents="none"/);
  expect(picture).toContain('holding ?');
});
