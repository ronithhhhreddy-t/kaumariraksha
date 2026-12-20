// Small counters shown as dots in the menu: missed check-ins on the map and SMS waiting to send.
import * as store from './store.js';

export function badgeCounts() {
  return {
    '/map': store.get('checkinMissed') || 0,
    '/shield/offline': store.list('smsQueue').filter((m) => m.status === 'queued' || m.status === 'ready').length,
  };
}
