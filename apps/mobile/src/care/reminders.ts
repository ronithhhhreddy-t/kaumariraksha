// Puts care reminders on the phone without duplicates: each reminder has a stable id; what is already scheduled
// (id → time) is kept in state, so only new or moved ones are added and ones no longer needed are cancelled.
// Android: WorkManager (works offline, survives restarts). Elsewhere: expo-notifications with the same ids.
import * as Notifications from 'expo-notifications';
import { reminderDiff, type CareReminder } from '@mother/core';
import { getState, update } from '../state/store';
import { careReminderScheduler } from '../../modules/mother-native';
import { log } from '../platform/log';

export async function syncReminders(want: CareReminder[], prefix: string): Promise<{ added: number; cancelled: number; engine: string }> {
  const have = getState().careReminders ?? {};
  const { add, cancel } = reminderDiff(want, have, prefix);
  let engine = 'expo-notifications';
  try {
    if (careReminderScheduler) {
      engine = 'workmanager';
      if (cancel.length) await careReminderScheduler.cancel(cancel);
      if (add.length) await careReminderScheduler.schedule(add.map((r) => ({ id: r.id, title: r.title, body: r.body, at: r.at })));
    } else {
      for (const id of cancel) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
      for (const r of add.slice(0, 40)) await Notifications.scheduleNotificationAsync({ identifier: r.id, content: { title: r.title, body: r.body }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.at) } });
    }
  } catch (e) { log.warn('care', 'reminders', e); throw e; }
  update((s) => {
    const next = { ...(s.careReminders ?? {}) };
    for (const id of cancel) delete next[id];
    for (const r of add) next[r.id] = r.at;
    return { careReminders: next };
  }, { now: true });
  return { added: add.length, cancelled: cancel.length, engine };
}

/** "Remind me tomorrow": one extra reminder 24 h from now for an item (its own id, replaced if pressed again). */
export async function snooze(r: { id: string; title: string; body: string }, hours = 24) {
  const item = { id: `${r.id}:snooze`, title: r.title, body: r.body, at: Date.now() + hours * 3600_000 };
  if (careReminderScheduler) await careReminderScheduler.schedule([item]);
  else await Notifications.scheduleNotificationAsync({ identifier: item.id, content: { title: item.title, body: item.body }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(item.at) } });
  return item.at;
}
