// App settings with defaults, demo-mode routing of every phone action, and first-run seed data.
import * as store from './store.js';
import { config, EMERGENCY } from '../config.js';
import { ymd } from './ui.js';

const DEFAULTS = {
  name: 'Sravani',
  lang: 'en',
  theme: 'light',
  scale: 'normal',
  demo: config.demoDefault,
  demoPhone: '',
  fastDemo: true,
  useDemoLocation: true,
  disguise: false,
  codeWord: 'Amma, perugu teesukuravali',
  voiceLang: 'te',
  shakeSOS: false,
  batteryGasp: true,
  festivalMode: false,
  sensitivity: 'normal',
  deafMode: false,
  blindMode: false,
  haptics: true,
  medical: { blood: '', allergies: '', conditions: '', notes: '' },
  home: { lat: 17.7231, lng: 83.3012, label: 'Home · Dwaraka Nagar' },
  starred: ['/shield/sos', '/map', '/private/tracker-scan', '/sakhi'],
  recent: [],
  asha: { name: '', phone: '' },
  smsQueueSim: false,
  offlineSim: false,
  pins: null, // { real: PinRecord, duress: PinRecord }
  offlinePack: null,
  seeded: false,
};

export function settings() {
  const s = store.get('settings') || {};
  return { ...DEFAULTS, ...s, medical: { ...DEFAULTS.medical, ...(s.medical || {}) }, asha: { ...DEFAULTS.asha, ...(s.asha || {}) } };
}

export function setSetting(key, value) {
  store.update('settings', (s) => ({ ...(s || {}), [key]: value }), {});
}

export function patchSettings(obj) {
  store.update('settings', (s) => ({ ...(s || {}), ...obj }), {});
}

export const isDemo = () => settings().demo;

/**
 * Every tel:/sms:/WhatsApp link goes through here. In demo mode emergency numbers are never dialled:
 * if a test number is set we use it, otherwise the action is simulated (null is returned).
 */
export function routeNumber(number) {
  const s = settings();
  if (!s.demo) return String(number).replace(/[^\d+]/g, '');
  return s.demoPhone ? s.demoPhone.replace(/[^\d+]/g, '') : null;
}
export function telHref(number) {
  const n = routeNumber(number);
  return n ? `tel:${n}` : null;
}
export function smsHref(number, body) {
  const n = routeNumber(number);
  return n ? `sms:${n}?body=${encodeURIComponent(body)}` : null;
}
export function waHref(number, text) {
  const n = routeNumber(number);
  if (!n) return null;
  return `https://wa.me/${n.replace(/^\+/, '')}?text=${encodeURIComponent(text)}`;
}

/** Seed demo contacts/child on first run so every page has something to show. Clearly marked as demo. */
export function seedIfNeeded() {
  const s = settings();
  if (s.seeded) return;
  if (!store.list('contacts').length) {
    store.set('contacts', [
      { id: 'c1', name: 'Lakshmi', relation: 'Amma', phone: '+91 55555 00001', whatsapp: true, order: 1, demo: true },
      { id: 'c2', name: 'Ravi', relation: 'Anna (brother)', phone: '+91 55555 00002', whatsapp: true, order: 2, demo: true },
      { id: 'c3', name: 'Priya', relation: 'Friend', phone: '+91 55555 00003', whatsapp: false, order: 3, demo: true },
    ]);
  }
  if (!store.list('children').length) {
    const dob = new Date();
    dob.setDate(dob.getDate() - 68); // ~10 weeks old → shows a dose due soon
    store.set('children', [{ id: 'k1', name: 'Baby Anvi', dob: ymd(dob), gender: 'girl', demo: true }]);
    const at = (days) => { const d = new Date(dob); d.setDate(d.getDate() + days); return ymd(d); };
    store.set('vaccineGiven', { 'k1:birth': at(0), 'k1:w6': at(43) });
  }
  setSetting('seeded', true);
}

export { EMERGENCY };
