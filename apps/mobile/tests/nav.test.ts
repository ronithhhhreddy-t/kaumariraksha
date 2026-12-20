// Mobile menu: every item opens a real Expo Router screen file, the groups and every spec item exist,
// ids are unique, and search works in en / te / hi. (The simulator run in scripts/nav-test.sh then opens each
// route on the running app and checks the screen mounts.)
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAV, ALL_ITEMS, searchNav, itemForPath, EXTRA_FEATURE_ROUTES, routeForFeature } from '../src/nav/config';

const app = join(dirname(fileURLToPath(import.meta.url)), '..', 'app');
const fileFor = (route: string) => {
  const p = route.split('?')[0].replace(/^\//, '');
  return [`${p}.tsx`, `${p}/index.tsx`].map((f) => join(app, f)).find(existsSync) ?? null;
};

describe('mobile navigation drawer', () => {
  it('has the groups in order (no Nurture)', () => expect(NAV.map((g) => g.id)).toEqual(['dashboard', 'emergency', 'travel', 'private', 'support', 'account']));
  it('every item opens an existing screen file (no dead links)', () => {
    for (const i of ALL_ITEMS) expect(fileFor(i.route), `${i.id} → ${i.route}`).not.toBeNull();
  });
  it('ids are unique', () => expect(new Set(ALL_ITEMS.map((i) => i.id)).size).toBe(ALL_ITEMS.length));
  it('contains every item the spec lists, in its group', () => {
    const want: Record<string, string[]> = {
      dashboard: ['Home'],
      emergency: ['SOS', 'Trusted Contacts', 'Walk With Me', 'Fake Call', 'Scream & Voice Alert', 'Medical ID', 'Helplines', 'SOS History'],
      travel: ['Safe Map', 'Safer Routes', 'Nearby Help', 'Trips & Cab Log', 'Report Unsafe Spot'],
      private: ['Tracker Scan', 'Phone Privacy Check', 'Hidden Camera Check', 'Scam Check', 'Online Abuse Help'],
      support: ['Ask Sakhi', 'Offline Rights Q&A', 'Maternal & Child Care', 'Know Your Rights', 'Draft a Complaint', 'Safety Vault'],
      account: ['My Account', 'Settings', 'Privacy & Permissions', 'Notifications', 'Offline & Sync', 'Help & About'],
    };
    for (const g of NAV) expect(g.items.map((i) => i.label.en), g.id).toEqual(want[g.id]);
    expect(ALL_ITEMS).toHaveLength(31);
  });
  it('every item has a label in all three languages and an icon', () => {
    for (const i of ALL_ITEMS) { expect(i.label.te && i.label.hi && i.icon, i.id).toBeTruthy(); }
  });
  it('partial / blocked items explain themselves', () => {
    for (const i of ALL_ITEMS.filter((x) => x.status !== 'ready')) expect(i.note, i.id).toBeTruthy();
  });
  it('search filters across languages', () => {
    expect(searchNav('vault').flatMap((g) => g.items).some((i) => i.id === 'vault')).toBe(true);
    expect(searchNav('నిశ్శబ్ద').flatMap((g) => g.items).some((i) => i.id === 'sos')).toBe(true);
    expect(searchNav('साइलेंट').flatMap((g) => g.items).some((i) => i.id === 'sos')).toBe(true);
    expect(searchNav('pregnancy').flatMap((g) => g.items).some((i) => i.id === 'maternal-care')).toBe(true);
    expect(searchNav('airtag').flatMap((g) => g.items).some((i) => i.id === 'tracker-scan')).toBe(true);
    expect(searchNav('qwertyzz')).toHaveLength(0);
    expect(searchNav('')).toBe(NAV);
  });
  it('merged / moved screens still open for Sakhi and old links', () => {
    for (const [id, route] of Object.entries(EXTRA_FEATURE_ROUTES)) expect(fileFor(route), `${id} → ${route}`).not.toBeNull();
    expect(routeForFeature('silent-sos')).toBe('/(tabs)/protect/sos?mode=silent');
    expect(routeForFeature('pregnancy')).toBeNull();
  });
  it('the active item is found from the current path', () => {
    expect(itemForPath('/home')?.id).toBe('dashboard');
    expect(itemForPath('/protect/offline')?.id).toBe('offline');
    expect(itemForPath('/map')?.id).toBe('map');
  });
});
