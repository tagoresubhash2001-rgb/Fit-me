import { describe, it, expect } from 'vitest';
import { toMgdl, fromMgdl, displayGlucose, glucoseBand, glucoseStats, cleanTargets, dailyAverages, glucoseCsv, emergencyNumber, isUrgent, validMgdl } from '../glucose';
import { dosesForDay, doseState, adherence, daysLeft, needsRefill, cleanMedication, doseId, type Medication, type DoseEvent } from '../medication';

describe('glucose units', () => {
  it('converts mmol/L and mg/dL both ways', () => {
    expect(Math.round(toMgdl(5.5, 'mmol'))).toBe(99);
    expect(displayGlucose(99, 'mmol')).toBe(5.5);
    expect(displayGlucose(180, 'mmol')).toBe(10);
    expect(fromMgdl(100, 'mgdl')).toBe(100);
    expect(displayGlucose(99.6, 'mgdl')).toBe(100);
  });
  it('accepts only plausible readings', () => {
    expect(validMgdl(5)).toBe(false);
    expect(validMgdl(110)).toBe(true);
    expect(validMgdl(1500)).toBe(false);
  });
});

describe('glucose bands', () => {
  const targets = cleanTargets({ fasting: { low: 80, high: 130 }, afterMeal: { low: 90, high: 180 }, random: { low: 200, high: 100 } });
  it('drops invalid targets', () => {
    expect(targets.random).toBeUndefined();
    expect(targets.fasting).toEqual({ low: 80, high: 130 });
  });
  it('always flags urgent and low readings, even without targets', () => {
    expect(glucoseBand(50, 'random', undefined)).toBe('veryLow');
    expect(glucoseBand(65, 'random', undefined)).toBe('low');
    expect(glucoseBand(320, 'random', undefined)).toBe('veryHigh');
    expect(glucoseBand(150, 'random', undefined)).toBe('noTarget');
    expect(isUrgent('veryLow') && isUrgent('veryHigh') && !isUrgent('high')).toBe(true);
  });
  it('uses the user targets for the reading context', () => {
    expect(glucoseBand(120, 'fasting', targets)).toBe('inRange');
    expect(glucoseBand(140, 'fasting', targets)).toBe('high');
    expect(glucoseBand(140, 'afterMeal', targets)).toBe('inRange');
    expect(glucoseBand(75, 'fasting', targets)).toBe('low');
  });
  it('summarises readings', () => {
    const rows = [
      { date: '2026-12-01', minutes: 420, mgdl: 100, context: 'fasting' as const },
      { date: '2026-12-01', minutes: 600, mgdl: 200, context: 'afterMeal' as const },
      { date: '2026-12-02', minutes: 420, mgdl: 60, context: 'fasting' as const },
      { date: '2026-12-02', minutes: 900, mgdl: 150, context: 'random' as const },
    ];
    expect(glucoseStats(rows, targets)).toEqual({ count: 4, average: 128, min: 60, max: 200, inRangePct: 33, lowCount: 1, highCount: 1 });
    expect(glucoseStats([], targets).average).toBeNull();
    expect(dailyAverages(rows)).toEqual([{ date: '2026-12-01', avg: 150 }, { date: '2026-12-02', avg: 105 }]);
  });
  it('exports CSV in the chosen unit with escaping', () => {
    const csv = glucoseCsv([{ date: '2026-12-01', minutes: 425, mgdl: 99, context: 'fasting', source: 'manual', notes: 'after walk, "light"' }], 'mmol', {
      header: ['Date', 'Time', 'Value', 'Unit', 'Context', 'Source', 'Notes'],
      context: (c) => c,
      source: (s) => s,
    });
    expect(csv).toBe('Date,Time,Value,Unit,Context,Source,Notes\n2026-12-01,07:05,5.5,mmol/L,fasting,manual,"after walk, ""light"""\n');
  });
  it('knows the emergency number', () => {
    expect(emergencyNumber('IN')).toBe('112');
    expect(emergencyNumber('US')).toBe('911');
    expect(emergencyNumber('GB')).toBe('999');
  });
});

describe('medication schedule', () => {
  const base: Medication = { id: 'm1', name: 'Metformin', dosage: '1 tablet', frequency: 'daily', times: [480, 1200], startDate: '2026-12-01', food: 'after', reminders: true, stock: 20, perDose: 1 };
  const weekly: Medication = { ...base, id: 'm2', name: 'Vitamin D', frequency: 'days', days: [0], times: [540] };
  it('lists the day doses in time order with stable ids', () => {
    const d = dosesForDay([base, weekly], '2026-12-06'); // a Sunday
    expect(d.map((x) => [x.med.id, x.slot])).toEqual([['m1', 480], ['m2', 540], ['m1', 1200]]);
    expect(d[0].id).toBe(doseId('m1', '2026-12-06', 480));
    expect(dosesForDay([weekly], '2026-12-07')).toEqual([]);
    expect(dosesForDay([base], '2026-11-30')).toEqual([]);
    expect(dosesForDay([{ ...base, endDate: '2026-12-02' }], '2026-12-03')).toEqual([]);
  });
  it('works out taken, skipped, due, missed and snoozed', () => {
    const [am, pm] = dosesForDay([base], '2026-12-02');
    const ev: DoseEvent[] = [{ id: am.id, medId: 'm1', date: '2026-12-02', slot: 480, outcome: 'taken' }];
    expect(doseState(am, ev, '2026-12-02', 500)).toBe('taken');
    expect(doseState(pm, ev, '2026-12-02', 600)).toBe('upcoming');
    expect(doseState(pm, ev, '2026-12-02', 1180)).toBe('due');
    expect(doseState(pm, ev, '2026-12-02', 1330)).toBe('missed');
    const sn: DoseEvent[] = [{ id: pm.id, medId: 'm1', date: '2026-12-02', slot: 1200, outcome: 'snoozed', snoozeUntil: 2000 }];
    expect(doseState(pm, sn, '2026-12-02', 1205, 1000)).toBe('snoozed');
    expect(doseState(pm, sn, '2026-12-02', 1215, 3000)).toBe('due');
    expect(doseState(pm, [], '2026-12-03', 0)).toBe('missed');
  });
  it('adherence counts only doses already due', () => {
    const days = ['2026-12-01', '2026-12-02'];
    const ev: DoseEvent[] = [
      { id: doseId('m1', days[0], 480), medId: 'm1', date: days[0], slot: 480, outcome: 'taken' },
      { id: doseId('m1', days[0], 1200), medId: 'm1', date: days[0], slot: 1200, outcome: 'skipped' },
      { id: doseId('m1', days[1], 480), medId: 'm1', date: days[1], slot: 480, outcome: 'taken' },
    ];
    expect(adherence([base], ev, days[0], days[1], days[1], 600)).toEqual({ scheduled: 3, taken: 2, skipped: 1, missed: 0, pct: 67 });
    expect(adherence([base], [], days[0], days[0], days[0], 0).pct).toBeNull();
  });
  it('refill days from stock', () => {
    expect(daysLeft(base)).toBe(10);
    expect(needsRefill(base)).toBe(false);
    expect(needsRefill({ ...base, stock: 8 })).toBe(true);
    expect(daysLeft(weekly)).toBe(140);
    expect(daysLeft({ ...base, stock: null })).toBeNull();
  });
  it('cleans the form and never invents a dose', () => {
    const c = cleanMedication({ ...base, name: '  Metformin ', times: [1200, 480, 480, 2000], strength: ' ', notes: '' })!;
    expect(c.name).toBe('Metformin');
    expect(c.dosage).toBe('1 tablet');
    expect(c.times).toEqual([480, 1200]);
    expect('strength' in c).toBe(false);
    expect(cleanMedication({ ...base, dosage: '  ' })).toBeNull();
    expect(cleanMedication({ ...base, times: [] })).toBeNull();
    expect(cleanMedication({ ...base, frequency: 'asNeeded', times: [] })!.times).toEqual([]);
  });
});
