// Web ↔ phone parity: the web menu and the phone menu register the same features under the same ids and groups,
// so a feature added on one side and forgotten on the other fails here (docs/WEB_MOBILE_FEATURE_PARITY.md).
import { describe, it, expect } from 'vitest';
import { ALL_ITEMS as PHONE } from '../src/nav/config';
import { ALL_ITEMS as WEB } from '../../web/src/nav.js';

type WebItem = { id: string; group: string; path: string };
describe('web and phone menus', () => {
  it('have the same feature ids in the same groups', () => {
    // the web demo site keeps its Demo Mode page; the phone app works for real and has none
    const web = (WEB as WebItem[]).filter((w) => w.id !== 'demo').map((w) => `${w.group}:${w.id}`).sort();
    expect(PHONE.map((m) => `${m.group}:${m.id}`).sort()).toEqual(web);
  });
  it('no phone item is marked blocked', () => {
    expect(PHONE.filter((m) => m.status === 'blocked').map((m) => m.id)).toEqual([]);
  });
});
