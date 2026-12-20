import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startClips, type Mic } from '../src/sos/clip-loop';

const gate = () => { let open!: () => void; const p = new Promise<void>((r) => { open = r; }); return { p, open }; };
function fakeMic() {
  const m = { on: false, starts: 0, prepare: async () => {}, record() { m.on = true; m.starts++; }, async stop() { m.on = false; }, isRecording: () => m.on };
  return m satisfies Mic & Record<string, unknown>;
}
describe('SOS audio clips', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const opts = (o: Partial<Parameters<typeof startClips>[1]> = {}) => ({ everyMs: 15_000, save: async () => {}, onClip: () => {}, onProblem: () => {}, ...o });

  it('records clip after clip', async () => {
    const mic = fakeMic(); const onClip = vi.fn();
    const l = await startClips(mic, opts({ onClip }));
    await vi.advanceTimersByTimeAsync(45_000);
    expect(onClip.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]); expect(mic.on).toBe(true);
    await l.stop(); expect(mic.on).toBe(false); expect(onClip).toHaveBeenCalledTimes(4); // the last, shorter clip is kept too
  });
  it('the PIN during "saving": the microphone stays off for good', async () => {
    const mic = fakeMic(); const g = gate();
    const l = await startClips(mic, opts({ save: () => g.p }));
    await vi.advanceTimersByTimeAsync(15_000);  // the clip is being saved now
    const s = l.stop(); g.open(); await s;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mic.on).toBe(false); expect(mic.starts).toBe(1);
  });
  it('the PIN while the microphone is getting ready for the next clip: it does not start', async () => {
    const mic = fakeMic(); const l = await startClips(mic, opts()); const g = gate();
    mic.prepare = () => g.p;
    await vi.advanceTimersByTimeAsync(15_000);
    const s = l.stop(); g.open(); await s;
    expect(mic.on).toBe(false); expect(mic.starts).toBe(1);
  });
  it('a microphone taken by a phone call comes back on the next turn', async () => {
    const mic = fakeMic(); const onProblem = vi.fn(); const l = await startClips(mic, opts({ onProblem }));
    mic.prepare = async () => { throw new Error('in use'); };
    await vi.advanceTimersByTimeAsync(15_000); expect(mic.on).toBe(false); expect(onProblem).toHaveBeenCalled();
    mic.prepare = async () => {};
    await vi.advanceTimersByTimeAsync(15_000); expect(mic.on).toBe(true);
    await l.stop();
  });
});
