/**
 * Planner rules (PRD module 8). Repeating items are stored as one record per day (shared seriesId), so each day can be
 * completed, skipped or moved on its own. Missed items are only suggested for rescheduling: nothing moves until the
 * user approves (CLAUDE.md rule 6 spirit, PRD module 8).
 */
import { addDays, weekday } from './dates';
import type { ScheduleRepeat } from './models';

export const MAX_OCCURRENCES = 60;

/** Days a new item lands on: the start day, then by the repeat rule up to `until` (inclusive), at most 60. */
export function occurrences(start: string, repeat: ScheduleRepeat, until: string | null): string[] {
  if (repeat === 'none' || !until || until < start) return [start];
  const out: string[] = [];
  for (let d = start; d <= until && out.length < MAX_OCCURRENCES; d = addDays(d, 1)) {
    const wd = weekday(d);
    if (repeat === 'daily' || (repeat === 'weekdays' && wd >= 1 && wd <= 5) || (repeat === 'weekly' && wd === weekday(start))) out.push(d);
  }
  return out.length ? out : [start];
}

export interface PlannedLike {
  id: string;
  date: string;
  status: string;
  timeMinutes?: number | null;
}

/** Planned items whose day has passed (or whose time today has passed by more than 2 hours) and were not done. */
export function missedItems<T extends PlannedLike>(items: T[], today: string, nowMinutes: number): T[] {
  return items
    .filter((i) => i.status === 'planned' && (i.date < today || (i.date === today && i.timeMinutes != null && i.timeMinutes + 120 < nowMinutes)))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.timeMinutes ?? 0) - (b.timeMinutes ?? 0));
}

/** A suggested new day for a missed item: today if its time is still ahead, otherwise tomorrow. */
export function suggestDay(item: PlannedLike, today: string, nowMinutes: number): string {
  return item.timeMinutes == null || item.timeMinutes > nowMinutes ? today : addDays(today, 1);
}
