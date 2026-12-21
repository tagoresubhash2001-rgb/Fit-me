import { useTranslation } from 'react-i18next';
import { Card, CardHeader, ProvenanceTag } from '../../components/ui';
import { useRecords } from '../../data/useRecords';
import { useFormat, useToday } from '../../lib/hooks';
import { rangeStart } from '../../domain/series';
import type { WorkoutLog } from '../../domain/models';
import { useHealthRange } from './RangeFilter';

/** Heart rate the watch measured during workouts. Hidden when no workout came with heart rate. */
export function WorkoutHeartCard() {
  const { t } = useTranslation();
  const { n, date } = useFormat();
  const today = useToday();
  const [range] = useHealthRange();
  const logs = useRecords<WorkoutLog>('workoutLogs', rangeStart(range, today), today);
  const rows = logs.rows
    .filter((w) => w.avgHr)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10);
  if (!rows.length) return null;
  return (
    <Card id="workout-heart">
      <CardHeader title={t('heart.workouts')} />
      <ul className="flex flex-col divide-y divide-line">
        {rows.map((w) => (
          <li key={w.id} className="flex items-start justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block truncate text-small text-ink">{w.name}</span>
              <span className="block text-caption text-muted">
                {date(w.date, { day: 'numeric', month: 'short' })} · {n(w.durationMin)} {t('common.min')}
              </span>
              <ProvenanceTag kind="measured" from={w.deviceName} />
            </span>
            <span className="text-end">
              <span className="block text-body font-semibold text-heart-text tabular-nums">
                {n(w.avgHr!)} {t('heart.bpm')}
              </span>
              {w.maxHr && <span className="block text-caption text-muted">{t('heart.workoutMax', { bpm: n(w.maxHr) })}</span>}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
