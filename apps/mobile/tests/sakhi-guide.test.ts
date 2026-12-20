// Sakhi's app guide (packages/core/src/sakhi/app-guide.ts) is a catalogue of every screen MOTHER:001 has had; this
// app tells it (configureAppGuide in src/nav/config.ts) which screens it really has, their menu names and places.
// These tests check every menu item has a guide entry, removed screens are never offered, names / places follow
// the menu, and unknown ids resolve to nothing (no route injection).
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_ITEMS, routeForFeature, EXTRA_FEATURE_ROUTES } from '../src/nav/config';
import { APP_FEATURES, featureById, featureName, whereIs, isFeatureAvailable } from '../../../packages/core/src/sakhi/app-guide';
import { createSakhi } from '../../../packages/core/src/sakhi/brain';

const app = join(dirname(fileURLToPath(import.meta.url)), '..', 'app');
const fileFor = (route: string) => {
  const p = route.split('?')[0].replace(/^\//, '');
  return [`${p}.tsx`, `${p}/index.tsx`].map((f) => join(app, f)).find(existsSync) ?? null;
};

describe('Sakhi app guide ↔ menu registry', () => {
  it('every menu item and every merged screen has a guide entry with the same PIN flag', () => {
    for (const item of ALL_ITEMS) {
      const f = APP_FEATURES.find((x) => x.id === item.id);
      expect(f, `guide entry for ${item.id}`).toBeTruthy();
      expect(Boolean(f!.pin), `${item.id} pin`).toBe(Boolean(item.pin));
    }
    for (const id of Object.keys(EXTRA_FEATURE_ROUTES)) if (id !== 'watch') expect(APP_FEATURES.find((x) => x.id === id), id).toBeTruthy();
  });
  it('a guide entry is either in this app (and opens a real screen file) or is never offered here', () => {
    for (const f of APP_FEATURES) {
      const route = routeForFeature(f.id);
      expect(isFeatureAvailable(f.id), f.id).toBe(Boolean(route));
      if (route) expect(fileFor(route), `${f.id} → ${route}`).not.toBeNull();
    }
    for (const gone of ['pregnancy', 'vaccines', 'kids', 'schemes', 'night-drop', 'disaster', 'child-qr']) expect(isFeatureAvailable(gone), gone).toBe(false);
  });
  it('Sakhi uses the menu’s names and places', () => {
    expect(featureName(featureById('safe-mode')!, 'en')).toBe('Scream & Voice Alert');
    expect(whereIs(featureById('contacts')!, 'en')).toBe('Menu ☰ → Emergency → Trusted Contacts');
    expect(whereIs(featureById('silent-sos')!, 'en')).toBe('Menu ☰ → Emergency → SOS → Silent');
    expect(whereIs(featureById('dashboard')!, 'en')).toBe('the Home tab');
  });
  it('Sakhi never offers to open a removed screen', () => {
    const s = createSakhi();
    for (const q of ['open the vaccination calendar', 'how do I use the pregnancy tracker?', 'open government schemes']) {
      const r = s.respond(q);
      expect(r.action?.tool === 'open_screen' ? isFeatureAvailable(String(r.action.args.feature)) : true, q).toBe(true);
    }
    expect(s.respond('how does silent SOS work?').action?.args.feature).toBe('silent-sos');
    expect(s.respond('open trusted contacts').action?.args.feature).toBe('contacts');
  });
  it('unknown or injected ids resolve to nothing', () => {
    for (const bad of ['admin', '/(tabs)/protect/contacts', '../settings', '', 'contacts?x=1']) expect(routeForFeature(bad), bad).toBeNull();
  });
});

describe('menu search (drawer)', () => {
  it('finds features in English, Telugu and Hindi, and by Sakhi guide keywords', async () => {
    const { searchFeatures } = await import('../src/nav/config');
    const ids = (q: string) => searchFeatures(q).map((i) => i.id);
    expect(ids('silent')).toContain('sos');
    expect(ids('contacts')).toContain('contacts');
    expect(ids('కాంటాక్టులు')).toContain('contacts');
    expect(ids('पुलिस')).toContain('help-points');
    expect(ids('evidence')).toContain('vault'); // hint / guide keyword, not in the label
    expect(ids('vaccine')).toContain('maternal-care');
    expect(ids('')).toEqual([]);
  });
  it('every search result is a registered item with a real screen (no dead routes)', async () => {
    const { searchFeatures, routeForFeature } = await import('../src/nav/config');
    for (const q of ['a', 'e', 'safe', 'sos', 'మ', 'स']) for (const i of searchFeatures(q)) expect(routeForFeature(i.id), i.id).toBeTruthy();
  });
});
