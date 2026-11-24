// Red count badges for the menu: due vaccines, missing documents, missed check-ins, queued SOS SMS.
import * as store from './store.js';
import { vaccineStatus } from '../data/health.js';
import { schemeById } from '../data/schemes.js';

export function dueVaccineCount() {
  const given = store.get('vaccineGiven') || {};
  let n = 0;
  for (const c of store.list('children')) {
    if (!c.dob) continue;
    n += vaccineStatus(c, given).filter((v) => v.status === 'due' || v.status === 'overdue').length;
  }
  return n;
}

export function missingDocCount() {
  let n = 0;
  for (const a of store.list('applications')) {
    const s = schemeById(a.schemeId);
    if (!s || a.status === 'approved') continue;
    n += s.documents.filter((d) => !a.docs?.[d]).length;
  }
  return n;
}

export function badgeCounts() {
  return {
    '/mother/vaccines': dueVaccineCount(),
    '/yojana/applications': missingDocCount(),
    '/map': store.get('checkinMissed') || 0,
    '/shield/offline': store.list('smsQueue').filter((m) => m.status === 'queued' || m.status === 'ready').length,
  };
}
