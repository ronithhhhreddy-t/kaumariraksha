// v4 navigation: every menu item opens a real route; section deep links (?focus=) have an anchor on that
// page; the required pillar structure is present; account helpers validate input.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAV, navFor, searchNav } from '../src/nav.js';
import { ROUTES, matchRoute } from '../src/routes.js';
import { normalisePhone, validEmail, authErrorText } from '../src/core/account.js';

const pages = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'pages');
const source = readdirSync(pages).map((f) => readFileSync(join(pages, f), 'utf8')).join('\n');

describe('sidebar menu', () => {
  it('has the six required sections in order', () => {
    expect(NAV.map((s) => s.id)).toEqual(['home', 'protect', 'locate', 'nurture', 'empower', 'account']);
  });
  it('every item opens an existing route (no dead links)', () => {
    for (const s of NAV) for (const i of s.items) expect(matchRoute(i.path)?.route.path, `${s.id} → ${i.path}`).toBe(i.path);
  });
  it('every ?focus= deep link has a matching data-focus anchor in the pages', () => {
    for (const s of NAV) for (const i of s.items) if (i.focus) expect(source.includes(`data-focus="${i.focus}"`), `${i.path}?focus=${i.focus}`).toBe(true);
  });
  it('contains every item the spec lists', () => {
    const labels = NAV.flatMap((s) => s.items.map((i) => i.label.en));
    for (const need of ['Dashboard', 'Emergency SOS', 'Silent SOS', 'Voice Safety', 'Safe Mode', 'Walk With Me', 'Arrival Timer', 'Fake Call', 'Trusted Contacts', 'Helplines', 'SOS History',
      'Offline Safety', 'Night Drop', 'Safety Triggers', 'Accessibility', 'Safe Map', 'Report an Incident', 'Safer Routes', 'Live Trips', 'Cab Tracking', 'Safe Spaces', 'Nearby Help Points',
      'Disaster Alerts', 'Child Safety QR', 'Maternal Dashboard', 'Pregnancy Tracker', 'Medical ID', 'Danger Signs', 'Vaccination Calendar', 'Nutrition / Poshan Thali', 'Mental Wellness / Manasu',
      'ASHA Connect', 'Children Profiles', 'Sakhi AI Assistant', 'Scam Detection', 'Missing Child Assistance', 'Online Abuse Protection', 'Tracker Scan', 'Safety Planning', 'Legal Library',
      'Complaint Generator', 'Government Schemes', 'Scheme Applications', 'Encrypted Safety Vault', 'Notifications', 'Privacy & Security', 'Permissions', 'Offline Downloads', 'Settings', 'About', 'Help Centre'])
      expect(labels, need).toContain(need);
  });
  it('every original v3 route is still reachable (none removed or renamed)', () => {
    const v3 = ['/home', '/shield', '/shield/sos', '/shield/voice', '/shield/safe-mode', '/shield/walk', '/shield/fake-call', '/shield/contacts', '/shield/helplines', '/shield/offline',
      '/shield/night-drop', '/shield/triggers', '/shield/accessibility', '/map', '/map/report', '/map/trip', '/map/route', '/map/safe-spaces', '/map/disaster', '/map/child-qr', '/found/:token',
      '/mother', '/mother/danger-signs', '/mother/vaccines', '/mother/manasu', '/mother/nutrition', '/mother/asha', '/mother/kids', '/yojana', '/yojana/applications', '/yojana/:id', '/sakhi',
      '/sakhi/journal', '/sakhi/complaint', '/sakhi/scam', '/sakhi/missing-child', '/sakhi/online-harm', '/sakhi/tracker-scan', '/sakhi/safety-plan', '/vault', '/settings', '/settings/security',
      '/settings/offline', '/settings/permissions', '/settings/demo', '/settings/about', '/calc'];
    const paths = ROUTES.map((r) => r.path);
    for (const p of v3) expect(paths, p).toContain(p);
    expect(v3).toHaveLength(47);
  });
  it('breadcrumbs resolve section + item, including focus items', () => {
    expect(navFor('/shield/sos', 'silent').item.label.en).toBe('Silent SOS');
    expect(navFor('/shield/sos').item.label.en).toBe('Emergency SOS');
    expect(navFor('/map/trip', 'cab').section.id).toBe('locate');
  });
  it('search matches English, Telugu and Hindi labels', () => {
    expect(searchNav('vault').flatMap((s) => s.items).some((i) => i.path === '/vault')).toBe(true);
    expect(searchNav('టీకాల').flatMap((s) => s.items).some((i) => i.path === '/mother/vaccines')).toBe(true);
    expect(searchNav('योजना').length).toBeGreaterThan(0);
    expect(searchNav('zzzz')).toHaveLength(0);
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
