// v4 sound pipeline: the safety properties that must hold whatever the thresholds are.
import { describe, it, expect } from 'vitest';
import { runPipeline, classify, mediaContext, CATEGORY_LABEL, type PipelineFrame } from '../src/sound.ts';

const scream = (o: Partial<PipelineFrame> = {}): PipelineFrame => ({ classes: { scream: 0.9 }, speaker: 0.05, loudness: 3, ...o });

describe('sound pipeline', () => {
  it('a real scream with a struggle at night starts the countdown', () => {
    const r = runPipeline([scream(), scream(), scream()], { context: { night: true }, motion: { peakG: 3 } });
    expect(r.decision).toBe('countdown');
  });
  it('a high score alone (one frame, daytime, nothing else) never skips straight to a countdown', () => {
    const r = runPipeline([{ classes: { speech: 0.2 } }, { classes: { speech: 0.2 } }, scream({ classes: { scream: 1 } })], { context: { night: false } });
    expect(r.decision).not.toBe('countdown');
  });
  it('media on this phone caps the decision at a check-in, even with a struggle-like jolt', () => {
    const r = runPipeline([scream({ otherAudio: true }), scream({ otherAudio: true }), scream({ otherAudio: true })], { context: { night: true }, motion: { peakG: 3 } });
    expect(r.media.likely).toBe(true);
    expect(r.decision).not.toBe('countdown');
  });
  it('comedy (laughter around the scream) and speaker-like sound count as media', () => {
    const m = mediaContext([scream({ speaker: 0.6 }), { classes: { laughter: 0.8 }, speaker: 0.6 }, scream({ speaker: 0.6 })]);
    expect(m.likely).toBe(true);
    expect(m.reasons.join(' ')).toMatch(/laughter|speaker/);
  });
  it('festival crackers, sirens and music are not distress', () => {
    expect(runPipeline([{ classes: { cracker: 0.9 }, loudness: 5 }, { classes: { cracker: 0.9 }, loudness: 5 }], { festival: true, context: { night: true } }).decision).toBe('ignore');
    expect(runPipeline([{ classes: { siren: 0.9 } }, { classes: { siren: 0.9 } }], { context: { night: true } }).decision).toBe('ignore');
    expect(runPipeline([{ classes: { music: 0.9 } }, { classes: { music: 0.9 } }], { context: { night: true } }).decision).toBe('ignore');
  });
  it('labels never claim certainty about a gun', () => {
    expect(classify({ classes: { gunshot: 0.95 } }).category).toBe('gunshot_like');
    expect(CATEGORY_LABEL.gunshot_like).toBe('Gunshot-like acoustic event');
    expect(Object.values(CATEGORY_LABEL).some((l) => /^gunshot$/i.test(l))).toBe(false);
  });
  it('shouting and glass at home ask first (domestic-violence check-in)', () => {
    const r = runPipeline([{ classes: { shout: 0.8 }, loudness: 3 }, { classes: { glass: 0.85 }, loudness: 3 }, { classes: { shout: 0.8 }, loudness: 3 }], { context: { night: false, atHome: true } });
    expect(r.decision).toBe('checkin');
  });
  it('quiet room: nothing happens', () => {
    expect(runPipeline([{ loudness: 0.2 }, { loudness: 0.3 }]).decision).toBe('ignore');
  });
});
