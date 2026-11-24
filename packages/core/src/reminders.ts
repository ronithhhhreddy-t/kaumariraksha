// Vaccine reminder schedule as local notifications: 2 days before, on the day, and overdue for up to 15 days.
import { VACCINE_VISITS, visitDue } from './data/health.js';

export interface Child { id: string; name: string; dob: string }
export interface ReminderPlan { id: string; childId: string; visitId: string; at: number; kind: 'before' | 'day' | 'overdue'; title: string; body: string }

const DAY = 86400_000;

/** All reminder notifications to schedule from `now` for one child (skips given doses). */
export function vaccineReminders(child: Child, given: Record<string, boolean> = {}, now: number = Date.now(), hour = 9): ReminderPlan[] {
  const out: ReminderPlan[] = [];
  for (const v of VACCINE_VISITS as { id: string; label: { en: string } }[]) {
    if (given[`${child.id}:${v.id}`]) continue;
    const due: Date = visitDue(child, v);
    const at9 = (d: Date) => { const x = new Date(d); x.setHours(hour, 0, 0, 0); return x.getTime(); };
    const dueAt = at9(due);
    const push = (at: number, kind: ReminderPlan['kind'], when: string) => {
      if (at > now) out.push({ id: `${child.id}:${v.id}:${kind}:${at}`, childId: child.id, visitId: v.id, at, kind, title: 'MOTHER:001', body: `${child.name}: ${v.label.en} vaccines ${when}` });
    };
    push(dueAt - 2 * DAY, 'before', 'in 2 days');
    push(dueAt, 'day', 'today');
    for (const d of [3, 7, 15]) push(dueAt + d * DAY, 'overdue', `${d} days late — visit the PHC / Anganwadi`);
  }
  return out.sort((a, b) => a.at - b.at);
}
