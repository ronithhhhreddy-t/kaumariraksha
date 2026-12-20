// Android icons: every SF Symbol the app draws has a Material Symbol that exists in the bundled font, so no
// icon silently turns into the neutral fallback dot on Android.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MATERIAL } from '../src/ui/material';
import { ALL_ITEMS } from '../src/nav/config';

const here = dirname(fileURLToPath(import.meta.url));
const symbols: Record<string, unknown> = JSON.parse(readFileSync(join(here, '..', '..', '..', 'node_modules', 'expo-symbols', 'build', 'android', 'symbols.json'), 'utf8'));

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(f)) out.push(p);
  }
  return out;
}
/** SF names in icon positions: name="…", icon="…", icon: '…', sf="…", and the nav config's I(id, label, 'icon', …). */
function usedSf(): Set<string> {
  const out = new Set<string>();
  for (const f of [...walk(join(here, '..', 'app')), ...walk(join(here, '..', 'src'))]) {
    if (f.endsWith('material.ts')) continue;
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(/<(?:Icon|Line|Toggle|NavRow|ListRow|Button|PillButton|Banner|GroupRow)\b[^>]*?\b(?:name|icon)=["']([a-z0-9.]+)["']/g)) out.add(m[1]);
    // icon={cond ? 'a.b' : 'c.d'}: every quoted SF-style name inside the braces
    for (const m of s.matchAll(/\b(?:name|icon)=\{([^}]{0,160})\}/g)) for (const q of m[1].matchAll(/'([a-z0-9]+(?:\.[a-z0-9]+)+)'/g)) out.add(q[1]);
    for (const m of s.matchAll(/\bicon:\s*["']([a-z0-9.]+)["']/g)) out.add(m[1]);
  }
  for (const i of ALL_ITEMS) out.add(i.icon);
  return out;
}

describe('Android icon map', () => {
  it('every Material name exists in the Material Symbols font', () => {
    const missing = Object.entries(MATERIAL).filter(([, m]) => !(m in symbols));
    expect(missing).toEqual([]);
  });
  it('every SF Symbol used by the app has a Material entry', () => {
    const missing = [...usedSf()].filter((sf) => !(sf in MATERIAL) && !(sf.replace(/\.fill$/, '') in MATERIAL));
    expect(missing).toEqual([]);
  });
});
