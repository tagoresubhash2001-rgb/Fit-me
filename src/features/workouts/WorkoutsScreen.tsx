import { useFeatures } from '../../data/appConfig';
import { RouteTracker, hasSavedRoute } from './RouteTracker';
import { TimerPanel } from './TimerPanel';
import { useTimer } from './timerStore';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { Bot, Check, ClipboardList, Dumbbell, Flower2, Lock, MapPin, Pause, Play, Plus, Search, Timer, Trash2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  IconButton,
  Input,
  Sheet,
  Skeleton,
  Stepper,
  SwipeRow,
  Tabs,
  Badge,
  PlanBadge,
  ListDetail,
  cn,
  toast,
  ProvenanceTag,
} from '../../components/ui';
import { db } from '../../lib/firebase';
import { useMediaQuery } from '../../lib/breakpoints';
import { useCanUse, useSession } from '../../data/session';
import { useAllRecords } from '../../data/useRecords';
import { createRecord, softDelete, restore, updateRecord } from '../../data/records';
import { useFormat, useToday } from '../../lib/hooks';
import { normalize } from '../../domain/nutrition';
import { estimateKcalByMet, REFERENCE_WEIGHT_KG } from '../../domain/workouts';
import { personalBests, newBests, type PbLog, type PersonalBest } from '../../domain/personalBests';
import type { WorkoutLog } from '../../domain/models';
import { useWorkoutSession, elapsedMs, formatClock } from './session';

export interface Exercise {
  id: string;
  name: string;
  names?: Record<string, string>;
  category: string;
  muscles: string[];
  equipment: string;
  level: string;
  instructions: string;
  instructionsI18n?: Record<string, string>;
  trackBy: 'reps' | 'time';
  /** Typical effort (Compendium of Physical Activities); used for calorie ESTIMATES only. */
  met?: number;
  /** Other names people search for (English and regional, e.g. "dand", "baithak"). */
  aliases?: string[];
  searchTerms?: string[];
  /** Staff can hide an exercise (never deleted). */
  status?: 'active' | 'hidden';
}

let cache: Exercise[] | null = null;
function useExercises() {
  const [state, setState] = useState<{ rows: Exercise[]; loading: boolean; error: boolean }>({
    rows: cache ?? [],
    loading: !cache,
    error: false,
  });
  useEffect(() => {
    if (cache) return;
    getDocs(query(collection(db(), 'exercises'), limit(500)))
      .then((s) => {
        cache = s.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Exercise, 'id'>) }))
          .filter((e) => e.status !== 'hidden')
          .sort((a, b) => a.name.localeCompare(b.name));
        setState({ rows: cache, loading: false, error: false });
      })
      .catch(() => setState({ rows: [], loading: false, error: true }));
  }, []);
  return state;
}

const CATEGORIES = ['all', 'strength', 'bodyweight', 'cardio', 'hiit', 'indian', 'sports', 'walking', 'running', 'cycling', 'yoga', 'stretching'];

export default function WorkoutsScreen() {
  const features = useFeatures();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'session' | 'library' | 'history'>('session');
  // A route saved before the app closed opens again at once (RouteTracker restores it, paused).
  const [routeOpen, setRouteOpen] = useState(hasSavedRoute);
  const timerRunning = useTimer((s) => !!s.active);
  // ?timer=<preset id> (from a fitness plan) opens the timer with that preset picked.
  const [params] = useSearchParams();
  const presetParam = params.get('timer') ?? undefined;
  const [timerOpen, setTimerOpen] = useState(timerRunning || !!presetParam);
  const active = useWorkoutSession((s) => s.active);
  // From 1024 px the active workout panel stays beside the library or history (master-detail).
  const split = useMediaQuery('(min-width: 1024px)');
  const shown = split && tab === 'session' ? 'library' : tab;
  const tabs = [
    ...(split ? [] : [{ id: 'session' as const, label: active ? t('workouts.inProgress') : t('workouts.start') }]),
    { id: 'library' as const, label: t('workouts.library') },
    { id: 'history' as const, label: t('workouts.history') },
  ];
  return (
    <div className="stagger flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-display text-ink">{t('workouts.title')}</h1>
        <div className="flex flex-wrap gap-2">
          <Button id="open-yoga" variant="secondary" icon={<Flower2 className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => navigate('/yoga')}>
            {t('yoga.open')}
          </Button>
          <Button id="open-fitness-plan" variant="secondary" icon={<ClipboardList className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => navigate('/planner/create?tab=fitness')}>
            {t('planBuilder.fitnessShort')}
          </Button>
          <Button
            id="open-timer"
            variant="secondary"
            icon={<Timer className="h-[18px] w-[18px]" strokeWidth={1.75} />}
            onClick={() => setTimerOpen(true)}
          >
            {timerRunning ? t('workouts.inProgress') : t('timer.open')}
          </Button>
          {features.routeTracking && (
            <Button
              id="open-route"
              variant="secondary"
              icon={<MapPin className="h-[18px] w-[18px]" strokeWidth={1.75} />}
              onClick={() => setRouteOpen(true)}
            >
              {t('route.track')}
            </Button>
          )}
        </div>
      </div>
      <Sheet open={timerOpen} onClose={() => setTimerOpen(false)} closeLabel={t('common.close')} title={t('timer.title')}>
        {timerOpen && <TimerPanel preset={presetParam} onDone={() => setTimerOpen(false)} />}
      </Sheet>
      <Sheet open={routeOpen} onClose={() => setRouteOpen(false)} closeLabel={t('common.close')} title={t('route.title')}>
        {routeOpen && <RouteTracker onDone={() => setRouteOpen(false)} />}
      </Sheet>
      <ListDetail
        detailLabel={active ? t('workouts.inProgress') : t('workouts.start')}
        list={
          <div className="flex flex-col gap-4">
            <Tabs ariaLabel={t('workouts.title')} value={shown} onChange={setTab} items={tabs} className="lg:max-w-md" />
            {shown === 'session' && <SessionPanel />}
            {shown === 'library' && <LibraryPanel />}
            {shown === 'history' && <HistoryPanel />}
          </div>
        }
        detail={
          split ? (
            <div id="workout-panel" className="flex flex-col gap-4 overflow-y-auto pb-1">
              <SessionPanel />
            </div>
          ) : undefined
        }
      />
    </div>
  );
}

function ExercisePicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (e: Exercise) => void }) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} closeLabel={t('common.close')} title={t('workouts.addExercise')}>
      <ExerciseList
        onPick={(e) => {
          onPick(e);
          onClose();
        }}
      />
    </Sheet>
  );
}

function ExerciseList({ onPick, grid }: { onPick?: (e: Exercise) => void; grid?: boolean }) {
  const { t, i18n } = useTranslation();
  const { rows, loading, error } = useExercises();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [detail, setDetail] = useState<Exercise | null>(null);
  const list = useMemo(() => {
    const nq = normalize(q);
    return rows.filter(
      (e) => (cat === 'all' || e.category === cat) && (!nq ||
          normalize([e.name, ...Object.values(e.names ?? {}), ...(e.aliases ?? []), ...(e.searchTerms ?? [])].join(' ')).includes(nq)),
    );
  }, [rows, q, cat]);
  if (loading) return <Skeleton className="h-40" />;
  if (error) return <p className="text-small text-danger-text">{t('errors.loadFailed')}</p>;
  if (!rows.length) return <EmptyState title={t('workouts.libraryEmpty')} />;
  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search
          className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted"
          strokeWidth={1.75}
        />
        <input
          type="search"
          aria-label={t('workouts.searchExercises')}
          placeholder={t('workouts.searchExercises')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-12 w-full rounded-input border border-line bg-surface ps-11 pe-3 text-body text-ink placeholder:text-muted focus:border-primary focus:outline-none"
        />
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cat === c}
            onClick={() => setCat(c)}
            className={`h-9 shrink-0 rounded-full border px-3 text-small ${cat === c ? 'border-primary bg-primary-subtle text-primary-text' : 'border-line text-muted'}`}
          >
            {c === 'all' ? t('workouts.all') : t(`workoutCategory.${c}`, { defaultValue: c })}
          </button>
        ))}
      </div>
      <ul
        className={cn(
          'list-lazy flex flex-col divide-y divide-line',
          grid && 'md:grid md:grid-cols-2 md:gap-3 md:divide-y-0 xl:grid-cols-3',
        )}
      >
        {list.map((e) => (
          <li
            key={e.id}
            className={cn(
              'flex items-center gap-2 py-2.5',
              grid && 'md:rounded-input md:border md:border-line md:px-3 md:transition-colors md:hover:bg-raised',
            )}
          >
            <button type="button" className="min-w-0 flex-1 text-start" onClick={() => setDetail(e)}>
              <span className="block truncate text-body text-ink">{e.names?.[i18n.language] ?? e.name}</span>
              <span className="block truncate text-caption text-muted">
                {t(`workoutCategory.${e.category}`, { defaultValue: e.category })} · {e.muscles.join(', ')}
              </span>
            </button>
            {onPick && (
              <IconButton label={t('workouts.addExercise')} onClick={() => onPick(e)}>
                <Plus className="h-5 w-5 text-primary-text" strokeWidth={1.75} />
              </IconButton>
            )}
          </li>
        ))}
      </ul>
      <Sheet
        open={!!detail}
        onClose={() => setDetail(null)}
        closeLabel={t('common.close')}
        title={detail ? (detail.names?.[i18n.language] ?? detail.name) : ''}
      >
        {detail && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="primary">{t(`workoutCategory.${detail.category}`, { defaultValue: detail.category })}</Badge>
              <Badge>{t(`experience.${detail.level}`, { defaultValue: detail.level })}</Badge>
              <Badge>{t(`equipment.${detail.equipment}`, { defaultValue: detail.equipment })}</Badge>
            </div>
            {!!detail.aliases?.length && (
              <p className="text-small text-muted" id="exercise-aliases">
                {t('workouts.otherNames')}: {detail.aliases.join(', ')}
              </p>
            )}
            <PersonalBestsView exerciseId={detail.id} />
            <p className="text-small font-medium text-ink">{t('workouts.muscles')}</p>
            <p className="text-small text-muted">{detail.muscles.join(', ')}</p>
            <p className="text-small font-medium text-ink">{t('workouts.howTo')}</p>
            <p className="text-body text-ink">{detail.instructionsI18n?.[i18n.language] ?? detail.instructions}</p>
            {onPick && (
              <Button
                onClick={() => {
                  onPick(detail);
                  setDetail(null);
                }}
              >
                {t('workouts.addExercise')}
              </Button>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}

function PersonalBestsView({ exerciseId }: { exerciseId: string }) {
  const { t } = useTranslation();
  const { n } = useFormat();
  const logs = useAllRecords<PbLog>('workoutLogs', 200);
  const pb: PersonalBest | undefined = useMemo(() => personalBests(logs.rows)[exerciseId], [logs.rows, exerciseId]);
  if (logs.loading) return null;
  const rows = [
    pb?.maxWeightKg !== undefined && [t('workouts.pb.maxWeight'), `${n(pb.maxWeightKg, 1)} ${t('units.kg')}`],
    pb?.bestE1rmKg !== undefined && [t('workouts.pb.e1rm'), `~${n(pb.bestE1rmKg, 1)} ${t('units.kg')}`],
    pb?.maxReps !== undefined && [t('workouts.pb.maxReps'), n(pb.maxReps)],
    pb?.maxSeconds !== undefined && [t('workouts.pb.maxTime'), formatClock(pb.maxSeconds * 1000)],
  ].filter(Boolean) as Array<[string, string]>;
  return (
    <div id="exercise-bests" className="rounded-input bg-raised px-3 py-2">
      <p className="text-small font-medium text-ink">{t('workouts.pb.title')}</p>
      {rows.length ? (
        <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">
          {rows.map(([k, v]) => (
            <React.Fragment key={k}>
              <dt className="text-caption text-muted">{k}</dt>
              <dd className="text-small text-ink tabular-nums">{v}</dd>
            </React.Fragment>
          ))}
        </dl>
      ) : (
        <p className="text-caption text-muted">{t('workouts.pb.none')}</p>
      )}
      {pb?.bestE1rmKg !== undefined && <p className="mt-1 text-caption text-muted">{t('workouts.pb.e1rmNote')}</p>}
    </div>
  );
}

function LibraryPanel() {
  return (
    <Card>
      <ExerciseList grid />
    </Card>
  );
}

function RestTimer() {
  const { t } = useTranslation();
  const restEndsAt = useWorkoutSession((s) => s.restEndsAt);
  const clearRest = useWorkoutSession((s) => s.clearRest);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!restEndsAt) return;
    const id = setInterval(() => {
      tick((x) => x + 1);
      if (Date.now() >= restEndsAt) {
        clearRest();
        if ('vibrate' in navigator) navigator.vibrate?.(200);
      }
    }, 500);
    return () => clearInterval(id);
  }, [restEndsAt, clearRest]);
  if (!restEndsAt) return null;
  return (
    <div role="timer" className="flex items-center justify-between rounded-input bg-sage px-4 py-3">
      <span className="flex items-center gap-2 text-small text-ink">
        <Timer className="h-4 w-4" strokeWidth={1.75} />
        {t('workouts.rest')}
      </span>
      <span className="text-title text-ink tabular-nums">{formatClock(Math.max(0, restEndsAt - Date.now()))}</span>
      <Button size="sm" variant="ghost" onClick={clearRest}>
        {t('common.done')}
      </Button>
    </div>
  );
}

function SessionPanel() {
  const { t, i18n } = useTranslation();
  const { n } = useFormat();
  const profile = useSession((s) => s.profile)!;
  const plan = useSession((s) => s.plan);
  const canGenerate = useCanUse('workoutGenerator');
  const s = useWorkoutSession();
  const navigate = useNavigate();
  const [picker, setPicker] = useState(false);
  const [name, setName] = useState('');
  const history = useAllRecords<PbLog>('workoutLogs', 200);
  const bests = useMemo(() => personalBests(history.rows), [history.rows]);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!s.active) return;
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [s.active]);

  if (!s.active) {
    return (
      <>
        <Card className="flex flex-col gap-3">
          <Input
            label={t('workouts.workoutName')}
            value={name}
            placeholder={t('workouts.title')}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            icon={<Play className="h-[18px] w-[18px]" strokeWidth={1.75} />}
            onClick={() => s.start(name.trim() || t('workouts.title'))}
          >
            {t('workouts.start')}
          </Button>
        </Card>
        <Card
          data-plan-ui
          onPress={() => navigate(canGenerate ? '/ai' : '/plans?highlight=pro')}
          pressLabel={t('workouts.generator')}
          className="flex items-center gap-3"
          id="workout-generator"
        >
          {canGenerate ? (
            <Bot className="h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} />
          ) : (
            <Lock className="h-5 w-5 shrink-0 text-muted" strokeWidth={1.75} />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium text-ink">{t('workouts.generator')}</p>
            <p className="text-small text-muted">{canGenerate ? t('workouts.generatorBody') : t('workouts.generatorLocked')}</p>
          </div>
          {plan !== 'pro' && <PlanBadge plan="pro" label={t('plans.pro')} ariaLabel={t('plans.seePlans')} />}
        </Card>
        <p className="text-center text-caption text-muted">{t('workouts.trainers')}</p>
      </>
    );
  }

  const a = s.active;
  const minutes = elapsedMs(a) / 60000;
  const parts = a.exercises.map((e) => ({ met: e.met, category: e.category, sets: e.sets.filter((x) => x.done).length }));
  const kcal = estimateKcalByMet(parts, minutes, profile.weightKg ?? REFERENCE_WEIGHT_KG);

  const finish = async () => {
    const sets = a.exercises.flatMap((e) =>
      e.sets.filter((x) => x.done).map(({ reps, weightKg, seconds }) => ({ exerciseId: e.exerciseId, reps, weightKg, seconds })),
    );
    if (!a.exercises.length) {
      toast(t('workouts.noExercises'), 'error');
      return;
    }
    await createRecord('workoutLogs', {
      name: a.name,
      durationMin: Math.round(minutes * 10) / 10,
      sets,
      caloriesEst: kcal,
      exercises: a.exercises.map((e) => ({ exerciseId: e.exerciseId, name: e.name, category: e.category })),
    });
    s.end();
    toast(t('workouts.saved'));
    // New personal records compared with the user's earlier saved workouts (nothing is celebrated on a first try).
    const beaten = newBests(bests, sets);
    if (beaten.length) {
      const names = [...new Set(beaten.map((b) => a.exercises.find((e) => e.exerciseId === b.exerciseId)?.name ?? b.exerciseId))];
      toast(t('workouts.newBest', { names: names.join(', ') }), 'success');
    }
  };

  return (
    <>
      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-title text-ink">{a.name}</p>
            <p className="text-small text-muted">
              {t('workouts.caloriesEst')}: ~{n(kcal)} {t('common.kcal')}
            </p>
          </div>
          <span className="text-display text-ink tabular-nums" role="timer">
            {formatClock(elapsedMs(a))}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            icon={
              a.pausedAt ? (
                <Play className="h-[18px] w-[18px]" strokeWidth={1.75} />
              ) : (
                <Pause className="h-[18px] w-[18px]" strokeWidth={1.75} />
              )
            }
            onClick={() => s.togglePause()}
          >
            {a.pausedAt ? t('common.resume') : t('common.pause')}
          </Button>
          <Button variant="secondary" icon={<Timer className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => s.startRest(90)}>
            {t('workouts.restTimer')}
          </Button>
        </div>
        <RestTimer />
        <p className="text-caption text-muted">{t('workouts.estimateNote')}</p>
      </Card>

      {a.exercises.map((e, i) => (
        <Card key={`${e.exerciseId}-${i}`}>
          <CardHeader
            title={e.name}
            action={
              <IconButton label={t('common.delete')} onClick={() => s.removeExercise(i)}>
                <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </IconButton>
            }
          />
          <div className="flex flex-col gap-2">
            {e.sets.map((set, j) => (
              <div key={j} className="grid grid-cols-[auto_1fr_1fr_auto] items-end gap-2">
                <span className="pb-3 text-caption text-muted">{t('workouts.set', { n: j + 1 })}</span>
                {e.category === 'cardio' ||
                e.category === 'yoga' ||
                e.category === 'stretching' ||
                e.category === 'walking' ||
                e.category === 'running' ||
                e.category === 'cycling' ? (
                  <Input
                    aria-label={t('workouts.seconds')}
                    placeholder={t('workouts.seconds')}
                    inputMode="numeric"
                    value={set.seconds ?? ''}
                    onChange={(ev) => s.updateSet(i, j, { seconds: ev.target.value === '' ? undefined : Number(ev.target.value) })}
                  />
                ) : (
                  <Input
                    aria-label={t('workouts.reps')}
                    placeholder={t('workouts.reps')}
                    inputMode="numeric"
                    value={set.reps ?? ''}
                    onChange={(ev) => s.updateSet(i, j, { reps: ev.target.value === '' ? undefined : Number(ev.target.value) })}
                  />
                )}
                <Input
                  aria-label={t('workouts.weightKg')}
                  placeholder={t('workouts.weightKg')}
                  inputMode="decimal"
                  value={set.weightKg ?? ''}
                  onChange={(ev) => s.updateSet(i, j, { weightKg: ev.target.value === '' ? undefined : Number(ev.target.value) })}
                />
                <button
                  type="button"
                  aria-pressed={set.done}
                  aria-label={t('common.done')}
                  onClick={() => {
                    s.updateSet(i, j, { done: !set.done });
                    if (!set.done) s.startRest(60);
                  }}
                  className={`mb-0.5 h-11 w-11 rounded-input border text-small font-semibold ${set.done ? 'border-primary bg-primary text-on-primary' : 'border-line text-muted'}`}
                >
                  <Check className="mx-auto h-5 w-5" strokeWidth={2.2} aria-hidden />
                </button>
              </div>
            ))}
            <Button size="sm" variant="ghost" icon={<Plus className="h-4 w-4" strokeWidth={1.75} />} onClick={() => s.addSet(i)}>
              {t('workouts.addSet')}
            </Button>
          </div>
        </Card>
      ))}

      <Button variant="secondary" icon={<Dumbbell className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => setPicker(true)}>
        {t('workouts.addExercise')}
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="destructive" onClick={s.end}>
          {t('workouts.discard')}
        </Button>
        <Button onClick={() => void finish()}>{t('workouts.finish')}</Button>
      </div>
      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(e) => s.addExercise({ exerciseId: e.id, name: e.names?.[i18n.language] ?? e.name, category: e.category, met: e.met })}
      />
    </>
  );
}

function HistoryPanel() {
  const { t } = useTranslation();
  const { n, date } = useFormat();
  const logs = useAllRecords<WorkoutLog & { exercises?: Array<{ name: string }> }>('workoutLogs', 100);
  const [editing, setEditing] = useState<(WorkoutLog & { exercises?: Array<{ name: string }> }) | null>(null);
  if (logs.loading) return <Skeleton className="h-32" />;
  if (!logs.rows.length)
    return (
      <EmptyState
        icon={<Dumbbell className="h-6 w-6" strokeWidth={1.75} />}
        title={t('workouts.empty')}
        description={t('workouts.emptyHint')}
      />
    );
  return (
    <Card>
      <ul className="list-lazy -mx-2 flex flex-col divide-y divide-line">
        {logs.rows.map((w) => (
          <SwipeRow
            key={w.id}
            className="px-2"
            onEdit={() => setEditing(w)}
            onDelete={() => {
              void softDelete('workoutLogs', w.id);
              toast(t('common.deleted'), 'info', { label: t('common.undo'), onClick: () => void restore('workoutLogs', w.id) });
            }}
            editLabel={t('common.edit')}
            deleteLabel={t('common.delete')}
            menuLabel={t('common.moreActions')}
          >
            <div className="py-2.5">
              <p className="truncate text-body font-medium text-ink">{w.name}</p>
              <p className="truncate text-caption text-muted">
                {date(w.date, { weekday: 'short', day: 'numeric', month: 'short' })} · {n(w.durationMin)} {t('common.min')} ·{' '}
                {w.source === 'device' ? '' : '~'}
                {n(w.caloriesEst)} {t('common.kcal')}
              </p>
              {w.source === 'device' ? (
                <ProvenanceTag kind="device" from={w.deviceName} />
              ) : (
                <ProvenanceTag kind="estimated" from={t('provenance.caloriesFromMet')} />
              )}
              {(!!w.distanceKm || !!w.avgHr) && (
                <p className="truncate text-caption text-muted">
                  {[w.distanceKm ? `${n(w.distanceKm, 2)} ${t('steps.km')}` : null, w.avgHr ? `${n(w.avgHr)} ${t('heart.bpm')}` : null].filter(Boolean).join(' · ')}
                </p>
              )}
              {w.exercises && <p className="truncate text-caption text-muted">{w.exercises.map((e) => e.name).join(', ')}</p>}
            </div>
          </SwipeRow>
        ))}
      </ul>
      <EditWorkoutSheet key={editing?.id ?? 'none'} entry={editing} onClose={() => setEditing(null)} />
    </Card>
  );
}

function EditWorkoutSheet({ entry, onClose }: { entry: WorkoutLog | null; onClose: () => void }) {
  const { t } = useTranslation();
  const today = useToday();
  // Keyed by entry id at the call site: state starts from the entry, no late initialising effect.
  const [name, setName] = useState(() => entry?.name ?? '');
  const [minutes, setMinutes] = useState<number | ''>(() => (entry ? Math.round(entry.durationMin) : ''));
  const [d, setD] = useState(() => entry?.date ?? today);
  if (!entry) return null;
  const valid = name.trim().length > 0 && typeof minutes === 'number' && minutes > 0 && minutes <= 600;
  // Keep the calorie estimate proportional to the new duration (same activity mix).
  const kcal =
    typeof minutes === 'number' && entry.durationMin > 0
      ? Math.round((entry.caloriesEst * minutes) / entry.durationMin)
      : entry.caloriesEst;
  return (
    <Sheet
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('workouts.editEntry')}
      footer={
        <Button
          fullWidth
          disabled={!valid}
          onClick={() => {
            void updateRecord('workoutLogs', entry.id, { name: name.trim(), durationMin: minutes, caloriesEst: kcal, date: d });
            toast(t('common.saved'));
            onClose();
          }}
        >
          {t('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Input label={t('workouts.workoutName')} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        <Stepper
          label={`${t('workouts.duration')} (${t('common.min')})`}
          value={minutes}
          onChange={setMinutes}
          step={5}
          min={1}
          max={600}
          decreaseLabel={t('common.decrease')}
          increaseLabel={t('common.increase')}
        />
        <Input label={t('common.date')} type="date" value={d} max={today} onChange={(e) => e.target.value && setD(e.target.value)} />
        <p className="text-small text-muted">
          {t('workouts.caloriesEst')}: ~{kcal} {t('common.kcal')} · {t('workouts.estimateNote')}
        </p>
      </div>
    </Sheet>
  );
}
