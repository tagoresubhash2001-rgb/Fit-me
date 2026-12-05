import { describe, expect, it } from 'vitest';
import { defaultReminderSettings, inQuietHours, planReminders, reminderId, resolveReminderSettings, zonedInstant } from '../reminders';
import { localDate, localMinutes } from '../dates';

const profile = { wakeMinutes: 6 * 60 + 30, sleepStartMinutes: 22 * 60 + 30, workStartMinutes: 9 * 60, workEndMinutes: 18 * 60, weekStart: 1 as const };
const tz = 'Asia/Kolkata';

describe('smart defaults', () => {
  const s = defaultReminderSettings(profile);
  it('spreads water between wake and sleep', () => {
    expect(s.water.from).toBe(7 * 60);
    expect(s.water.to).toBe(21 * 60 + 30);
    expect(s.water.everyMin).toBe(120);
  });
  it('places meals, workout, bedtime, weigh-in and summary from the profile', () => {
    expect(s.breakfast.time).toBe(7 * 60 + 30);
    expect(s.lunch.time).toBe(13 * 60 + 30); // middle of 9:00-18:00
    expect(s.dinner.time).toBe(19 * 60 + 30); // 3 h before 22:30
    expect(s.workout.time).toBe(19 * 60); // 1 h after work
    expect(s.sleep.minutesBefore).toBe(30);
    expect(s.weighIn.weekday).toBe(1);
    expect(s.summary.time).toBe(21 * 60);
    expect([s.quietStart, s.quietEnd]).toEqual([22 * 60 + 30, 6 * 60 + 30]);
  });
  it('keeps stored choices and fills new fields', () => {
    const r = resolveReminderSettings({ water: { on: false } as never, glassMl: 300 }, profile);
    expect(r.water.on).toBe(false);
    expect(r.water.everyMin).toBe(120);
    expect(r.glassMl).toBe(300);
    expect(r.lunch.on).toBe(true);
  });
});

describe('quiet hours', () => {
  it('wraps around midnight', () => {
    const q = { quietStart: 22 * 60, quietEnd: 7 * 60 };
    expect(inQuietHours(23 * 60, q)).toBe(true);
    expect(inQuietHours(3 * 60, q)).toBe(true);
    expect(inQuietHours(7 * 60, q)).toBe(false);
    expect(inQuietHours(12 * 60, q)).toBe(false);
    expect(inQuietHours(5, { quietStart: 0, quietEnd: 0 })).toBe(false);
  });
});

describe('zonedInstant', () => {
  it('converts local time in a zone to the right instant', () => {
    expect(new Date(zonedInstant('2026-11-29', 9 * 60, 'Asia/Kolkata')).toISOString()).toBe('2026-11-29T03:30:00.000Z');
    expect(new Date(zonedInstant('2026-11-29', 9 * 60, 'America/New_York')).toISOString()).toBe('2026-11-29T14:00:00.000Z');
  });
  it('handles daylight-saving days', () => {
    // US spring forward 8 March 2026; 09:00 is EDT (UTC-4).
    expect(new Date(zonedInstant('2026-03-08', 9 * 60, 'America/New_York')).toISOString()).toBe('2026-03-08T13:00:00.000Z');
    expect(new Date(zonedInstant('2026-10-25', 9 * 60, 'Europe/London')).toISOString()).toBe('2026-10-25T09:00:00.000Z');
  });
});

describe('planReminders', () => {
  const s = defaultReminderSettings(profile);
  const base = { tz, waterTodayMl: 0, waterTargetMl: 2500, sleepStartMinutes: profile.sleepStartMinutes, planned: [] };
  const at = (date: string, m: number) => zonedInstant(date, m, tz);

  it('schedules only future reminders, in order, with stable ids', () => {
    const now = at('2026-11-29', 12 * 60);
    const list = planReminders(s, { ...base, nowMs: now, days: 2 });
    expect(list.every((r) => r.at > now)).toBe(true);
    expect(list.map((r) => r.at)).toEqual([...list.map((r) => r.at)].sort((a, b) => a - b));
    expect(new Set(list.map((r) => r.id)).size).toBe(list.length);
    const again = planReminders(s, { ...base, nowMs: now + 60_000, days: 2 });
    expect(again[0].id).toBe(list[0].id);
    // Today after noon: no breakfast, but lunch at 13:30.
    const today = list.filter((r) => r.date === '2026-11-29').map((r) => r.category);
    expect(today).not.toContain('breakfast');
    expect(today).toContain('lunch');
  });

  it('walk nudge is off by default and skipped today once the step goal is met', () => {
    const now = at('2026-11-29', 0);
    expect(planReminders(s, { ...base, nowMs: now, days: 2 }).some((r) => r.category === 'walk')).toBe(false);
    const on = { ...s, walk: { on: true, time: 17 * 60 } };
    const list = planReminders(on, { ...base, nowMs: now, days: 2, stepsToday: 9000, stepGoal: 8000 });
    expect(list.filter((r) => r.category === 'walk').map((r) => r.date)).toEqual(['2026-11-30']);
    expect(planReminders(on, { ...base, nowMs: now, days: 1, stepsToday: 100, stepGoal: 8000 }).some((r) => r.category === 'walk')).toBe(true);
  });

  it('medicine reminders: one per dose, ring in quiet hours, skip answered doses, follow a snooze, refill once a day', () => {
    const now = at('2026-11-29', 0);
    const med = { id: 'm1', name: 'Metformin', dosage: '1 tablet', frequency: 'daily' as const, times: [480, 1380], startDate: '2026-11-01', food: 'after' as const, reminders: true, stock: 4, perDose: 1 };
    const quiet = { ...s, quietStart: 22 * 60, quietEnd: 7 * 60 };
    const list = planReminders(quiet, { ...base, nowMs: now, days: 1, medications: [med, { ...med, id: 'm2', reminders: false }] });
    const meds = list.filter((r) => r.category === 'medication');
    expect(meds.map((r) => r.minutes)).toEqual([480, 600, 1380]); // 23:00 rings despite quiet hours; 10:00 refill
    expect(new Set(meds.map((r) => r.id)).size).toBe(meds.length);
    expect(meds[0].params).toEqual({ name: 'Metformin', dosage: '1 tablet' });
    const again = planReminders(quiet, { ...base, nowMs: now, days: 1, medications: [med] }).filter((r) => r.category === 'medication');
    expect(again.map((r) => r.id)).toEqual(meds.map((r) => r.id));
    const answered = planReminders(quiet, {
      ...base,
      nowMs: now,
      days: 1,
      medications: [med],
      doses: [{ id: 'm1-2026-11-29-0480', medId: 'm1', date: '2026-11-29', slot: 480, outcome: 'taken' }],
    }).filter((r) => r.category === 'medication');
    expect(answered.map((r) => r.minutes)).toEqual([600, 1380]);
    const snoozeAt = at('2026-11-29', 490);
    const snoozed = planReminders(quiet, {
      ...base,
      nowMs: at('2026-11-29', 481),
      days: 1,
      medications: [med],
      doses: [{ id: 'm1-2026-11-29-0480', medId: 'm1', date: '2026-11-29', slot: 480, outcome: 'snoozed', snoozeUntil: snoozeAt }],
    }).filter((r) => r.category === 'medication');
    expect(snoozed[0].minutes).toBe(490);
    expect(planReminders({ ...quiet, medication: { on: false } }, { ...base, nowMs: now, days: 1, medications: [med] }).some((r) => r.category === 'medication')).toBe(false);
  });

  it('glucose checks at each chosen time; yoga on chosen days; both off by default', () => {
    const now = at('2026-11-29', 0); // Sunday
    expect(planReminders(s, { ...base, nowMs: now, days: 7 }).some((r) => r.category === 'glucose' || r.category === 'yoga')).toBe(false);
    const on = { ...s, glucose: { on: true, times: [420, 1260] }, yoga: { on: true, time: 400, days: [0] } };
    const list = planReminders(on, { ...base, nowMs: now, days: 2 });
    expect(list.filter((r) => r.category === 'glucose').length).toBe(4);
    expect(list.filter((r) => r.category === 'yoga').map((r) => r.date)).toEqual(['2026-11-29']);
  });

  it('never schedules in quiet hours', () => {
    const list = planReminders({ ...s, quietStart: 12 * 60, quietEnd: 15 * 60 }, { ...base, nowMs: at('2026-11-29', 0), days: 3 });
    expect(list.some((r) => r.minutes >= 12 * 60 && r.minutes < 15 * 60)).toBe(false);
  });

  it('stops today\'s water reminders once the target is reached', () => {
    const now = at('2026-11-29', 10 * 60);
    const list = planReminders(s, { ...base, nowMs: now, days: 2, waterTodayMl: 2500 });
    expect(list.some((r) => r.category === 'water' && r.date === '2026-11-29')).toBe(false);
    expect(list.some((r) => r.category === 'water' && r.date === '2026-11-30')).toBe(true);
  });

  it('bedtime is 30 minutes before sleep, weigh-in weekly, workouts on the chosen days', () => {
    const list = planReminders(s, { ...base, nowMs: at('2026-11-29', 0), days: 7 }); // Sunday 29 Nov
    const sleep = list.find((r) => r.category === 'sleep')!;
    expect(sleep.minutes).toBe(22 * 60);
    expect(list.filter((r) => r.category === 'weighIn').map((r) => r.date)).toEqual(['2026-11-30']);
    expect(list.filter((r) => r.category === 'workout').map((r) => r.date)).toEqual(['2026-11-30', '2026-12-02', '2026-12-04']);
  });

  it('uses planned workout and task times, with actions', () => {
    const planned = [
      { id: 'w1', date: '2026-11-30', timeMinutes: 7 * 60, title: 'Run', kind: 'workout', status: 'planned' },
      { id: 't1', date: '2026-11-30', timeMinutes: 15 * 60, title: 'Call doctor', kind: 'task', status: 'planned' },
      { id: 't2', date: '2026-11-30', timeMinutes: 16 * 60, title: 'Done already', kind: 'task', status: 'completed' },
    ];
    const list = planReminders(s, { ...base, nowMs: at('2026-11-29', 23 * 60), days: 2, planned });
    const w = list.filter((r) => r.category === 'workout');
    expect(w).toHaveLength(1);
    expect(w[0].minutes).toBe(7 * 60);
    const p = list.filter((r) => r.category === 'planner');
    expect(p.map((r) => r.extra.scheduleId)).toEqual(['t1']);
    expect(p[0].actions).toBe('planner');
    expect(list.find((r) => r.category === 'water')!.actions).toBe('water');
  });

  it('follows a time-zone change (same local time, new instant)', () => {
    const now = Date.parse('2026-11-29T00:00:00Z');
    const a = planReminders(s, { ...base, nowMs: now, days: 2, tz: 'Asia/Kolkata' }).find((r) => r.category === 'lunch')!;
    const b = planReminders(s, { ...base, nowMs: now, days: 2, tz: 'Europe/London' }).find((r) => r.category === 'lunch')!;
    expect(localMinutes(a.at, 'Asia/Kolkata')).toBe(13 * 60 + 30);
    expect(localMinutes(b.at, 'Europe/London')).toBe(13 * 60 + 30);
    expect(a.at).not.toBe(b.at);
  });

  it('just after midnight, "today" is the new local day', () => {
    const now = at('2026-11-30', 5);
    expect(localDate(now, tz)).toBe('2026-11-30');
    const list = planReminders(s, { ...base, nowMs: now, days: 1 });
    expect(list.every((r) => r.date === '2026-11-30')).toBe(true);
    expect(list.find((r) => r.category === 'breakfast')).toBeTruthy();
  });

  it('master switch off schedules nothing', () => {
    expect(planReminders({ ...s, enabled: false }, { ...base, nowMs: at('2026-11-29', 0) })).toEqual([]);
  });

  it('ids are positive 31-bit integers', () => {
    const id = reminderId('water:2026-11-29:0');
    expect(id).toBeGreaterThan(0);
    expect(id).toBeLessThan(2 ** 31);
  });
});
