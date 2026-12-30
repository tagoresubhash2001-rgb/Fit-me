import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Award, Lock } from 'lucide-react';
import { Button, Card, CardHeader, PageHeader, Skeleton } from '../../components/ui';
import { useSession } from '../../data/session';
import { useRecords } from '../../data/useRecords';
import { addDays, dateRange } from '../../domain/dates';
import { sumNutrients } from '../../domain/nutrition';
import { currentStreak, earnedBadges, type BadgeId } from '../../domain/progress';
import type { FoodLog, SleepLog, WaterLog, WorkoutLog } from '../../domain/models';
import { useFormat, useToday } from '../../lib/hooks';
import { useUnits } from '../common/useUnits';
import { ReportsCard } from '../reports/ReportsCard';

const BADGES: BadgeId[] = ['first_log', 'meals_week', 'hydration_7', 'workouts_5', 'sleep_routine', 'consistency_30'];

/** Dedicated Streaks, Badges & Reports screen opened from Home (`/progress`). */
export default function ProgressScreen() {
  const { t } = useTranslation();
  const { n } = useFormat();
  const { vol } = useUnits();
  const navigate = useNavigate();
  const profile = useSession((s) => s.profile)!;
  const today = useToday();
  const from = addDays(today, -89);
  const food = useRecords<FoodLog>('foodLogs', from, today);
  const water = useRecords<WaterLog>('waterLogs', from, today);
  const workouts = useRecords<WorkoutLog>('workoutLogs', from, today);
  const sleep = useRecords<SleepLog>('sleepLogs', from, today);
  const waterGoal = profile.waterTargetMl ?? profile.targets.waterMl;

  const stats = useMemo(() => {
    const foodDays = [...new Set(food.rows.map((r) => r.date))];
    const waterByDay = new Map<string, number>();
    for (const w of water.rows) waterByDay.set(w.date, (waterByDay.get(w.date) ?? 0) + w.ml);
    const waterGoalDays = [...waterByDay].filter(([, v]) => v >= waterGoal).map(([d]) => d);
    const loggingDays = [...new Set([...foodDays, ...waterByDay.keys(), ...workouts.rows.map((w) => w.date)])];
    const week = dateRange(addDays(today, -6), today);
    const weekFood = food.rows.filter((r) => week.includes(r.date));
    const weekFoodDays = new Set(weekFood.map((r) => r.date)).size;
    return {
      foodStreak: currentStreak(foodDays, today),
      waterStreak: currentStreak(waterGoalDays, today),
      workoutStreak: currentStreak(
        workouts.rows.map((w) => w.date),
        today,
      ),
      badges: earnedBadges({
        foodDays,
        waterGoalDays,
        workoutCount: workouts.rows.length,
        loggingDays,
        sleepGoodNights: sleep.rows.filter((s) => s.durationMin >= 420).map((s) => s.date),
      }),
      avgCalories: weekFoodDays ? sumNutrients(weekFood.map((r) => r.nutrients)).calories / weekFoodDays : null,
      weekWorkouts: workouts.rows.filter((w) => week.includes(w.date)).length,
      avgWater: week.reduce((a, d) => a + (waterByDay.get(d) ?? 0), 0) / 7,
      avgSleep: (() => {
        const s = sleep.rows.filter((x) => week.includes(x.date));
        return s.length ? s.reduce((a, x) => a + x.durationMin, 0) / s.length / 60 : null;
      })(),
    };
  }, [food.rows, water.rows, workouts.rows, sleep.rows, today, waterGoal]);

  return (
    <div className="stagger flex flex-col gap-4" id="progress-screen">
      <PageHeader
        title={t('progress.title')}
        subtitle={t('progress.subtitle')}
        actions={
          <Button
            id="progress-back-home"
            variant="secondary"
            size="sm"
            icon={<ArrowLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />}
            onClick={() => navigate('/')}
          >
            {t('common.back')}
          </Button>
        }
      />
      {food.loading || water.loading ? (
        <Skeleton className="h-48" />
      ) : (
        <div className="stagger page-enter grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-5">
          <Card>
            <CardHeader title={t('progress.title')} />
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['progress.streakFood', stats.foodStreak],
                  ['progress.streakWater', stats.waterStreak],
                  ['progress.streakWorkout', stats.workoutStreak],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="rounded-input bg-raised p-3">
                  <p className="text-title text-ink tabular-nums">{n(v)}</p>
                  <p className="text-caption text-muted">{t(k)}</p>
                </div>
              ))}
            </div>
            {stats.foodStreak === 0 && <p className="mt-3 text-small text-muted">{t('progress.keepGoing')}</p>}
          </Card>
          <Card>
            <CardHeader title={t('progress.weekSummary')} />
            <dl className="grid grid-cols-2 gap-2">
              <div className="rounded-input bg-raised p-3">
                <dt className="text-caption text-muted">{t('progress.avgCalories')}</dt>
                <dd className="text-body font-semibold text-ink tabular-nums">
                  {stats.avgCalories !== null ? `${n(stats.avgCalories)} ${t('common.kcal')}` : '—'}
                </dd>
              </div>
              <div className="rounded-input bg-raised p-3">
                <dt className="text-caption text-muted">{t('progress.workouts')}</dt>
                <dd className="text-body font-semibold text-ink tabular-nums">{n(stats.weekWorkouts)}</dd>
              </div>
              <div className="rounded-input bg-raised p-3">
                <dt className="text-caption text-muted">{t('progress.avgWater')}</dt>
                <dd className="text-body font-semibold text-ink tabular-nums">{vol(stats.avgWater)}</dd>
              </div>
              <div className="rounded-input bg-raised p-3">
                <dt className="text-caption text-muted">{t('progress.avgSleep')}</dt>
                <dd className="text-body font-semibold text-ink tabular-nums">
                  {stats.avgSleep !== null ? `${n(stats.avgSleep, 1)} ${t('common.h')}` : '—'}
                </dd>
              </div>
            </dl>
          </Card>
          <Card>
            <CardHeader title={t('progress.badges')} />
            <ul className="grid grid-cols-2 gap-2">
              {BADGES.map((b) => {
                const earned = stats.badges[b];
                return (
                  <li
                    key={b}
                    className={`flex items-center gap-2 rounded-input border p-3 ${earned ? 'border-primary/30 bg-primary-subtle' : 'border-line'}`}
                  >
                    {earned ? (
                      <Award className="h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} />
                    ) : (
                      <Lock className="h-5 w-5 shrink-0 text-muted" strokeWidth={1.75} />
                    )}
                    <span className="min-w-0">
                      <span className="block text-small text-ink">{t(`progress.badge.${b}`)}</span>
                      <span className="block text-caption text-muted">{earned ? t('progress.earned') : t('progress.locked')}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
          <ReportsCard />
        </div>
      )}
    </div>
  );
}
