// Vaccine reminders: 2 days before and on the day — an in-app toast plus a system notification when allowed.
// Shown once per dose per day.
import * as store from './store.js';
import { settings } from './settings.js';
import { vaccineStatus } from '../data/health.js';
import { L } from './i18n.js';
import { toast, ymd } from './ui.js';

export function checkReminders() {
  const today = ymd();
  const shown = store.get('remindersShown') || {};
  const given = store.get('vaccineGiven') || {};
  let changed = false;
  for (const c of store.list('children')) {
    if (!c.dob) continue;
    for (const v of vaccineStatus(c, given)) {
      if (v.done || !(v.days === 2 || v.days === 0 || (v.days < 0 && v.days > -15))) continue;
      const key = `${today}:${c.id}:${v.visit.id}`;
      if (shown[key]) continue;
      shown[key] = true;
      changed = true;
      const when = v.days === 0 ? 'today' : v.days > 0 ? `in ${v.days} days` : `${-v.days} days late`;
      const msg = `${c.name}: ${L(v.visit.label)} vaccines ${when}`;
      setTimeout(() => toast(msg, v.days < 0 ? 'warn' : 'info', { iconName: 'syringe', ms: 5000 }), 1200);
      if (settings().vaccineNotify && 'Notification' in window && Notification.permission === 'granted') {
        try { new Notification('MOTHER:001', { body: msg, tag: key, icon: './icon.svg' }); } catch { /* some browsers need a service worker */ }
      }
      break;
    }
  }
  if (changed) store.set('remindersShown', Object.fromEntries(Object.entries(shown).filter(([k]) => k.startsWith(today))));
}
