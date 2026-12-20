// Synthetic demo personas for the STAGING Supabase project, and the rules that keep Quick Login out of any
// other build. One list for the seed script (scripts/demo-users.ts), the phone app and the web app.
// Emails alone grant nothing: signing in also needs the test password, which exists only in staging build
// configuration (never in source, never in a store build). See docs/QUICK_LOGIN_IMPLEMENTATION.md.

export const DEMO_DOMAIN = '@mother001.test';

export type DemoPersonaId = 'owner' | 'user2' | 'contact1' | 'contact2' | 'empty' | 'journey' | 'staff';
export interface DemoPersona {
  id: DemoPersonaId;
  email: string;
  name: string;
  /** what this account is for, shown in the Quick Login list */
  scenario: string;
  lang: 'en' | 'te' | 'hi';
  /** phone-app route to open after Quick Login */
  route: string;
  /** web-app route to open after Quick Login */
  webRoute: string;
  onboarded: boolean;
  /** staff accounts are for the admin portal only (MFA there); never offered in the woman's apps */
  staff?: true;
}

export const DEMO_PERSONAS: readonly DemoPersona[] = [
  { id: 'owner', email: 'demo.owner@mother001.test', name: 'Demo Woman', scenario: '2 contacts (1 accepted, 1 invited), past journey, closed demo SOS', lang: 'en', route: '/(tabs)/home', webRoute: '#/', onboarded: true },
  { id: 'user2', email: 'demo.user2@mother001.test', name: 'Demo User 2', scenario: 'Telugu; contact accepted but live location sharing turned off', lang: 'te', route: '/(tabs)/protect/invites', webRoute: '#/', onboarded: true },
  { id: 'contact1', email: 'demo.contact1@mother001.test', name: 'Trusted Contact 1', scenario: 'Accepted contact of Demo Woman, Demo User 2 and Active Journey', lang: 'te', route: '/(tabs)/protect/invites', webRoute: '#/', onboarded: true },
  { id: 'contact2', email: 'demo.contact2@mother001.test', name: 'Trusted Contact 2', scenario: 'Invited by Demo Woman, has not accepted yet', lang: 'hi', route: '/(tabs)/protect/invites', webRoute: '#/', onboarded: true },
  { id: 'empty', email: 'demo.empty@mother001.test', name: 'No Contacts', scenario: 'Onboarding not finished, no trusted contacts', lang: 'en', route: '/(tabs)/protect/contacts', webRoute: '#/', onboarded: false },
  { id: 'journey', email: 'demo.journey@mother001.test', name: 'Active Journey', scenario: 'A walk in progress shared with Trusted Contact 1', lang: 'en', route: '/(tabs)/protect/walk', webRoute: '#/', onboarded: true },
  { id: 'staff', email: 'demo.staff@mother001.test', name: 'Test Staff', scenario: 'Responder, Visakhapatnam district only (admin portal, MFA required)', lang: 'en', route: '/(tabs)/home', webRoute: '#/', onboarded: true, staff: true },
];

/** Personas offered in the woman's phone and web apps (never staff). */
export const APP_PERSONAS = /* @__PURE__ */ DEMO_PERSONAS.filter((p) => !p.staff); // pure: bundles that never use it drop the list

export const isDemoEmail = (email: string): boolean => DEMO_PERSONAS.some((p) => p.email === email.trim().toLowerCase());

export { quickLoginReady, type QuickLoginConfig } from './quick-login-gate.ts';
