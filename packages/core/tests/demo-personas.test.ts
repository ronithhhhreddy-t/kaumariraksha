import { describe, it, expect } from 'vitest';
import { DEMO_PERSONAS, APP_PERSONAS, isDemoEmail, quickLoginReady } from '../src/demo-personas.ts';

const ref = 'abcdefghijklmnopqrst';
const ok = { password: 'x'.repeat(20), stagingRef: ref, supabaseUrl: `https://${ref}.supabase.co` };

describe('demo personas', () => {
  it('are synthetic .test accounts with unique ids and emails', () => {
    expect(new Set(DEMO_PERSONAS.map((p) => p.id)).size).toBe(DEMO_PERSONAS.length);
    expect(new Set(DEMO_PERSONAS.map((p) => p.email)).size).toBe(DEMO_PERSONAS.length);
    for (const p of DEMO_PERSONAS) expect(p.email).toMatch(/^demo\.[a-z0-9]+@mother001\.test$/);
  });
  it('never offer the staff account in the woman\'s apps', () => {
    expect(APP_PERSONAS.some((p) => p.staff)).toBe(false);
    expect(DEMO_PERSONAS.filter((p) => p.staff).map((p) => p.id)).toEqual(['staff']);
  });
  it('recognise only listed emails', () => {
    expect(isDemoEmail('Demo.Owner@mother001.test ')).toBe(true);
    expect(isDemoEmail('someone@mother001.test')).toBe(false);
    expect(isDemoEmail('demo.owner@gmail.com')).toBe(false);
  });
});

describe('quickLoginReady (the production gate)', () => {
  it('is on only for a staging build talking to that same staging project', () => {
    expect(quickLoginReady(ok)).toBe(true);
    expect(quickLoginReady({ ...ok, supabaseUrl: `https://${ref}.supabase.co/` })).toBe(true);
  });
  it('is off without a build config (store build), password or ref', () => {
    expect(quickLoginReady(null)).toBe(false);
    expect(quickLoginReady(undefined)).toBe(false);
    expect(quickLoginReady({ supabaseUrl: ok.supabaseUrl } as never)).toBe(false); // what a store build really embeds: {} (Expo turns null into {})
    expect(quickLoginReady({ ...ok, password: '' })).toBe(false);
    expect(quickLoginReady({ ...ok, password: 'short' })).toBe(false);
    expect(quickLoginReady({ ...ok, stagingRef: '' })).toBe(false);
  });
  it('is off when the app points at any other project (e.g. production, or a URL typed in Settings)', () => {
    expect(quickLoginReady({ ...ok, supabaseUrl: 'https://zzzzzzzzzzzzzzzzzzzz.supabase.co' })).toBe(false);
    expect(quickLoginReady({ ...ok, supabaseUrl: `https://${ref}.supabase.co.evil.example` })).toBe(false);
    expect(quickLoginReady({ ...ok, supabaseUrl: '' })).toBe(false);
    expect(quickLoginReady({ ...ok, stagingRef: 'NOT-A-REF' })).toBe(false);
  });
});
