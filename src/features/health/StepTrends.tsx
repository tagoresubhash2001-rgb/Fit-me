import { useTranslation } from 'react-i18next';
import { BarChart, Card, CardHeader, ProvenanceTag, Skeleton } from '../../components/ui';
import { useRecords } from '../../data/useRecords';
import { useSession } from '../../data/session';
import { useFormat } from '../../lib/hooks';
import { dateRange } from '../../domain/dates';
import { kmToMi } from '../../domain/units';
import { useUnits } from '../common/useUnits';
import { dailySteps, peakHour, stepStats, stepSummary, type StepRow } from '../../domain/steps';

interface DayHealth {
  id: string;
  date: string;
  distanceM?: number;
  activeMin?: number;
  hourlySteps?: number[];
  deviceName?: string;
}

/**
 * Step summary for the selected range (average, total, best day, goal days, goal streak), today's distance and active
 * time, and today's steps by hour. Distance is the health app's own figure when it has one ("Device-derived"),
 * otherwise worked out from steps and height ("Estimated"). Hourly steps exist only from Health Connect / Apple
 * Health, so without them the card says so instead of drawing an empty chart.
 */
export function StepTrends({ rows, from, today, goal, loading }: { rows: StepRow[]; from: string; today: string; goal: number; loading: boolean }) {
  const { t } = useTranslation();
  const { n, date } = useFormat();
  const profile = useSession((s) => s.profile);
  const miles = useUnits().prefs.height === 'ftin'; // US and UK walk in miles
  const health = useRecords<DayHealth>('healthDaily', today, today);
  if (loading) return <Skeleton className="h-40" />;
  const days = dailySteps(rows, dateRange(from, today));
  const s = stepSummary(days, goal);
  const todaySteps = days[days.length - 1]?.steps ?? 0;
  const h = health.rows.find((r) => r.date === today);
  const est = stepStats(todaySteps, profile?.heightCm, profile?.weightKg);
  const km = h?.distanceM ? Math.round(h.distanceM / 10) / 100 : todaySteps ? est.km : null;
  const peak = peakHour(h?.hourlySteps);

  const tiles: Array<[string, string, string]> = [
    ['steps.avgDay', s.daysWithData ? n(s.average) : '—', 'avg'],
    ['steps.total', n(s.total), 'total'],
    ['steps.best', s.best ? `${n(s.best.steps)}` : '—', 'best'],
    ['steps.goalDays', `${n(s.goalDays)} / ${n(s.daysWithData)}`, 'goal-days'],
    ['steps.streak', n(s.goalStreak), 'streak'],
  ];

  return (
    <Card id="step-trends">
      <CardHeader title={t('steps.summary')} />
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {tiles.map(([k, v, id]) => (
          <div key={k} data-stat={id} className="rounded-input bg-raised p-3">
            <dt className="text-caption text-muted">{t(k)}</dt>
            <dd className="text-body font-bold text-ink tabular-nums">{v}</dd>
            {id === 'best' && s.best && <dd className="text-caption text-muted">{date(s.best.date, { day: 'numeric', month: 'short' })}</dd>}
          </div>
        ))}
      </dl>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div data-stat="distance" className="rounded-input bg-raised p-3">
          <p className="text-caption text-muted">{t('steps.distanceToday')}</p>
          <p className="text-body font-bold text-ink tabular-nums">{km !== null ? (miles ? `${n(kmToMi(km), 2)} ${t('steps.mi')}` : `${n(km, 2)} ${t('steps.km')}`) : '—'}</p>
          {km !== null && <ProvenanceTag kind={h?.distanceM ? 'device' : 'estimated'} from={h?.distanceM ? h.deviceName : undefined} />}
        </div>
        <div data-stat="active" className="rounded-input bg-raised p-3">
          <p className="text-caption text-muted">{t('steps.activeToday')}</p>
          {h?.activeMin ? (
            <>
              <p className="text-body font-bold text-ink tabular-nums">
                {n(h.activeMin)} {t('metrics.min')}
              </p>
              <ProvenanceTag kind="device" from={h.deviceName} />
            </>
          ) : (
            <p className="text-caption text-muted">{t('metrics.notAvailable')}</p>
          )}
        </div>
      </div>
      <div className="mt-3" id="steps-hourly">
        <p className="text-small font-semibold text-ink">{t('steps.byHour')}</p>
        {h?.hourlySteps?.some((v) => v > 0) ? (
          <>
            <BarChart
              ariaLabel={t('steps.byHour')}
              points={h.hourlySteps.map((v, i) => ({ label: String(i).padStart(2, '0'), value: v }))}
              formatValue={(v) => n(Math.round(v))}
            />
            {peak !== null && <p className="text-caption text-muted">{t('steps.peak', { hour: `${String(peak).padStart(2, '0')}:00` })}</p>}
            <ProvenanceTag kind="device" from={h.deviceName} />
          </>
        ) : (
          <p className="text-caption text-muted">{t('steps.byHourNone')}</p>
        )}
      </div>
    </Card>
  );
}
