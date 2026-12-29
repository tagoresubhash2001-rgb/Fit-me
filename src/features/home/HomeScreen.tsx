import React, { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Droplet, Footprints, Dumbbell, Moon, Scale, CalendarDays, Flame, ChevronRight, MessageCircle, HeartPulse, Brain } from 'lucide-react';
import {
  Button,
  Card,
  ProgressRing,
  ProgressBar,
  Skeleton,
  PlanBadge,
  CountUp,
  LineChart,
  cn,
  navigateWithTransition,
  useTilt,
} from '../../components/ui';
import { db } from '../../lib/firebase';
import { useUi } from '../../stores/ui.store';
import { useCanUse, useSession } from '../../data/session';
import { useRecords } from '../../data/useRecords';
import { useToday, useFormat, nowMinutes } from '../../lib/hooks';
import { sumNutrients } from '../../domain/nutrition';
import { addDays, formatMinutes } from '../../domain/dates';
import { useUnits } from '../common/useUnits';
import { currentStreak, movingAverage } from '../../domain/progress';
import type { FoodLog, WaterLog, WorkoutLog, SleepLog, WeightLog, StepLog, ScheduleItem } from '../../domain/models';
import { addWater } from '../health/waterActions';
import { AccessStageCard, UpgradeNudge } from '../plans/PlanPrompts';
import { VerifyEmailBanner } from '../auth/VerifyEmailBanner';
import { GuestUpgradePrompt } from '../auth/GuestUpgradePrompt';
import { ReminderPrimerCard } from '../settings/ReminderSettings';
import { useLivePhoneSteps } from '../../data/steps';
import { pickDaily, stepStats } from '../../domain/steps';
import { latestReading, type HeartDay } from '../../domain/heart';
import { stressSeries } from '../../domain/stress';
import { burnedFor, caloriesLeft, deviceActiveFor } from '../../domain/energy';
import { kmToMi } from '../../domain/units';
import { isNative } from '../../lib/platform';
import { Announcements, ContentBanners } from './Banners';
import { StepsHelp } from './StepsHelp';
import { useContent } from '../../data/appConfig';
import type { HomeSection } from '../../domain/appConfig';

function greetingKey(m: number) {
  if (m < 12 * 60) return 'greeting.morning';
  if (m < 17 * 60) return 'greeting.afternoon';
  return 'greeting.evening';
}

function StatCard({
  icon,
  title,
  value,
  sub,
  onPress,
  children,
  id,
  vt,
}: {
  icon: React.ReactNode;
  title: string;
  value?: React.ReactNode;
  sub?: React.ReactNode;
  onPress: () => void;
  children?: React.ReactNode;
  id?: string;
  /** Shared-element name: the tile morphs into the matching card on its screen. */
  vt?: string;
}) {
  return (
    <Card
      onPress={onPress}
      pressLabel={title}
      className="flex min-w-0 flex-col gap-2"
      id={id}
      style={vt ? { viewTransitionName: vt } : undefined}
    >
      <div className="flex items-center justify-between gap-2 text-muted">
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-primary-text">{icon}</span>
          <span className="min-w-0 text-small font-medium leading-tight text-ink">{title}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 rtl:rotate-180" strokeWidth={1.75} />
      </div>
      {value !== undefined && <div className="text-title text-ink tabular-nums">{value}</div>}
      {sub && <div className="text-small text-muted">{sub}</div>}
      {children}
    </Card>
  );
}

import { PointsCard } from '../points/PointsCard';
import { activeEnergyGoal } from '../../domain/energy';

export default function HomeScreen() {
  const { t } = useTranslation();
  const { n, lang, date, dateTime } = useFormat();
  const { vol, wt, prefs } = useUnits();
  const miles = prefs.height === 'ftin'; // US and UK walk in miles (same rule as the Steps screen)
  const navigate = useNavigate();
  const profile = useSession((s) => s.profile)!;
  const today = useToday();
  const weekAgo = addDays(today, -29);
  const tilt = useTilt();

  const food = useRecords<FoodLog>('foodLogs', weekAgo, today);
  const water = useRecords<WaterLog>('waterLogs', today, today);
  const workouts = useRecords<WorkoutLog>('workoutLogs', today, today);
  const sleep = useRecords<SleepLog>('sleepLogs', today, today);
  const weights = useRecords<WeightLog>('weightLogs', addDays(today, -365), today);
  const steps = useRecords<StepLog>('stepLogs', today, today);
  // Device daily summaries (Health Connect / Apple Health): heart rate, stress inputs and active calories.
  const healthDays = useRecords<HeartDay & { id: string; hrvMs?: number; activeKcal?: number; stressMeasured?: number; stressSource?: string }>('healthDaily', addDays(today, -29), today);

  const todayFood = useMemo(() => food.rows.filter((r) => r.date === today), [food.rows, today]);
  const totals = sumNutrients(todayFood.map((r) => r.nutrients));
  // Workouts plus the watch's active calories, never added together (see domain/energy).
  const workoutKcal = workouts.rows.reduce((a, w) => a + w.caloriesEst, 0);
  const burnedToday = burnedFor(deviceActiveFor(healthDays.rows, today), workouts.rows.map((w) => w.caloriesEst));
  const burned = burnedToday.kcal;
  const target = profile.targets.calories;
  // Inner ring: energy the person's chosen activity level stands for (daily use minus resting use). Without personal
  // targets there is no such number, so only the food ring is drawn.
  const activeGoal = activeEnergyGoal(profile.targets, burnedToday.source);
  // Burned calories are shown but not added: the target already includes the activity level (domain/energy).
  const remaining = caloriesLeft(target, totals.calories);
  const waterMl = water.rows.reduce((a, w) => a + w.ml, 0);
  const waterTarget = profile.waterTargetMl ?? profile.targets.waterMl;
  const live = useLivePhoneSteps(isNative());
  // One count per day by source priority (health platform, cloud wearable, this phone, manual), never summed.
  const pickedSteps = pickDaily(steps.rows, today);
  const stepCount = Math.max(pickedSteps.steps, live ?? 0);
  const content = useContent();
  const stepInfo = stepStats(stepCount, profile.heightCm, profile.weightKg);
  const stepTarget = profile.stepTarget ?? 8000;
  // Newest single reading with its time; otherwise the latest day's resting (or average) rate, labelled with its day.
  const heart = (() => {
    const r = latestReading(healthDays.rows);
    if (r) return { bpm: r.bpm, when: t('heart.latestAt', { when: dateTime(r.at) }) };
    const d = [...healthDays.rows].filter((x) => x.restingHr || x.heartRateAvg).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!d) return null;
    return { bpm: (d.restingHr ?? d.heartRateAvg)!, when: `${t(d.restingHr ? 'heart.resting' : 'heart.average')} · ${d.date === today ? t('heart.today') : date(d.date)}` };
  })();
  // Stress only from real watch data: measured when provided, otherwise estimated from HRV (labelled as such).
  const stress = stressSeries(healthDays.rows).filter((p) => p.date >= addDays(today, -1)).pop() ?? null;
  const lastSleep = [...sleep.rows].sort((a, b) => b.durationMin - a.durationMin)[0];
  const latestWeight = [...weights.rows].sort((a, b) => b.date.localeCompare(a.date))[0];
  const foodStreak = currentStreak(
    food.rows.map((r) => r.date),
    today,
  );
  const loading = food.loading || water.loading;
  const nothingToday = !loading && todayFood.length === 0 && waterMl === 0 && workouts.rows.length === 0;

  const macro = (key: 'proteinG' | 'carbsG' | 'fatG' | 'fiberG', label: string, targetG: number, color: string) => (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-baseline justify-between gap-1">
        <span className="truncate text-caption text-muted">{label}</span>
        <span className="text-caption text-ink tabular-nums">
          {n(totals[key])}/{n(targetG)} {t('common.g')}
        </span>
      </div>
      <ProgressBar value={totals[key]} max={targetG} colorClass={color} label={label} />
    </div>
  );

  // Admin home layout (Content, Home sections): hidden sections are not rendered; a configured order wins.
  const sections = content.homeSections;
  const sec = (id: HomeSection): { show: boolean; style?: React.CSSProperties } => {
    const i = sections.findIndex((x) => x.id === id);
    if (i < 0) return { show: true };
    return { show: sections[i].visible, style: { order: i + 1 } };
  };
  const stepRowSources = (pickedSteps.row as { sources?: string[] } | null)?.sources ?? [];
  const stepSourceLabel = pickedSteps.source
    ? `${t(`steps.sources.${pickedSteps.source}`, { app: pickedSteps.row?.deviceName ?? '' })}${stepRowSources.length ? ` · ${stepRowSources.join(', ')}` : ''}`
    : null;

  return (
    <div className="stagger grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-5">
      <div className="card-enter md:col-span-12">
        <h1 className="text-display text-ink">{profile.name ? t(greetingKey(nowMinutes()), { name: profile.name }) : t(`${greetingKey(nowMinutes())}Plain`)}</h1>
        <p className="text-small text-muted">
          {new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
            new Date(`${today}T00:00:00Z`),
          )}
        </p>
      </div>

      {sec('banners').show && (
        <div className="contents" style={sec('banners').style}>
          <ContentBanners />
        </div>
      )}
      {sec('announcements').show && (
        <div className="contents" style={sec('announcements').style}>
          <Announcements />
        </div>
      )}
      {profile.targetsSource === 'general' && (
        <Card id="home-general-targets" tone="subtle" className="flex flex-col gap-2 md:col-span-12">
          <p className="text-body font-semibold text-ink">{t('home.generalTargetsTitle')}</p>
          <p className="text-small text-muted">{t('home.generalTargetsBody')}</p>
          <div>
            <Button size="sm" onClick={() => navigate('/settings?edit=profile')}>
              {t('home.generalTargetsAction')}
            </Button>
          </div>
        </Card>
      )}
      {sec('calories').show && (
        <Card
          id="card-calories"
          {...tilt}
          style={{ viewTransitionName: 'tile-calories', ...sec('calories').style }}
          className="md:order-1 md:col-span-12 xl:col-span-7"
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-title text-ink">{t('home.caloriesCard')}</h2>
            <Button size="sm" onClick={() => navigateWithTransition(() => navigate('/food'))}>
              {t('home.logFood')}
            </Button>
          </div>
          {loading ? (
            <Skeleton className="h-36 w-full" />
          ) : (
            <div className="flex items-center gap-4 md:gap-6">
              {(() => {
                const eatenRatio = target > 0 ? totals.calories / target : 0;
                const innerColor = eatenRatio > 1 ? 'stroke-danger' : eatenRatio >= 0.85 ? 'stroke-consumed-warn' : 'stroke-consumed';
                const burnGoal = activeGoal || Math.max(300, Math.round(burned));
                const burnDone = burnGoal > 0 && burned >= burnGoal;
                return (
                  <button
                    type="button"
                    id="calories-ring-button"
                    onClick={() => navigateWithTransition(() => navigate('/food'))}
                    aria-label={t('home.openFoodActivity')}
                    className="shrink-0 rounded-full p-0.5 transition-transform duration-150 hover:scale-[1.02] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <ProgressRing
                      value={burned}
                      max={burnGoal}
                      size={136}
                      stroke={11}
                      label={t('home.ringBurned', { burned: n(Math.round(burned)), goal: n(Math.round(burnGoal)) })}
                      colorClass={burnDone ? 'stroke-steps-complete' : 'stroke-primary'}
                      inner={{
                        value: totals.calories,
                        max: target,
                        colorClass: innerColor,
                        label: t('home.ringEaten', { eaten: n(Math.round(totals.calories)), target: n(target) }),
                      }}
                    >
                      <span className="text-title text-ink">
                        <CountUp value={Math.abs(remaining)} format={(v) => n(Math.round(v))} />
                      </span>
                      <span className="text-caption text-muted">{remaining >= 0 ? t('home.remaining') : t('home.overBy')}</span>
                    </ProgressRing>
                  </button>
                );
              })()}
              <div className="flex min-w-0 flex-1 flex-col gap-2">
              <dl className="flex min-w-0 flex-col gap-2">
                {(
                  [
                    ['home.target', target, null],
                    ['home.burned', burned, 'bg-primary'],
                    ['home.eaten', totals.calories, totals.calories > target ? 'bg-danger' : 'bg-heart'],
                  ] as const
                ).map(([k, v, dot]) => (
                  <div key={k} className="flex items-baseline justify-between gap-2">
                    <dt className="flex min-w-0 items-center gap-1.5 text-small text-muted">
                      {/* The dot ties the row to its ring; the words carry the meaning for people who cannot tell the colours apart. */}
                      {dot && <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} aria-hidden />}
                      <span className="truncate">{t(k)}</span>
                    </dt>
                    <dd className="text-body font-semibold text-ink">
                      <CountUp value={v} format={(x) => n(Math.round(x))} />
                    </dd>
                  </div>
                ))}
              </dl>
              {/* Notes belong beside the list, not inside it (a list of terms may only hold term rows). */}
              {activeGoal ? <p id="ring-active-goal" className="text-caption text-muted">{t(burnedToday.source === 'device' ? 'home.activeGoalDevice' : 'home.activeGoal', { goal: n(activeGoal) })}</p> : null}
              {burned > 0 && <p className="text-caption text-muted">{t('home.burnedIncluded')}</p>}
              </div>
            </div>
          )}
          {sec('macros').show && (
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 md:mt-5 md:gap-x-6">
              {macro('proteinG', t('onboarding.protein'), profile.targets.proteinG, 'bg-protein')}
              {macro('carbsG', t('onboarding.carbs'), profile.targets.carbsG, 'bg-carbs')}
              {macro('fatG', t('onboarding.fat'), profile.targets.fatG, 'bg-fat')}
              {macro('fiberG', t('onboarding.fiber'), profile.targets.fiberG, 'bg-primary')}
            </div>
          )}
        </Card>
      )}

      {/* Phones: today's numbers come first; account notices follow. Wider screens keep them on top (they have no order class). */}
      <VerifyEmailBanner />
      <GuestUpgradePrompt />
      {sec('access').show && <AccessStageCard compact />}
      <ReminderPrimerCard />
      <UpgradeNudge />

      {nothingToday && (
        <Card tone="sage" className="md:col-span-12">
          <p className="text-small text-ink">{t('home.emptyDay')}</p>
        </Card>
      )}

      <WeightTrendCard rows={weights.rows} className="hidden md:order-3 md:col-span-6 md:flex xl:order-2 xl:col-span-5" />

      <div className="stagger grid grid-cols-2 gap-3 md:order-2 md:col-span-12 md:grid-cols-3 md:gap-4 xl:order-3 xl:grid-cols-6">
        {sec('water').show && (
          <StatCard
            id="card-water"
            icon={<Droplet className="h-[18px] w-[18px] text-water" strokeWidth={1.75} />}
            title={t('home.waterCard')}
            value={vol(waterMl)}
            sub={`${t('common.of')} ${vol(waterTarget)}`}
            onPress={() => navigateWithTransition(() => navigate('/water'))}
            vt="tile-water"
          >
            <ProgressBar value={waterMl} max={waterTarget} colorClass="bg-water" label={t('home.waterCard')} />
            <Button
              size="sm"
              variant="secondary"
              onClick={(e) => {
                e.stopPropagation();
                void addWater(250, t, vol);
              }}
            >
              {t('water.add', { amount: vol(250) })}
            </Button>
          </StatCard>
        )}

        {sec('steps').show && (
          <StatCard
            id="card-steps"
            icon={<Footprints className="h-[18px] w-[18px]" strokeWidth={1.75} />}
            title={t('home.stepsCard')}
            value={stepCount ? n(stepCount) : '—'}
            sub={
              stepCount
                ? `${t('common.of')} ${n(stepTarget)} · ${t(miles ? 'steps.miKcalEst' : 'steps.kmKcalEst', { km: n(miles ? kmToMi(stepInfo.km) : stepInfo.km, 1), kcal: n(stepInfo.kcal) })}`
                : t('home.noSteps')
            }
            onPress={() => navigateWithTransition(() => navigate('/health/steps'))}
            vt="tile-steps"
          >
            {stepCount > 0 && <ProgressBar value={stepCount} max={stepTarget} label={t('home.stepsCard')} />}
            {stepSourceLabel && <span className="text-caption text-muted">{stepSourceLabel}</span>}
          </StatCard>
        )}

        {sec('workouts').show && (
          <StatCard
            icon={<Dumbbell className="h-[18px] w-[18px]" strokeWidth={1.75} />}
            title={t('home.workoutCard')}
            value={
              workouts.rows.length
                ? t('home.minutesToday', { count: Math.round(workouts.rows.reduce((a, w) => a + w.durationMin, 0)) })
                : undefined
            }
            sub={workouts.rows.length ? `${n(workoutKcal)} ${t('common.kcal')}` : t('home.noWorkout')}
            onPress={() => navigateWithTransition(() => navigate('/workouts'))}
          />
        )}

        <StatCard
          icon={<Moon className="h-[18px] w-[18px] text-sleep" strokeWidth={1.75} />}
          title={t('home.sleepCard')}
          value={lastSleep ? `${n(lastSleep.durationMin / 60, 1)} ${t('common.h')}` : undefined}
          sub={lastSleep ? undefined : t('home.noSleep')}
          onPress={() => navigateWithTransition(() => navigate('/health/sleep'))}
          vt="tile-sleep"
        />

        <StatCard
          id="card-heart"
          icon={<HeartPulse className="h-[18px] w-[18px] text-heart-text" strokeWidth={1.75} />}
          title={t('heart.title')}
          value={heart ? `${n(heart.bpm)} ${t('heart.bpm')}` : undefined}
          sub={heart ? heart.when : t('home.noHeart')}
          onPress={() => navigateWithTransition(() => navigate('/health/heart'))}
        />

        <StatCard
          id="card-stress"
          icon={<Brain className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          title={t('stress.title')}
          value={stress ? `${n(stress.score)} · ${t(`stress.level.${stress.level}`)}` : undefined}
          sub={stress ? t(stress.kind === 'measured' ? 'provenance.measured' : 'provenance.estimated') : t('home.noStress')}
          onPress={() => navigateWithTransition(() => navigate(stress ? '/health/heart' : '/breathe'))}
        />

        <StatCard
          icon={<Scale className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          title={t('home.weightCard')}
          value={latestWeight ? wt(latestWeight.kg) : undefined}
          sub={latestWeight ? (profile.targetWeightKg != null ? `${t('weight.target')}: ${wt(profile.targetWeightKg)}` : undefined) : t('home.noWeight')}
          onPress={() => navigateWithTransition(() => navigate('/health/weight'))}
          vt="tile-weight"
        />

        <PointsCard />

        <StatCard
          icon={<Flame className="h-[18px] w-[18px] text-accent" strokeWidth={1.75} />}
          title={t('home.progressCard')}
          value={foodStreak ? t('progress.streak', { count: foodStreak }) : undefined}
          sub={foodStreak ? t('progress.streakFood') : t('progress.keepGoing')}
          onPress={() => navigateWithTransition(() => navigate('/health/progress'))}
        />
      </div>

      <TodayPlanCard className="md:order-5 md:col-span-12 xl:order-4 xl:col-span-6" />

      {isNative() && <StepsHelp className="md:order-6 md:col-span-12" lastSyncDate={pickedSteps.row?.date ?? null} />}
      {sec('coach').show && <CoachInsightCard className="hidden md:order-4 md:col-span-6 md:flex xl:order-5 xl:col-span-6" />}
    </div>
  );
}

/** Today's planned items from the planner (Pro): what is next, and how many are done. Opens the planner. */
function TodayPlanCard({ className }: { className?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lang } = useFormat();
  const today = useToday();
  const canPlan = useCanUse('planner');
  const plan = useSession((s) => s.plan);
  const items = useRecords<ScheduleItem>('schedule', today, today);
  const list = (items.rows ?? [])
    .filter((i) => i.date === today && i.status !== 'deleted')
    .sort((a, b) => (a.timeMinutes ?? 1440) - (b.timeMinutes ?? 1440));
  const open = list.filter((i) => i.status === 'planned');
  const done = list.filter((i) => i.status === 'completed').length;
  const next = open.slice(0, 3);
  return (
    <Card
      id="home-today-plan"
      onPress={() => navigate('/planner')}
      pressLabel={t('home.scheduleCard')}
      className={cn('flex items-start gap-3', className)}
    >
      <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <p className="text-body font-medium text-ink">{t('home.scheduleCard')}</p>
        {!canPlan ? (
          <p className="text-small text-muted">{t('home.scheduleLocked')}</p>
        ) : !list.length ? (
          <p className="text-small text-muted">{t('home.scheduleNone')}</p>
        ) : (
          <>
            <p className="text-small text-muted tabular-nums">{t('home.scheduleDone', { done, total: list.length })}</p>
            <ul className="mt-1 flex flex-col gap-0.5">
              {next.map((i) => (
                <li key={i.id} className="truncate text-small text-ink">
                  <span className="tabular-nums text-muted">
                    {i.timeMinutes != null ? formatMinutes(i.timeMinutes, lang) : t('planner.items.anyTime')}
                  </span>{' '}
                  {i.title}
                </li>
              ))}
            </ul>
            {open.length > next.length && (
              <p className="text-caption text-muted">{t('home.scheduleMore', { count: open.length - next.length })}</p>
            )}
          </>
        )}
      </div>
      {plan !== 'pro' && !canPlan && <PlanBadge plan="pro" label={t('plans.pro')} ariaLabel={t('plans.seePlans')} />}
    </Card>
  );
}

/** Weight trend (tablet and desktop): last 90 days with the 7-day average. */
function WeightTrendCard({ rows, className }: { rows: WeightLog[]; className?: string }) {
  const { t } = useTranslation();
  const { wt } = useUnits();
  const { date } = useFormat();
  const navigate = useNavigate();
  const today = useToday();
  const sorted = useMemo(
    () => rows.filter((r) => r.date >= addDays(today, -89)).sort((a, b) => a.date.localeCompare(b.date)),
    [rows, today],
  );
  const points = sorted.map((r) => ({ label: date(r.date, { day: 'numeric', month: 'short' }), value: r.kg }));
  const avg = movingAverage(
    sorted.map((r) => ({ date: r.date, value: r.kg })),
    7,
  ).map((a, i) => ({ label: points[i]?.label ?? a.date, value: a.avg }));
  const latest = sorted.at(-1);
  const first = sorted[0];
  return (
    <Card onPress={() => navigate('/health/weight')} pressLabel={t('home.weightTrend')} className={cn('min-w-0 flex-col gap-2', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-title text-ink">{t('home.weightTrend')}</h2>
        {latest && <span className="text-title text-ink tabular-nums">{wt(latest.kg)}</span>}
      </div>
      {sorted.length ? (
        <>
          <LineChart points={points} secondary={avg} ariaLabel={t('home.weightTrend')} />
          <p className="text-small text-muted">
            {latest && first && latest !== first
              ? t('home.weightChange', { change: `${latest.kg - first.kg >= 0 ? '+' : '−'}${wt(Math.abs(latest.kg - first.kg))}` })
              : t('weight.trendNote')}
          </p>
        </>
      ) : (
        <p className="text-small text-muted">{t('weight.emptyHint')}</p>
      )}
    </Card>
  );
}

/** Coach insight (tablet and desktop): the latest reply from the user's coach, or how to start. */
function CoachInsightCard({ className }: { className?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useSession((s) => s.user);
  const profile = useSession((s) => s.profile)!;
  const setCoachOpen = useUi((s) => s.setCoachOpen);
  const isPro = useCanUse('coachChat');
  const coach = profile.coach;
  const name = t(`coach.${coach}`);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => {
    if (!isPro || !user) return;
    const q = query(collection(db(), `users/${user.uid}/aiThreads/${coach}/messages`), orderBy('createdAt', 'desc'), limit(10));
    return onSnapshot(
      q,
      (snap) => setLast(snap.docs.map((d) => d.data() as { role: string; text: string }).find((m) => m.role === 'assistant')?.text ?? null),
      () => setLast(null),
    );
  }, [isPro, user, coach]);
  return (
    <Card className={cn('min-w-0 flex-col gap-3', className)} id="card-coach">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-title text-ink">
          <MessageCircle className="h-5 w-5 text-primary-text" strokeWidth={1.75} />
          {t('home.coachInsight')}
        </h2>
        {!isPro && <PlanBadge plan="pro" label={t('plans.pro')} ariaLabel={t('plans.seePlans')} />}
      </div>
      {isPro ? (
        <>
          <p className="line-clamp-4 text-body text-ink">{last ?? t('coach.empty', { name })}</p>
          <Button size="sm" variant="secondary" className="self-start" onClick={() => setCoachOpen(true)}>
            {t('home.coachAsk', { name })}
          </Button>
        </>
      ) : (
        <>
          <p className="text-body text-muted">{t('coach.lockedBody')}</p>
          <Button size="sm" variant="secondary" className="self-start" onClick={() => navigate('/plans?highlight=pro')}>
            {t('plans.seePlans')}
          </Button>
        </>
      )}
    </Card>
  );
}
