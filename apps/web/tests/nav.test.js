// v5 navigation: the web menu is the phone app's 30 items; every item opens a real route; section deep links
// (?focus=) have an anchor on that page; removed pages are gone; account helpers validate input.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAV, ALL_ITEMS, navFor, searchNav, featureHref, whereInApp, appGuideView } from '../src/nav.js';
import { sakhi } from '@mother/core';
import { ROUTES, matchRoute } from '../src/routes.js';
import { normalisePhone, validEmail, authErrorText } from '../src/core/account.js';

const pages = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'pages');
const source = readdirSync(pages).map((f) => readFileSync(join(pages, f), 'utf8')).join('\n');

describe('sidebar menu', () => {
  it('has the same sections as the phone app, in order (no Nurture / Yojana)', () => {
    expect(NAV.map((s) => s.id)).toEqual(['dashboard', 'emergency', 'travel', 'private', 'support', 'account']);
  });
  it('has the same 32 items as the phone app (Phase-2 includes Maternal Care & Rights Q&A)', () => {
    const want = {
      dashboard: ['Home'],
      emergency: ['SOS', 'Trusted Contacts', 'Walk With Me', 'Fake Call', 'Scream & Voice Alert', 'Medical ID', 'Helplines', 'SOS History'],
      travel: ['Safe Map', 'Safer Routes', 'Nearby Help', 'Trips & Cab Log', 'Report Unsafe Spot'],
      private: ['Tracker Scan', 'Phone Privacy Check', 'Hidden Camera Check', 'Scam Check', 'Online Abuse Help'],
      support: ['Ask Sakhi', 'Offline Rights Q&A', 'Maternal & Child Care', 'Know Your Rights', 'Draft a Complaint', 'Safety Vault'],
      account: ['My Account', 'Settings', 'Privacy & Permissions', 'Notifications', 'Offline & Sync', 'Demo Mode', 'Help & About'],
    };
    for (const s of NAV) expect(s.items.map((i) => i.label.en), s.id).toEqual(want[s.id]);
    expect(ALL_ITEMS).toHaveLength(32);
    expect(new Set(ALL_ITEMS.map((i) => i.id)).size).toBe(32);
  });
  it('every item opens an existing route (no dead links)', () => {
    for (const s of NAV) for (const i of s.items) expect(matchRoute(i.path)?.route.path, `${s.id} → ${i.path}`).toBe(i.path);
  });
  it('every ?focus= deep link has a matching data-focus anchor in the pages', () => {
    for (const s of NAV) for (const i of s.items) if (i.focus) expect(source.includes(`data-focus="${i.focus}"`), `${i.path}?focus=${i.focus}`).toBe(true);
  });
  it('removed pages are gone and every remaining page has a loader', () => {
    const paths = ROUTES.map((r) => r.path);
    for (const gone of ['/mother', '/mother/vaccines', '/yojana', '/yojana/:id', '/map/disaster', '/map/child-qr', '/found/:token', '/sakhi/missing-child', '/shield/night-drop', '/sakhi/tracker-scan'])
      expect(paths, gone).not.toContain(gone);
    for (const keep of ['/home', '/shield', '/shield/sos', '/shield/voice', '/shield/triggers', '/map', '/private', '/private/tracker-scan', '/private/privacy-check', '/private/camera-check', '/sakhi', '/vault', '/more', '/settings', '/calc'])
      expect(paths, keep).toContain(keep);
    for (const r of ROUTES) expect(typeof r.load, r.path).toBe('function');
  });
  it('the SOS page has Emergency, Silent and Medical SOS', () => {
    expect(source.includes('data-silent')).toBe(true);
    expect(source.includes('data-medical')).toBe(true);
  });
  it('breadcrumbs resolve section + item, including focus items', () => {
    expect(navFor('/shield/sos', 'history').item.label.en).toBe('SOS History');
    expect(navFor('/shield/sos').item.label.en).toBe('SOS');
    expect(navFor('/private/tracker-scan').section.id).toBe('private');
  });
  it('search matches English, Telugu and Hindi labels and hints', () => {
    expect(searchNav('vault').flatMap((s) => s.items).some((i) => i.path === '/vault')).toBe(true);
    expect(searchNav('airtag').flatMap((s) => s.items).some((i) => i.id === 'tracker-scan')).toBe(true);
    expect(searchNav('ట్రాకర్').flatMap((s) => s.items).some((i) => i.id === 'tracker-scan')).toBe(true);
    expect(searchNav('कैमरा').flatMap((s) => s.items).some((i) => i.id === 'camera-check')).toBe(true);
    expect(searchNav('vaccine').flatMap((s) => s.items).some((i) => i.id === 'maternal-care')).toBe(true);
    expect(searchNav('zzzz')).toHaveLength(0);
  });
  it("Sakhi's guide only offers screens the web app has, with web directions", () => {
    sakhi.configureAppGuide(appGuideView());
    try {
      expect(sakhi.isFeatureAvailable('tracker-scan')).toBe(true);
      expect(sakhi.isFeatureAvailable('pregnancy')).toBe(false);
      expect(featureHref('tracker-scan')).toBe('#/private/tracker-scan');
      expect(featureHref('silent-sos')).toBe('#/shield/sos?focus=silent');
      expect(featureHref('pregnancy')).toBeNull();
      expect(whereInApp('tracker-scan', 'en')).toBe('Menu ☰ → Stay Private → Tracker Scan');
    } finally { sakhi.configureAppGuide(null); }
  });
  it('public pages for other people are marked public (no disguise, no onboarding gate)', () => {
    for (const p of ['/track/:token', '/login', '/welcome']) expect(ROUTES.find((r) => r.path === p)?.public, p).toBe(true);
  });
});

describe('account input checks', () => {
  it('accepts only Indian mobile numbers', () => {
    expect(normalisePhone('98480 12345')).toBe('+919848012345');
    expect(normalisePhone('+91 98480 12345')).toBe('+919848012345');
    expect(normalisePhone('09848012345')).toBe('+919848012345');
    expect(normalisePhone('55555 00001')).toBeNull();
    expect(normalisePhone('12345')).toBeNull();
  });
  it('validates emails', () => {
    expect(validEmail('a@b.in')).toBe(true);
    expect(validEmail('not an email')).toBe(false);
  });
  it('explains auth errors without leaking internals', () => {
    expect(authErrorText({ status: 429, message: 'x' })).toMatch(/wait a minute/);
    expect(authErrorText({ message: 'Token has expired or is invalid' })).toMatch(/expired/);
    expect(authErrorText({ message: 'Failed to fetch' })).toMatch(/offline/);
  });
});
