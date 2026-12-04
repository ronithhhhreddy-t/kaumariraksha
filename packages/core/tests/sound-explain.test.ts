// Safe Mode explanations: honest wording, the confidence caveat, which signals counted, and what happened next.
import { describe, it, expect } from 'vitest';
import { sound } from '../src/index.ts';

const frame = (o: Partial<sound.PipelineFrame>): sound.PipelineFrame => ({ scream: 0, speaker: 0, label: 'speech', loudness: 1, ...o } as sound.PipelineFrame);

describe('sound.explain', () => {
  it('quiet: nothing unusual, no action', () => {
    const e = sound.explain(sound.runPipeline([frame({})]));
    expect(e.headline).toMatch(/nothing unusual/i);
    expect(e.outcome).toMatch(/no action/i);
    expect(e.confidence).toBeNull();
  });
  it('a scream with a jolt at night: countdown, both signals listed, confidence is not proof', () => {
    const fr = frame({ scream: 0.92, label: 'scream', loudness: 3, classes: { scream: 0.92 } });
    const r = sound.runPipeline([fr, fr, fr], { motion: { peakG: 3.4 }, context: { night: true, atHome: false } });
    const e = sound.explain(r);
    expect(r.decision).toBe('countdown');
    expect(e.confidence).toMatch(/not proof of danger/);
    expect(e.signals.find((s) => s.label.startsWith('Sudden movement'))?.present).toBe(true);
    expect(e.outcome).toMatch(/countdown/);
    expect(e.next).toMatch(/PIN/);
  });
  it('a gunshot-like bang never says "gunshot detected"', () => {
    const fr = frame({ label: 'gunshot', loudness: 5, classes: { gunshot: 0.8 } });
    const e = sound.explain(sound.runPipeline([fr]));
    expect(e.headline).toMatch(/resembles/);
    expect(e.headline.toLowerCase()).not.toMatch(/gunshot detected|was a gunshot/);
  });
  it('TV / speaker audio is shown as lowering the decision and no emergency is declared', () => {
    const fr = frame({ scream: 0.9, label: 'scream', loudness: 3, classes: { scream: 0.9 }, otherAudio: true, speaker: 0.9 } as Partial<sound.PipelineFrame>);
    const r = sound.runPipeline([fr, fr, fr]);
    const e = sound.explain(r);
    expect(r.decision).not.toBe('countdown');
    expect(e.signals.find((s) => s.effect === 'lowers')?.present).toBe(true);
    expect(e.outcome).toMatch(/No emergency was declared/);
  });
});
