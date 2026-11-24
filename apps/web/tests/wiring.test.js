// The logic tests live in packages/core. This checks the web app is wired to the shared core.
import { describe, it, expect } from 'vitest';
import * as webFusion from '../src/ai/fusion.js';
import * as webScore from '../src/ai/safety-score.js';
import * as webSchemes from '../src/data/schemes.js';
import * as core from '@mother/core';

describe('web app uses @mother/core', () => {
  it('fusion, safety score and data are the shared implementations', () => {
    expect(webFusion.evaluate).toBe(core.evaluate);
    expect(webScore.computeScore).toBe(core.computeScore);
    expect(webSchemes.SCHEMES).toBe(core.data.SCHEMES);
  });
});
