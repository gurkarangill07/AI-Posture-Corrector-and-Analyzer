import type { ReminderItem } from "@/types/app";

export type Deadlines = Map<string, { period: number; at: number }>;

// An edit changes only the edited reminder. Skip missed ticks after sleep
// without drifting the original cadence or producing a burst of alerts.
export function advanceSchedule(previous: Deadlines, items: ReminderItem[], now: number) {
  const deadlines: Deadlines = new Map();
  const due: ReminderItem[] = [];
  for (const item of items) {
    if (!item.enabled) continue;
    const period = item.intervalSeconds * 1000;
    const existing = previous.get(item.id);
    let at = existing?.period === period ? existing.at : now + period;
    if (at <= now) {
      due.push(item);
      at += period * (1 + Math.floor((now - at) / period));
    }
    deadlines.set(item.id, { period, at });
  }
  return { deadlines, due };
}

export function enqueueAlerts(pending: ReminderItem[], due: ReminderItem[]) {
  const queued = new Map(pending.map(item => [item.id, item]));
  for (const item of due) queued.set(item.id, item);
  return Array.from(queued.values());
}
