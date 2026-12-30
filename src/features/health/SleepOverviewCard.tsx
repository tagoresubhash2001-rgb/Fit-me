import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Moon } from 'lucide-react';
import { BarChart, Button, Card, CardHeader, EmptyState, ProvenanceTag, Skeleton } from '../../components/ui';
import { useRecords } from '../../data/useRecords';
import { addDays, formatMinutes } from '../../domain/dates';
import { provenanceOf } from '../../domain/provenance';
import { rangeStart, seriesFor } from '../../domain/series';
import type { SleepLog } from '../../domain/models';
import { useFormat, useToday } from '../../lib/hooks';
import { useBucketLabel, useHealthRange } from './RangeFilter';

/** Compact Sleep summary inside Health Overview; full logging and history live on `/sleep`. */
export function SleepOverviewCard() {
  const { t } = useTranslation();
  const { n, date, lang } = useFormat();
  const today = useToday();
  const [range] = useHealthRange();
  const bucketLabel = useBucketLabel();
  const from = rangeStart(range, today);
  const logs = useRecords<SleepLog>('sleepLogs', from, today);

  if (logs.loading) {
    return (
      <Card id="sleep-overview-card">
        <Skeleton className="h-36 w-full" />
      </Card>
    );
  }

  const sorted = [...logs.rows].sort((a, b) => b.date.localeCompare(a.date));
  const latest = sorted[0];
  const avg = sorted.length ? sorted.reduce((a, s) => a + s.durationMin, 0) / sorted.length / 60 : null;
  const recent7 = logs.rows.filter((s) => s.date >= addDays(today, -6));

  return (
    <Card id="sleep-overview-card">
      <CardHeader
        title={t('sleep.title')}
        subtitle={avg !== null ? `${t('sleep.average')}: ${n(avg, 1)} ${t('common.h')}` : undefined}
        icon={<Moon className="h-5 w-5 text-sleep" strokeWidth={1.75} />}
        action={
          <Link to="/sleep">
            <Button size="sm" variant="secondary">
              {t('health.sleepSummary.openDetails')}
            </Button>
          </Link>
        }
      />
      {!latest ? (
        <EmptyState
          icon={<Moon className="h-6 w-6" strokeWidth={1.75} />}
          title={t('sleep.empty')}
          description={t('sleep.emptyHint')}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-display font-bold text-ink tabular-nums">
                {n(latest.durationMin / 60, 1)} <span className="text-body font-medium text-muted">{t('common.h')}</span>
              </p>
              <p className="text-caption text-muted">
                {date(latest.date, { weekday: 'short', day: 'numeric', month: 'short' })} ·{' '}
                {formatMinutes(latest.startMinutes, lang)}–{formatMinutes(latest.endMinutes, lang)}
              </p>
            </div>
            <ProvenanceTag kind={provenanceOf(latest)} from={(latest as { deviceName?: string }).deviceName} />
          </div>
          {recent7.length > 0 && (
            <BarChart
              ariaLabel={t('sleep.history')}
              target={7}
              targetLabel={`7 ${t('common.h')}`}
              colorClass="fill-sleep"
              points={seriesFor(range, today, (d) => (logs.rows.find((s) => s.date === d)?.durationMin ?? 0) / 60).map((b) => ({
                label: bucketLabel(b, range),
                value: b.value,
              }))}
              formatValue={(v) => `${n(v, 1)} ${t('common.h')}`}
            />
          )}
        </div>
      )}
    </Card>
  );
}
