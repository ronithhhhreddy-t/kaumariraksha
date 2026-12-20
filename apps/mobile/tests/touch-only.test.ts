// Pressing Enter after typing to Sakhi once pressed an old "Send SOS now" card and started a real SOS: Android moves
// key focus to a button when the text box lets go. Controls that send an SOS must never take key focus.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
describe('SOS controls cannot be pressed with a key', () => {
  it('Button passes touchOnly on as not focusable', () => expect(read('src/ui/index.tsx')).toMatch(/focusable=\{!touchOnly\}/));
  it('Sakhi: the SOS card, an SOS action and the reply chips', () => {
    expect(read('app/(tabs)/sakhi/index.tsx')).toMatch(/icon="sos" touchOnly/);
    expect(read('app/(tabs)/sakhi/index.tsx')).toMatch(/touchOnly=\{act\.tool === 'request_sos'\}/);
    expect(read('src/ui/premium.tsx')).toMatch(/PressScale focusable=\{false\}/);
  });
  it('the hold button and medical SOS', () => {
    expect(read('src/ui/sos-accessory.tsx')).toMatch(/Pressable focusable=\{false\} onPressIn=\{start\}/);
    expect(read('app/sos.tsx')).toMatch(/medicalSos'\)\} touchOnly/);
  });
});
