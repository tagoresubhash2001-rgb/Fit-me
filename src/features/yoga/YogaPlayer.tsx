import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pause, Play, SkipForward, Square, Check, Volume2, VolumeX } from 'lucide-react';
import { Badge, Button, ProgressRing, toast } from '../../components/ui';
import { blocks, cuesBetween, timerState } from '../../domain/timer';
import { guideCuesBetween, yogaItem, yogaKcal, type YogaStep } from '../../domain/yoga';
import { REFERENCE_WEIGHT_KG } from '../../domain/workouts';
import { createRecord } from '../../data/records';
import { useSession } from '../../data/session';
import { useLive } from '../../data/notify';
import { useFormat } from '../../lib/hooks';
import { formatClock } from '../workouts/session';
import { useTimer, type ActiveTimer } from '../workouts/timerStore';
import { beep, canSpeak, readVoice, speak, writeVoice } from '../workouts/sound';

/** A guided session needs at least this much practice to be saved. */
const MIN_SAVE_MS = 60_000;

/**
 * Guided yoga player (Phase 4): the timer engine's `sequence` mode runs the steps, so the session keeps its place
 * after a reload or app restart. Speaks each pose (and side) when it starts, the breathing cue, and the guidance
 * lines of breathing and meditation practices.
 */
export function YogaPlayer({ onDone }: { onDone?: () => void }) {
  // The session can end (saved or discarded) while a closing sheet still shows this player for a moment.
  const active = useTimer((s) => s.active);
  return active?.meta.yoga ? <Player active={active} onDone={onDone} /> : null;
}

function Player({ active, onDone }: { active: ActiveTimer; onDone?: () => void }) {
  const { t, i18n } = useTranslation();
  const { n } = useFormat();
  const { pause, resume, skip, stop, discard } = useTimer.getState();
  const profile = useSession((s) => s.profile);
  const steps: YogaStep[] = active.meta.yoga?.steps ?? [];
  const [now, setNow] = useState(Date.now());
  const [voice, setVoice] = useState(readVoice);
  const [saving, setSaving] = useState(false);
  const st = timerState(active.run, now);
  const lang = i18n.language;

  const stepName = (s: YogaStep | undefined) =>
    s ? `${t(`yoga.items.${s.item}.name`)}${s.side ? ` · ${t(`yoga.side.${s.side}`)}` : ''}` : '';
  const current = st.phase === 'prep' ? steps[0] : steps[st.round - 1];
  const next = st.phase === 'rest' ? steps[st.round] : st.phase === 'work' ? steps[st.round] : undefined;
  const shown = st.phase === 'rest' ? steps[st.round] : current;

  // Cues: tick with the previous and current active time; never replay a backlog after the screen was off.
  const last = useRef<number | null>(null);
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  useEffect(() => {
    last.current = null;
  }, [active.run.startedAt]);
  useEffect(() => {
    if (st.phase === 'done' || st.paused) return;
    const id = setInterval(() => {
      const t2 = Date.now();
      setNow(t2);
      const run = useTimer.getState().active?.run;
      if (!run) return;
      const ms = timerState(run, t2).elapsedMs;
      const prev = last.current;
      last.current = ms;
      if (prev === null || ms - prev > 1500 || ms < prev) return;
      const bs = blocks(run);
      for (const c of cuesBetween(run, prev, ms)) {
        if (c.kind === 'countdown') {
          // Short Surya Namaskar steps would beep all the time: count down only before longer holds end.
          const b = bs.find((x) => x.end !== null && c.at >= x.start && c.at < x.end);
          if (b && b.end! - b.start >= 15_000) beep(660, 120);
          continue;
        }
        beep(c.kind === 'done' ? 990 : 880, 250);
        if ('vibrate' in navigator) navigator.vibrate?.(200);
        if (!voiceRef.current) continue;
        if (c.kind === 'work') {
          const s = steps[c.round - 1];
          if (s) speak(`${stepName(s)}. ${t(`yoga.items.${s.item}.breath`)}`, lang);
        } else if (c.kind === 'rest') speak(`${t('yoga.rest')}. ${t('yoga.next', { name: stepName(steps[c.round]) })}`, lang);
        else speak(t('yoga.done'), lang);
      }
      if (voiceRef.current)
        for (const g of guideCuesBetween(run, steps, prev, ms)) speak(t(`yoga.items.${steps[g.step].item}.guide.${g.line}`), lang);
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.phase, st.paused]);

  // Nova Bar / live notification.
  const detail = st.phase === 'done' ? t('yoga.done') : st.phase === 'rest' ? t('yoga.rest') : stepName(current);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.phase, st.paused, st.round, detail]);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const minutes = Math.max(1, Math.round(st.workMs / 60000));
      const y = active.meta.yoga!;
      await createRecord('workoutLogs', {
        name: active.meta.name,
        durationMin: minutes,
        sets: [],
        category: 'yoga',
        caloriesEst: yogaKcal({ steps }, st.workMs / 1000, profile?.weightKg ?? REFERENCE_WEIGHT_KG),
        yoga: { kind: y.kind, id: y.id, stepsDone: Math.min(st.round, steps.length), stepsTotal: steps.length, workSec: Math.round(st.workMs / 1000) },
      });
      toast(t('yoga.saved'), 'success');
      discard();
      onDone?.();
    } catch {
      toast(t('errors.saveFailed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const ringMax = st.remainingMs !== null ? st.remainingMs + st.blockElapsedMs : 1;
  const clock = st.phase === 'done' ? formatClock(st.workMs) : formatClock(Math.ceil((st.remainingMs ?? 0) / 1000) * 1000);
  const ringColor = st.phase === 'rest' ? 'stroke-water' : st.phase === 'prep' ? 'stroke-calories' : 'stroke-steps';
  const item = shown ? yogaItem(shown.item) : undefined;
  const canSave = st.phase === 'done' && st.workMs >= MIN_SAVE_MS;

  return (
    <div id="yoga-player" className="flex flex-col items-center gap-4" role="timer" aria-live="polite">
      <div className="flex w-full items-center justify-between gap-2">
        <p className="truncate text-body font-semibold text-ink">{active.meta.name}</p>
        {canSpeak() ? (
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={voice}
            onClick={() =>
              setVoice((v) => {
                writeVoice(!v);
                return !v;
              })
            }
            icon={voice ? <Volume2 className="h-4 w-4" strokeWidth={1.75} /> : <VolumeX className="h-4 w-4" strokeWidth={1.75} />}
          >
            {t('yoga.voice')}
          </Button>
        ) : (
          <span className="text-caption text-muted">{t('yoga.voiceUnavailable')}</span>
        )}
      </div>
      <ProgressRing value={st.remainingMs !== null ? st.blockElapsedMs : 0} max={ringMax} size={200} stroke={12} colorClass={ringColor} label={detail}>
        <div className="flex flex-col items-center px-4 text-center">
          <span id="yoga-phase" className="text-small font-semibold text-muted">
            {st.phase === 'prep' ? t('yoga.getReady') : st.phase === 'rest' ? t('yoga.rest') : st.phase === 'done' ? t('yoga.done') : ''}
          </span>
          <span id="yoga-clock" className="text-display text-ink tabular-nums">
            {clock}
          </span>
          {st.phase !== 'done' && st.totalRounds !== null && (
            <span id="yoga-step" className="text-caption text-muted">
              {t('timer.round', { round: Math.max(1, st.round), total: st.totalRounds })}
            </span>
          )}
        </div>
      </ProgressRing>

      {st.phase !== 'done' && shown && (
        <div className="flex w-full flex-col gap-1.5">
          <p id="yoga-pose" className="text-title text-ink">
            {stepName(shown)}
          </p>
          {item?.sanskrit && <p className="text-small text-muted">{item.sanskrit}</p>}
          {item?.caution && <Badge tone="accent">{t('yoga.safety')}</Badge>}
          <p className="text-small text-ink">{t(`yoga.items.${shown.item}.steps`)}</p>
          <p className="text-small text-muted">
            {t('yoga.breath')}: {t(`yoga.items.${shown.item}.breath`)}
          </p>
          <p className="text-small text-muted">
            {t('yoga.safety')}: {t(`yoga.items.${shown.item}.safety`)}
          </p>
          {st.phase === 'work' && next && (
            <p id="yoga-next" className="text-caption text-muted">
              {t('yoga.next', { name: stepName(next) })}
            </p>
          )}
        </div>
      )}

      {st.phase === 'done' ? (
        <div className="flex w-full flex-col gap-2">
          <p className="text-small text-ink">{canSave ? t('timer.doneBody', { time: formatClock(st.workMs) }) : t('yoga.tooShort')}</p>
          <div className="flex flex-wrap gap-2">
            {canSave && (
              <Button id="yoga-save" loading={saving} icon={<Check className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void save()}>
                {t('yoga.save')}
              </Button>
            )}
            <Button id="yoga-discard" variant="secondary" onClick={discard}>
              {t('yoga.discard')}
            </Button>
          </div>
          {canSave && (
            <p className="text-caption text-muted">
              ~{n(yogaKcal({ steps }, st.workMs / 1000, profile?.weightKg ?? REFERENCE_WEIGHT_KG))} {t('common.kcal')} · {t('provenance.estimated')}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-2">
          {st.paused ? (
            <Button id="yoga-resume" icon={<Play className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => resume()}>
              {t('timer.resume')}
            </Button>
          ) : (
            <Button id="yoga-pause" variant="secondary" icon={<Pause className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => pause()}>
              {t('timer.pause')}
            </Button>
          )}
          {(st.phase === 'rest' || st.phase === 'prep') && !st.paused && (
            <Button id="yoga-skip" variant="ghost" icon={<SkipForward className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => skip()}>
              {st.phase === 'prep' ? t('timer.skipPrep') : t('timer.skipRest')}
            </Button>
          )}
          <Button id="yoga-stop" variant="ghost" icon={<Square className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => stop()}>
            {t('timer.stop')}
          </Button>
        </div>
      )}
      <p className="text-center text-caption text-muted">{t('yoga.disclaimer')}</p>
    </div>
  );
}
