import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Flame } from 'lucide-react';
import { Button, Card, CardHeader, CountUp, EmptyState, ProgressBar, ProvenanceTag, Skeleton } from '../../components/ui';
import { useSession } from '../../data/session';
import { useRecords } from '../../data/useRecords';
import { healthAppName, healthStatus } from '../../data/healthSync';
import { activeEnergyGoal, burnedFor, deviceActiveFor } from '../../domain/energy';
import { addDays } from '../../domain/dates';
import type { WorkoutLog } from '../../domain/models';
import { useFormat, useToday } from '../../lib/hooks';
import type { HealthDaily } from './HealthMetricsCard';

/**
 * Primary Health Overview card: Calories Burned today.
 * Uses verified wearable active calories when present, else logged workouts' estimate (never summed or fabricated).
 */
export function CaloriesBurnedCard() {
  const { t } = useTranslation();
  const { n, dateTime } = useFormat();
  const today = useToday();
  const profile = useSession((s) => s.profile);
  const healthDays = useRecords<HealthDaily>('healthDaily', addDays(today, -13), today);
  const workouts = useRecords<WorkoutLog>('workoutLogs', today, today);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);

  useEffect(() => {
    void healthStatus()
      .then((s) => setLastSyncAt(s.lastSyncAt))
      .catch(() => setLastSyncAt(null));
  }, []);

  if (healthDays.loading || workouts.loading) {
    return (
      <Card id="calories-burned-card" className="md:col-span-2">
        <Skeleton className="h-36 w-full" />
      </Card>
    );
  }

  const todayRow = healthDays.rows.find((d) => d.date === today);
  const deviceActive = deviceActiveFor(healthDays.rows, today);
  const workoutKcal = workouts.rows.reduce((a, w) => a + w.caloriesEst, 0);
  const burned = burnedFor(deviceActive, workouts.rows.map((w) => w.caloriesEst));
  const goal = profile ? activeEnergyGoal(profile.targets, burned.source) : null;
  const pct = goal && goal > 0 ? Math.min(999, Math.round((burned.kcal / goal) * 100)) : null;

  const hasBurnData = burned.kcal > 0;
  const sourceLabel =
    !hasBurnData
      ? null
      : burned.source === 'device'
        ? (todayRow?.deviceName ?? t(`devices.${healthAppName()}`))
        : t('health.burned.sourceWorkouts');

  const latestWorkoutAt = workouts.rows
    .map((w) => (w as { createdAt?: { toMillis?: () => number } }).createdAt?.toMillis?.() ?? 0)
    .filter((ms) => ms > 0)
    .sort((a, b) => b - a)[0];

  const updatedMs = burned.source === 'device' ? lastSyncAt : latestWorkoutAt || null;

  return (
    <Card id="calories-burned-card" tone="glass" className="md:col-span-2">
      <CardHeader
        title={t('health.burned.title')}
        subtitle={sourceLabel ? undefined : t('health.burned.sourceNone')}
        icon={<Flame className="h-5 w-5 text-primary-text" strokeWidth={1.75} />}
      />
      {!hasBurnData ? (
        <div id="calories-burned-empty" className="flex flex-col gap-3">
          <EmptyState
            icon={<Flame className="h-6 w-6" strokeWidth={1.75} />}
            title={t('health.burned.unavailableTitle')}
            description={t('health.burned.unavailableBody')}
          />
          <div className="flex flex-wrap justify-center gap-2">
            <Link to="/workouts">
              <Button size="sm" variant="primary">
                {t('health.burned.logWorkout')}
              </Button>
            </Link>
            <Link to="/settings#devices">
              <Button size="sm" variant="secondary">
                {t('health.burned.connectAction')}
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <p className="text-caption text-muted">{t('health.burned.today')}</p>
              <p className="mt-0.5 flex items-baseline gap-1.5">
                <span id="calories-burned-value" className="text-display font-bold text-primary-text tabular-nums">
                  <CountUp value={burned.kcal} format={(v) => n(Math.round(v))} />
                </span>
                <span className="text-body font-medium text-muted">{t('common.kcal')}</span>
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <ProvenanceTag kind={burned.source === 'device' ? 'measured' : 'estimated'} from={sourceLabel ?? undefined} />
                {updatedMs ? (
                  <span id="calories-burned-updated" className="text-caption text-muted">
                    {t('health.burned.lastUpdated', { when: dateTime(updatedMs) })}
                  </span>
                ) : (
                  <span id="calories-burned-updated" className="text-caption text-muted">
                    {t('heart.today')}
                  </span>
                )}
              </div>
            </div>
            {goal && pct !== null && (
              <div className="text-end">
                <p id="calories-burned-target" className="text-small font-semibold text-ink tabular-nums">
                  {t('health.burned.target', { target: n(goal) })}
                </p>
                <p id="calories-burned-pct" className="text-caption font-medium text-primary-text tabular-nums">
                  {t('health.burned.progress', { pct: n(pct) })}
                </p>
              </div>
            )}
          </div>

          {goal && (
            <ProgressBar
              value={burned.kcal}
              max={goal}
              colorClass="bg-primary"
              label={t('health.burned.title')}
            />
          )}

          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {deviceActive !== null && deviceActive > 0 && (
              <div className="rounded-input bg-raised p-3">
                <dt className="text-caption text-muted">{t('health.burned.deviceActive')}</dt>
                <dd className="text-body font-semibold text-ink tabular-nums">
                  {n(deviceActive)} {t('common.kcal')}
                </dd>
              </div>
            )}
            {workoutKcal > 0 && (
              <div className="rounded-input bg-raised p-3">
                <dt className="text-caption text-muted">{t('health.burned.workoutEst')}</dt>
                <dd className="text-body font-semibold text-ink tabular-nums">
                  {n(workoutKcal)} {t('common.kcal')}
                </dd>
              </div>
            )}
            {todayRow?.totalKcal && todayRow.totalKcal > 0 ? (
              <div className="rounded-input bg-raised p-3">
                <dt className="text-caption text-muted">{t('health.burned.totalDay')}</dt>
                <dd className="text-body font-semibold text-ink tabular-nums">
                  {n(todayRow.totalKcal)} {t('common.kcal')}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      )}
    </Card>
  );
}
