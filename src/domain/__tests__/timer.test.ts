import { describe, it, expect } from 'vitest';
import {
  startRun,
  pauseRun,
  resumeRun,
  stopRun,
  markSet,
  skipBlock,
  timerState,
  cuesBetween,
  endsAt,
  planLengthSec,
  normalizePlan,
  activeMsAt,
  TIMER_PRESETS,
} from '../timer';

const T0 = 1_000_000;
const s = (n: number) => T0 + n * 1000;

describe('timer engine: computed from timestamps only', () => {
  it('stopwatch counts active time and excludes pauses', () => {
    let r = startRun({ mode: 'stopwatch' }, T0);
    r = pauseRun(r, s(10));
    expect(timerState(r, s(100)).elapsedMs).toBe(10_000);
    expect(timerState(r, s(100)).paused).toBe(true);
    r = resumeRun(r, s(100));
    expect(timerState(r, s(105)).elapsedMs).toBe(15_000);
    expect(timerState(r, s(105)).remainingMs).toBeNull();
  });

  it('recovers after the app was closed: the same saved run gives the right state hours later', () => {
    const saved = JSON.parse(JSON.stringify(startRun({ mode: 'countdown', durationSec: 600, prepSec: 5 }, T0)));
    const st = timerState(saved, s(5 + 300));
    expect(st.phase).toBe('work');
    expect(st.remainingMs).toBe(300_000);
    expect(timerState(saved, s(5 * 3600)).phase).toBe('done');
    expect(timerState(saved, s(5 * 3600)).workMs).toBe(600_000);
  });

  it('countdown with get-ready time', () => {
    const r = startRun({ mode: 'countdown', durationSec: 60, prepSec: 10 }, T0);
    expect(timerState(r, s(3)).phase).toBe('prep');
    expect(timerState(r, s(3)).remainingMs).toBe(7000);
    expect(timerState(r, s(10)).phase).toBe('work');
    expect(timerState(r, s(69)).remainingMs).toBe(1000);
    expect(timerState(r, s(70)).phase).toBe('done');
    expect(planLengthSec(r.plan)).toBe(70);
    expect(endsAt(r, s(20))).toBe(s(70));
  });

  it('intervals: work / rest rounds, no rest after the last round', () => {
    const r = startRun({ mode: 'intervals', workSec: 20, restSec: 10, rounds: 3 }, T0);
    expect(planLengthSec(r.plan)).toBe(20 * 3 + 10 * 2);
    expect(timerState(r, s(0)).phase).toBe('work');
    expect(timerState(r, s(25))).toMatchObject({ phase: 'rest', round: 1, remainingMs: 5000 });
    expect(timerState(r, s(30))).toMatchObject({ phase: 'work', round: 2 });
    expect(timerState(r, s(65))).toMatchObject({ phase: 'work', round: 3 });
    const end = timerState(r, s(80));
    expect(end.phase).toBe('done');
    expect(end.workMs).toBe(60_000);
  });

  it('pausing during intervals freezes the round and the time left', () => {
    let r = startRun({ mode: 'intervals', workSec: 30, restSec: 30, rounds: 2 }, T0);
    r = pauseRun(r, s(10));
    const a = timerState(r, s(500));
    expect(a).toMatchObject({ phase: 'work', round: 1, remainingMs: 20_000, paused: true });
    expect(endsAt(r, s(500))).toBeNull();
    r = resumeRun(r, s(500));
    expect(timerState(r, s(520))).toMatchObject({ phase: 'rest', round: 1 });
  });

  it('sets: work is open until the set is marked done, then rest, then the next set', () => {
    let r = startRun({ mode: 'sets', sets: 3, restSec: 60 }, T0);
    expect(timerState(r, s(40))).toMatchObject({ phase: 'work', round: 1, remainingMs: null });
    r = markSet(r, s(45));
    expect(timerState(r, s(50))).toMatchObject({ phase: 'rest', round: 1, remainingMs: 55_000 });
    expect(markSet(r, s(50))).toBe(r); // cannot mark during rest
    expect(timerState(r, s(110))).toMatchObject({ phase: 'work', round: 2 });
    r = markSet(r, s(140));
    r = skipBlock(r, s(150)); // skip the rest after set 2
    expect(timerState(r, s(150))).toMatchObject({ phase: 'work', round: 3 });
    r = markSet(r, s(180));
    const done = timerState(r, s(181));
    expect(done.phase).toBe('done');
    // set 1: 0-45 s, set 2: 105-140 s, set 3: 150-180 s (skipped rest is not counted as work)
    expect(done.workMs).toBe(45_000 + 35_000 + 30_000);
  });

  it('stopping early freezes the state and closes an open pause', () => {
    let r = startRun({ mode: 'countdown', durationSec: 600 }, T0);
    r = pauseRun(r, s(100));
    r = stopRun(r, s(200));
    const st = timerState(r, s(10_000));
    expect(st.phase).toBe('done');
    expect(st.elapsedMs).toBe(100_000);
    expect(st.workMs).toBe(100_000);
  });

  it('pauses before the start or overlapping are safe', () => {
    let r = startRun({ mode: 'stopwatch' }, T0);
    r = pauseRun(r, T0 - 5000);
    r = resumeRun(r, s(1));
    expect(activeMsAt(r, s(11))).toBe(10_000);
    expect(pauseRun(pauseRun(r, s(12)), s(13)).pauses.length).toBe(2);
  });

  it('sequence: steps of different lengths with rest between (yoga flows)', () => {
    const r = startRun({ mode: 'sequence', steps: [30, 60, 20], restSec: 5, prepSec: 5 }, T0);
    expect(planLengthSec(r.plan)).toBe(5 + 110 + 10);
    expect(timerState(r, s(4))).toMatchObject({ phase: 'prep' });
    expect(timerState(r, s(20))).toMatchObject({ phase: 'work', round: 1, totalRounds: 3, remainingMs: 15_000 });
    expect(timerState(r, s(37))).toMatchObject({ phase: 'rest', round: 1 });
    expect(timerState(r, s(41))).toMatchObject({ phase: 'work', round: 2, remainingMs: 59_000 });
    expect(timerState(r, s(105))).toMatchObject({ phase: 'work', round: 3 });
    const done = timerState(r, s(200));
    expect(done.phase).toBe('done');
    expect(done.workMs).toBe(110_000);
    expect(normalizePlan({ mode: 'sequence', steps: [0, 99999] })).toEqual({ mode: 'sequence', prepSec: 0, restSec: 0, steps: [1, 1800] });
    expect(normalizePlan({ mode: 'sequence' }).steps).toEqual([30]);
  });

  it('normalizes bad plans', () => {
    expect(normalizePlan({ mode: 'intervals', workSec: -5, restSec: 99999, rounds: 0 })).toEqual({ mode: 'intervals', prepSec: 0, workSec: 1, restSec: 3600, rounds: 1 });
    expect(normalizePlan({ mode: 'bogus' as never })).toEqual({ mode: 'stopwatch', prepSec: 0 });
  });
});

describe('timer cues', () => {
  it('gives block starts, a 3-2-1 countdown and done, each once', () => {
    const r = startRun({ mode: 'intervals', workSec: 10, restSec: 5, rounds: 2, prepSec: 5 }, T0);
    const all = cuesBetween(r, -1, 60_000);
    expect(all.map((c) => `${c.kind}${c.secondsLeft ?? ''}@${c.at / 1000}`)).toEqual([
      'countdown3@2',
      'countdown2@3',
      'countdown1@4',
      'work@5',
      'countdown3@12',
      'countdown2@13',
      'countdown1@14',
      'rest@15',
      'countdown3@17',
      'countdown2@18',
      'countdown1@19',
      'work@20',
      'countdown3@27',
      'countdown2@28',
      'countdown1@29',
      'done@30',
    ]);
    // windows that touch do not repeat a cue
    const a = cuesBetween(r, 0, 15_000).length;
    const b = cuesBetween(r, 15_000, 60_000).length;
    expect(a + b).toBe(all.length);
  });
});

describe('presets', () => {
  it('every preset is a valid plan with a translation key', () => {
    for (const p of TIMER_PRESETS) {
      expect(normalizePlan(p.plan)).toEqual(p.plan);
      expect(p.key).toMatch(/^[a-z][A-Za-z0-9]+$/);
    }
  });
});
