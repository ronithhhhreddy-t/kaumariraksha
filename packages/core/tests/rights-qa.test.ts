import { describe, it, expect } from 'vitest';
import { RIGHTS_QA } from '../src/data/rights-qa.ts';
import { matchRightsQuestion } from '../src/rights-matcher.ts';
import { HELPLINES } from '../src/data/helplines.js';

describe('R3: offline rights Q&A corpus & intent matcher', () => {
  it('ships at least 40 (50) verified trilingual Q&A pairs with sources and provisions', () => {
    expect(RIGHTS_QA.length).toBeGreaterThanOrEqual(50);
    const ids = new Set(RIGHTS_QA.map((q) => q.id));
    expect(ids.size).toBe(RIGHTS_QA.length);
    for (const q of RIGHTS_QA) {
      expect(q.question.en.length).toBeGreaterThan(5);
      expect(q.question.te.length).toBeGreaterThan(3);
      expect(q.question.hi.length).toBeGreaterThan(3);
      expect(q.answer.en.length).toBeGreaterThan(10);
      expect(q.answer.te.length).toBeGreaterThan(10);
      expect(q.answer.hi.length).toBeGreaterThan(10);
      expect(q.source.startsWith('https://')).toBe(true);
      expect(q.sourceVersion.length).toBeGreaterThan(3);
      expect(q.publishedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(q.verifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(q.legalProvision.length).toBeGreaterThan(3);
      expect(q.disclaimer.en.length).toBeGreaterThan(10);
    }
  });

  it('matches Telugu and Hindi POSH example questions offline', () => {
    const te = matchRightsQuestion('పని చేసే చోట నన్ను ఎవరైనా వేధిస్తే నేను ఏం చేయాలి?');
    expect(te.confident).toBe(true);
    expect(te.best?.id).toBe('posh-01');

    const hi = matchRightsQuestion('अगर ऑफिस में मेरे साथ उत्पीड़न हो तो मैं क्या कर सकती हूं?');
    expect(hi.confident).toBe(true);
    expect(hi.best?.id).toBe('posh-01');
  });

  it('abstains honestly on unrelated questions and returns related topics', () => {
    const out = matchRightsQuestion('best recipe for masala dosa tonight');
    expect(out.confident).toBe(false);
    expect(out.best).toBeNull();
    expect(out.related.length).toBeGreaterThan(0);
  });

  it('includes verified 181, 112, and 1098 helplines', () => {
    const nums = new Set(HELPLINES.map((h) => h.number));
    expect(nums.has('181')).toBe(true);
    expect(nums.has('112')).toBe(true);
    expect(nums.has('1098')).toBe(true);
  });
});
