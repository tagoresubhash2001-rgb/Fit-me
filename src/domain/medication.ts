import { addDays } from './dates';

/**
 * Medicines (phase 6). FitMe only records what the user's prescriber decided and reminds at the user's own times.
 * It never changes, suggests or calculates a dose and never gives treatment instructions: dosage is free text
 * copied from the prescription and shown back exactly as entered.
 */
export const FOOD_TIMING = ['before', 'with', 'after', 'any'] as const;
export type FoodTiming = (typeof FOOD_TIMING)[number];
export const FREQUENCIES = ['daily', 'days', 'asNeeded'] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export const DOSE_OUTCOMES = ['taken', 'skipped', 'snoozed'] as const;
export type DoseOutcome = (typeof DOSE_OUTCOMES)[number];
export type DoseState = DoseOutcome | 'missed' | 'due' | 'upcoming';

/** A slot is "missed" when nothing was recorded this long after its time. */
export const MISSED_AFTER_MIN = 120;
/** It counts as "due" from this long before its time. */
export const DUE_BEFORE_MIN = 30;
export const SNOOZE_MIN = 10;

export interface Medication {
  id: string;
  name: string;
  strength?: string;
  /** Prescribed dosage exactly as written by the prescriber, e.g. "1 tablet". Never computed. */
  dosage: string;
  frequency: Frequency;
  /** Weekdays (0 = Sunday) when frequency is 'days'. */
  days?: number[];
  /** Local minutes since midnight. Empty for 'asNeeded'. */
  times: number[];
  startDate: string;
  endDate?: string | null;
  food: FoodTiming;
  notes?: string;
  reminders: boolean;
  /** Units left (tablets, ml ...) and units per dose, for the refill reminder. */
  stock?: number | null;
  perDose?: number | null;
  refillAtDays?: number | null;
  status?: string;
}

export interface DoseEvent {
  id: string;
  medId: string;
  date: string;
  /** Scheduled minutes of the slot this event answers. */
  slot: number;
  outcome: DoseOutcome;
  /** For 'snoozed': when to remind again (epoch ms). */
  snoozeUntil?: number | null;
  status?: string;
}

/** Stable id for one scheduled dose: recording twice updates the same document, never duplicates. */
export const doseId = (medId: string, date: string, slot: number) => `${medId}-${date}-${String(slot).padStart(4, '0')}`;

const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

export function activeOn(m: Medication, date: string): boolean {
  if (m.status === 'deleted') return false;
  if (date < m.startDate) return false;
  if (m.endDate && date > m.endDate) return false;
  if (m.frequency === 'asNeeded') return false;
  if (m.frequency === 'days') return (m.days ?? []).includes(weekday(date));
  return true;
}

export interface DoseSlot {
  med: Medication;
  date: string;
  slot: number;
  id: string;
}

/** The day's scheduled doses in time order (duplicate times on one medicine collapse to one). */
export function dosesForDay(meds: Medication[], date: string): DoseSlot[] {
  const out: DoseSlot[] = [];
  for (const m of meds) {
    if (!activeOn(m, date)) continue;
    for (const slot of [...new Set(m.times)].sort((a, b) => a - b)) out.push({ med: m, date, slot, id: doseId(m.id, date, slot) });
  }
  return out.sort((a, b) => a.slot - b.slot || a.med.name.localeCompare(b.med.name));
}

/**
 * State of a slot at `nowMin` minutes into `today`: the recorded outcome wins (a snooze that has run out with
 * nothing else recorded becomes "due" again, then "missed"), otherwise upcoming / due / missed by time.
 */
export function doseState(s: DoseSlot, events: DoseEvent[], today: string, nowMin: number, nowMs = 0): DoseState {
  const e = events.find((x) => x.id === s.id && x.status !== 'deleted');
  if (e && e.outcome !== 'snoozed') return e.outcome;
  if (e?.outcome === 'snoozed' && e.snoozeUntil && nowMs && nowMs < e.snoozeUntil) return 'snoozed';
  if (s.date < today) return 'missed';
  if (s.date > today) return 'upcoming';
  if (nowMin > s.slot + MISSED_AFTER_MIN) return 'missed';
  if (nowMin >= s.slot - DUE_BEFORE_MIN) return 'due';
  return 'upcoming';
}

export interface Adherence {
  scheduled: number;
  taken: number;
  skipped: number;
  missed: number;
  /** taken / scheduled x 100, null when nothing was due yet. */
  pct: number | null;
}

/** Adherence over [from, to], counting only slots already past (or answered) at `now`. */
export function adherence(meds: Medication[], events: DoseEvent[], from: string, to: string, today: string, nowMin: number, nowMs = 0): Adherence {
  let scheduled = 0;
  let taken = 0;
  let skipped = 0;
  let missed = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    for (const s of dosesForDay(meds, d)) {
      const st = doseState(s, events, today, nowMin, nowMs);
      if (st === 'upcoming' || st === 'due' || st === 'snoozed') continue;
      scheduled++;
      if (st === 'taken') taken++;
      else if (st === 'skipped') skipped++;
      else missed++;
    }
  }
  return { scheduled, taken, skipped, missed, pct: scheduled ? Math.round((taken / scheduled) * 100) : null };
}

/** Days of medicine left from stock, or null when stock is not tracked. */
export function daysLeft(m: Medication): number | null {
  if (m.stock == null || !m.perDose || m.perDose <= 0 || m.frequency === 'asNeeded') return null;
  const perDay = m.times.length * m.perDose * (m.frequency === 'days' ? (m.days?.length ?? 0) / 7 : 1);
  if (perDay <= 0) return null;
  return Math.floor(m.stock / perDay);
}

export const needsRefill = (m: Medication) => {
  const left = daysLeft(m);
  return left !== null && left <= (m.refillAtDays ?? 5);
};

/** Cleans a medicine form: trims text, keeps 1-12 distinct valid times, valid weekdays, end after start. */
export function cleanMedication(m: Omit<Medication, 'id'>): Omit<Medication, 'id'> | null {
  const name = m.name.trim().slice(0, 80);
  const dosage = m.dosage.trim().slice(0, 80);
  if (!name || !dosage) return null;
  const times = m.frequency === 'asNeeded' ? [] : [...new Set(m.times.filter((x) => Number.isInteger(x) && x >= 0 && x < 1440))].sort((a, b) => a - b).slice(0, 12);
  if (m.frequency !== 'asNeeded' && !times.length) return null;
  const days = m.frequency === 'days' ? [...new Set((m.days ?? []).filter((d) => d >= 0 && d <= 6))].sort() : undefined;
  if (m.frequency === 'days' && !days?.length) return null;
  const endDate = m.endDate && m.endDate >= m.startDate ? m.endDate : null;
  const num = (v: number | null | undefined, max: number) => (v == null || !Number.isFinite(v) || v < 0 ? null : Math.min(max, v));
  const out = {
    name,
    strength: m.strength?.trim().slice(0, 40) || undefined,
    dosage,
    frequency: m.frequency,
    ...(days ? { days } : {}),
    times,
    startDate: m.startDate,
    endDate,
    food: FOOD_TIMING.includes(m.food) ? m.food : 'any',
    notes: m.notes?.trim().slice(0, 500) || undefined,
    reminders: !!m.reminders,
    stock: num(m.stock, 10000),
    perDose: num(m.perDose, 100),
    refillAtDays: num(m.refillAtDays, 60) ?? 5,
  };
  // Firestore rejects undefined values: drop empty optional fields.
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as Omit<Medication, 'id'>;
}
