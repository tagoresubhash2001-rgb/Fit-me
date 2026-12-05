import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pause, Play, SkipForward, Square, Check, Volume2, VolumeX } from 'lucide-react';
import { Button, Card, Choice, ProgressRing, Stepper, Tabs, toast } from '../../components/ui';
import {
  cuesBetween,
  normalizePlan,
  timerState,
  TIMER_PRESETS,
  type Cue,
  type TimerMode,
  type TimerPlan,
  type TimerRun,
} from '../../domain/timer';
import { estimateWorkoutKcal, REFERENCE_WEIGHT_KG } from '../../domain/workouts';
import { createRecord } from '../../data/records';
import { useSession } from '../../data/session';
import { useLive } from '../../data/notify';
import { useFormat } from '../../lib/hooks';
import { formatClock } from './session';
import { useTimer } from './timerStore';

const VOICE_KEY = 'fitme_timer_voice';
const readVoice = () => {
  try {
    return localStorage.getItem(VOICE_KEY) !== 'off';
  } catch {
    return true;
  }
};

/** Short beep with Web Audio (no audio files). Silently does nothing where audio is not allowed. */
let audio: AudioContext | null = null;
function beep(freq: number, ms: number) {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.15, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + ms / 1000);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + ms / 1000);
  } catch {
    /* no audio */
  }
}

function useCues(run: TimerRun | undefined, voice: boolean, say: (c: Cue) => string, lang: string) {
  const last = useRef<number | null>(null);
  useEffect(() => {
    last.current = null;
  }, [run?.startedAt]);
  return (activeMs: number) => {
    if (!run) return;
    const prev = last.current;
    last.current = activeMs;
    // First tick after opening (or after the screen was off): no burst of old cues, only the last 1.5 s.
    if (prev === null || activeMs - prev > 1500 || activeMs < prev) return;
    for (const c of cuesBetween(run, prev, activeMs)) {
      if (c.kind === 'countdown') beep(660, 120);
      else beep(c.kind === 'done' ? 990 : 880, 350);
      if ('vibrate' in navigator) navigator.vibrate?.(c.kind === 'countdown' ? 60 : 300);
      if (voice && c.kind !== 'countdown' && 'speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(say(c));
        u.lang = lang;
        window.speechSynthesis.speak(u);
      }
    }
  };
}

/** Interval / countdown / stopwatch / sets timer (Phase 2). State comes from timestamps, so it survives restarts. */
export function TimerPanel({ onDone }: { onDone?: () => void }) {
  const active = useTimer((s) => s.active);
  const restore = useTimer((s) => s.restoreFromCloud);
  useEffect(() => {
    void restore();
  }, [restore]);
  return <div id="timer-panel">{active ? <RunningTimer onDone={onDone} /> : <TimerSetup />}</div>;
}

function TimerSetup() {
  const { t } = useTranslation();
  const start = useTimer((s) => s.start);
  const [picked, setPicked] = useState<string>(TIMER_PRESETS[0].id);
  const [mode, setMode] = useState<TimerMode>('intervals');
  const [custom, setCustom] = useState<TimerPlan>({
    mode: 'intervals',
    prepSec: 10,
    workSec: 30,
    restSec: 15,
    rounds: 8,
    durationSec: 600,
    sets: 4,
  });
  const { n } = useFormat();
  const describe = (p: TimerPlan) => {
    const q = normalizePlan(p);
    if (q.mode === 'countdown') return t('timer.describe.countdown', { min: n(Math.round(q.durationSec! / 60)) });
    if (q.mode === 'intervals')
      return t('timer.describe.intervals', {
        rounds: q.rounds,
        work: formatClock(q.workSec! * 1000),
        rest: formatClock(q.restSec! * 1000),
      });
    if (q.mode === 'sets') return t('timer.describe.sets', { sets: q.sets, rest: formatClock(q.restSec! * 1000) });
    return t('timer.describe.stopwatch');
  };
  const begin = () => {
    // A user tap: browsers allow sound only after one, so the audio context is created here.
    beep(880, 1);
    if (picked === 'custom') {
      const plan = normalizePlan({ ...custom, mode });
      start(plan, { presetId: 'custom', name: t(`timer.modes.${mode}`), category: mode === 'sets' ? 'strength' : 'cardio' });
      return;
    }
    const p = TIMER_PRESETS.find((x) => x.id === picked)!;
    start(p.plan, { presetId: p.id, name: t(`timer.presets.${p.key}`), category: p.category === 'hiit' ? 'hiit' : p.category });
  };
  const num = (k: keyof TimerPlan, label: string, step: number, min: number, max: number) => (
    <Stepper
      id={`timer-${k}`}
      label={label}
      value={(custom[k] as number) ?? ''}
      onChange={(v) => setCustom((c) => ({ ...c, [k]: v === '' ? undefined : v }))}
      step={step}
      min={min}
      max={max}
      decreaseLabel={t('common.decrease')}
      increaseLabel={t('common.increase')}
    />
  );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-small text-muted">{t('timer.intro')}</p>
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t('timer.presetsTitle')}>
        {TIMER_PRESETS.map((p) => (
          <Choice
            key={p.id}
            selected={picked === p.id}
            onSelect={() => setPicked(p.id)}
            title={t(`timer.presets.${p.key}`)}
            description={describe(p.plan)}
          />
        ))}
        <Choice
          selected={picked === 'custom'}
          onSelect={() => setPicked('custom')}
          title={t('timer.custom')}
          description={t('timer.customBody')}
        />
      </div>
      {picked === 'custom' && (
        <Card tone="subtle" padding="sm" className="flex flex-col gap-3">
          <Tabs
            ariaLabel={t('timer.custom')}
            value={mode}
            onChange={setMode}
            items={(['intervals', 'countdown', 'sets', 'stopwatch'] as const).map((m) => ({ id: m, label: t(`timer.modes.${m}`) }))}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {mode === 'intervals' && (
              <>
                {num('workSec', t('timer.fields.workSec'), 5, 5, 3600)}
                {num('restSec', t('timer.fields.restSec'), 5, 0, 3600)}
                {num('rounds', t('timer.fields.rounds'), 1, 1, 100)}
              </>
            )}
            {mode === 'countdown' && num('durationSec', t('timer.fields.durationSec'), 30, 10, 24 * 3600)}
            {mode === 'sets' && (
              <>
                {num('sets', t('timer.fields.sets'), 1, 1, 50)}
                {num('restSec', t('timer.fields.restSec'), 15, 0, 3600)}
              </>
            )}
            {mode !== 'stopwatch' && num('prepSec', t('timer.fields.prepSec'), 5, 0, 60)}
          </div>
          <p className="text-caption text-muted">{describe({ ...custom, mode })}</p>
        </Card>
      )}
      <Button id="timer-start" icon={<Play className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={begin}>
        {t('timer.start')}
      </Button>
    </div>
  );
}

function RunningTimer({ onDone }: { onDone?: () => void }) {
  const { t, i18n } = useTranslation();
  const { n } = useFormat();
  const active = useTimer((s) => s.active)!;
  const { pause, resume, mark, skip, stop, discard } = useTimer.getState();
  const profile = useSession((s) => s.profile);
  const [now, setNow] = useState(Date.now());
  const [voice, setVoice] = useState(readVoice);
  const [saving, setSaving] = useState(false);
  const st = timerState(active.run, now);
  const say = (c: Cue) =>
    c.kind === 'done' ? t('timer.say.done') : c.kind === 'rest' ? t('timer.say.rest') : t('timer.say.work', { round: c.round });
  const cue = useCues(active.run, voice, say, i18n.language);
  const cueRef = useRef(cue);
  cueRef.current = cue;

  useEffect(() => {
    if (st.phase === 'done' || st.paused) return;
    const id = setInterval(() => {
      const t2 = Date.now();
      setNow(t2);
      cueRef.current(timerState(useTimer.getState().active!.run, t2).elapsedMs);
    }, 250);
    return () => clearInterval(id);
  }, [st.phase, st.paused]);

  // Nova Bar and the Android live notification (Pause / Resume / Stop act here too).
  const phaseLabel = t(`timer.phase.${st.phase}`);
  const detail =
    st.totalRounds && st.phase !== 'done' ? `${phaseLabel} · ${t('timer.round', { round: st.round, total: st.totalRounds })}` : phaseLabel;
  useEffect(() => {
    if (st.phase === 'done') {
      useLive.getState().clear('timer');
      return;
    }
    useLive
      .getState()
      .publish(
        { kind: 'timer', title: active.meta.name, elapsedMs: st.elapsedMs, at: Date.now(), paused: st.paused, detail },
        { pause: (at) => pause(at), resume: (at) => resume(at), stop: (at) => stop(at) },
      );
    // Re-publish only when what the notification shows changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.phase, st.paused, st.round, active.meta.name, detail]);

  const toggleVoice = () => {
    setVoice((v) => {
      try {
        localStorage.setItem(VOICE_KEY, v ? 'off' : 'on');
      } catch {
        /* ignore */
      }
      return !v;
    });
  };

  const save = async () => {
    setSaving(true);
    const minutes = Math.max(1, Math.round(st.workMs / 60000));
    await createRecord('workoutLogs', {
      name: active.meta.name,
      durationMin: minutes,
      sets: [],
      category: active.meta.category,
      caloriesEst: estimateWorkoutKcal(active.meta.category, minutes, profile?.weightKg ?? REFERENCE_WEIGHT_KG),
      timer: { presetId: active.meta.presetId, plan: active.run.plan, rounds: st.round, workSec: Math.round(st.workMs / 1000) },
    });
    toast(t('timer.saved', { min: n(minutes) }), 'success');
    discard();
    setSaving(false);
    onDone?.();
  };

  const ringMax = st.remainingMs !== null ? st.remainingMs + st.blockElapsedMs : 1;
  const big =
    st.phase === 'done'
      ? formatClock(st.workMs)
      : st.remainingMs !== null
        ? formatClock(Math.ceil(st.remainingMs / 1000) * 1000)
        : formatClock(st.blockElapsedMs);
  const ringColor = st.phase === 'rest' ? 'stroke-water' : st.phase === 'prep' ? 'stroke-calories' : 'stroke-steps';
  const canSave = st.phase === 'done' && st.workMs >= 30_000;

  return (
    <div className="flex flex-col items-center gap-4" role="timer" aria-live="polite">
      <div className="flex w-full items-center justify-between gap-2">
        <p className="truncate text-body font-semibold text-ink">{active.meta.name}</p>
        <Button
          size="sm"
          variant="ghost"
          onClick={toggleVoice}
          aria-pressed={voice}
          icon={voice ? <Volume2 className="h-4 w-4" strokeWidth={1.75} /> : <VolumeX className="h-4 w-4" strokeWidth={1.75} />}
        >
          {voice ? t('timer.voiceOn') : t('timer.voiceOff')}
        </Button>
      </div>
      <ProgressRing
        value={st.remainingMs !== null ? st.blockElapsedMs : 0}
        max={ringMax}
        size={220}
        stroke={14}
        colorClass={ringColor}
        label={detail}
      >
        <div className="flex flex-col items-center">
          <span id="timer-phase" className="text-small font-semibold text-muted">
            {phaseLabel}
          </span>
          <span id="timer-clock" className="text-display text-ink tabular-nums">
            {big}
          </span>
          {st.totalRounds !== null && st.phase !== 'done' && st.phase !== 'prep' && (
            <span id="timer-round" className="text-caption text-muted">
              {t('timer.round', { round: st.round, total: st.totalRounds })}
            </span>
          )}
        </div>
      </ProgressRing>
      <p className="text-caption text-muted">{t('timer.workTotal', { time: formatClock(st.workMs) })}</p>
      {st.phase === 'done' ? (
        <div className="flex w-full flex-col gap-2">
          <p className="text-small text-ink">{canSave ? t('timer.doneBody', { time: formatClock(st.workMs) }) : t('timer.tooShort')}</p>
          <div className="flex flex-wrap gap-2">
            {canSave && (
              <Button
                id="timer-save"
                loading={saving}
                icon={<Check className="h-[18px] w-[18px]" strokeWidth={1.75} />}
                onClick={() => void save()}
              >
                {t('timer.save')}
              </Button>
            )}
            <Button id="timer-discard" variant="secondary" onClick={discard}>
              {t('timer.discard')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-2">
          {st.paused ? (
            <Button id="timer-resume" icon={<Play className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => resume()}>
              {t('timer.resume')}
            </Button>
          ) : (
            <Button
              id="timer-pause"
              variant="secondary"
              icon={<Pause className="h-[18px] w-[18px]" strokeWidth={1.75} />}
              onClick={() => pause()}
            >
              {t('timer.pause')}
            </Button>
          )}
          {active.run.plan.mode === 'sets' && st.phase === 'work' && !st.paused && (
            <Button id="timer-set-done" icon={<Check className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => mark()}>
              {t('timer.setDone')}
            </Button>
          )}
          {(st.phase === 'rest' || st.phase === 'prep') && !st.paused && (
            <Button
              id="timer-skip"
              variant="ghost"
              icon={<SkipForward className="h-[18px] w-[18px]" strokeWidth={1.75} />}
              onClick={() => skip()}
            >
              {st.phase === 'prep' ? t('timer.skipPrep') : t('timer.skipRest')}
            </Button>
          )}
          <Button id="timer-stop" variant="ghost" icon={<Square className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => stop()}>
            {t('timer.stop')}
          </Button>
        </div>
      )}
      <p className="text-center text-caption text-muted">{t('timer.backgroundNote')}</p>
    </div>
  );
}
