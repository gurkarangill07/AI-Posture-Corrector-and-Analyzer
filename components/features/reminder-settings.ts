import type { ReminderItem } from "@/types/app";
import { defaultReminders } from "@/lib/data/mock-data";

export type IntervalOption = { label: string; seconds: number };
export type ReminderSettings = {
  reminders: ReminderItem[];
  intervals: IntervalOption[];
};

export function reminderKey(email: string) {
  return "sauron:reminders:v1:" + email.trim().toLowerCase();
}

export function isInterval(seconds: number) {
  return Number.isSafeInteger(seconds) && seconds >= 10 && seconds <= 2_147_483;
}

export function readSettings(raw: string | null): ReminderSettings {
  const defaults = { reminders: defaultReminders, intervals: [] };
  if (!raw) return defaults;
  try {
    const { reminders, intervals } = JSON.parse(raw) as ReminderSettings;
    const ids = new Set<string>();
    if (!Array.isArray(reminders) || !Array.isArray(intervals)) return defaults;
    for (const item of reminders) {
      if (typeof item.id !== "string" || !item.id || ids.has(item.id) ||
          typeof item.label !== "string" || !item.label.trim() ||
          typeof item.enabled !== "boolean" || !isInterval(item.intervalSeconds)) return defaults;
      ids.add(item.id);
    }
    if (intervals.some(option => typeof option.label !== "string" || !isInterval(option.seconds))) return defaults;
    return { reminders, intervals };
  } catch {
    return defaults;
  }
}
