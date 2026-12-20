// Every English reason line the planner and the safety score can show has a Telugu and a Hindi version.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { reasonText } from '../src/reason-i18n.ts';

const lits = (file: string, key: string) => [...readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
  .matchAll(new RegExp(`${key}[^\\n]*`, 'g'))].flatMap((m) => [...m[0].matchAll(/'([^'$]{6,})'/g)].map((x) => x[1]))
  .filter((s) => /^[A-Z0-9]/.test(s) && s.includes(' ')); // whole sentences only: not icon names or pieces of the dynamic call line (tested below)
describe('reason lines in Telugu and Hindi', () => {
  const all = [...lits('agent/planner.ts', 'reason:'), ...lits('safety-score.ts', 'text:')];
  it('found the lines to check', () => expect(all.length).toBeGreaterThan(15));
  it.each(['te', 'hi'])('%s: every fixed line is translated', (lang) => {
    expect(all.filter((s) => reasonText(s, lang) === s)).toEqual([]);
  });
  it('dynamic lines: numbers kept, signal and note parts handled; English unchanged; unknown text passes through', () => {
    expect(reasonText('Nearest staffed help 1.4 km away', 'hi')).toBe('सबसे पास स्टाफ़ वाली मदद 1.4 कि.मी. दूर');
    expect(reasonText('Call 112 when signal reaches 2 bars · demo', 'te')).toBe('112కి కాల్ సిగ్నల్ 2 బార్లకు చేరగానే · demo');
    expect(reasonText('3 recent report(s) within 500 m', 'te')).toContain('3');
    expect(reasonText('Getting late', 'en')).toBe('Getting late');
    expect(reasonText('Something new', 'hi')).toBe('Something new');
  });
});
