import { describe, it, expect } from 'vitest';
import { agent } from '../src/index.ts';
const run = (times: number[]) => { const p = agent.pressCounter(); return times.map(p); };

describe('press 5 times for SOS', () => {
  it('fires on the fifth quick press, once', () => expect(run([0, 300, 600, 900, 1200, 1500])).toEqual([false, false, false, false, true, false]));
  it('four presses do nothing', () => expect(run([0, 300, 600, 900])).not.toContain(true));
  it('slow presses never add up', () => expect(run([0, 2000, 4000, 6000, 8000, 10000])).not.toContain(true));
  it('a pause starts the count again', () => expect(run([0, 300, 600, 5000, 5300, 5600, 5900])).not.toContain(true));
  it('taps on the SOS button start at once; the power button gets the 5-second countdown', () => {
    expect(agent.MANUAL_SOURCES.has('taps')).toBe(true); expect(agent.AUTOMATIC_SOURCES.has('power-button')).toBe(true);
    expect(agent.countdownMs('power-button')).toBe(5_000);
  });
});
