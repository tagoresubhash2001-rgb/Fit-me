import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Brain } from 'lucide-react';
import { Badge, Card, CardHeader, EmptyState, LineChart, ProvenanceTag } from '../../components/ui';
import { useRecords } from '../../data/useRecords';
import { useFormat, useToday } from '../../lib/hooks';
import { addDays } from '../../domain/dates';
import { rangeStart } from '../../domain/series';
import { stressMissingReason, stressSeries, type StressDay } from '../../domain/stress';
import { useHealthRange } from './RangeFilter';

const TONE = { low: 'primary', moderate: 'neutral', high: 'accent' } as const;

/**
 * Stress from real watch data only: a measured level when the device provides one, otherwise an estimate from HRV
 * against the person's own usual, always labelled "Estimated". No value is shown for a day without data.
 */
export function StressCard() {
  const { t } = useTranslation();
  const { n, date } = useFormat();
  const today = useToday();
  const [range] = useHealthRange();
  // The estimate needs up to 14 earlier days, so read them in front of the chart range.
  const from = addDays(rangeStart(range, today), -14);
  const days = useRecords<StressDay & { id: string }>('healthDaily', from, today);
  if (days.loading) return null;
  const series = stressSeries(days.rows);
  const shown = series.filter((p) => p.date >= rangeStart(range, today));
  const latest = series[series.length - 1];
  return (
    <Card id="stress-card">
      <CardHeader title={t('stress.title')} />
      {!latest ? (
        <EmptyState
          icon={<Brain className="h-6 w-6" strokeWidth={1.75} />}
          title={t('stress.emptyTitle')}
          description={t(`stress.missing.${stressMissingReason(days.rows)}`)}
        />
      ) : (
        <>
          <div className="flex items-baseline gap-2">
            <span id="stress-score" className="text-display font-bold text-ink tabular-nums">
              {n(latest.score)}
            </span>
            <span className="text-small text-muted">/ 100</span>
            <Badge tone={TONE[latest.level]}>{t(`stress.level.${latest.level}`)}</Badge>
          </div>
          <p className="text-caption text-muted">{latest.date === today ? t('heart.today') : date(latest.date)}</p>
          <ProvenanceTag kind={latest.kind === 'measured' ? 'measured' : 'estimated'} from={latest.kind === 'measured' ? latest.source : t('stress.fromHrv')} />
          <p className="mt-2 text-small text-ink">{t(`stress.insight.${latest.level}`)}</p>
          {shown.length > 1 && (
            <div id="stress-history" className="mt-3">
              <LineChart ariaLabel={t('stress.history')} points={shown.map((p) => ({ label: date(p.date), value: p.score }))} />
              <p className="text-caption text-muted">{t('stress.history')}</p>
            </div>
          )}
          {latest.kind === 'estimated' && <p className="mt-2 text-caption text-muted">{t('stress.estimateNote')}</p>}
        </>
      )}
      <Link
        id="stress-breathe"
        to="/breathe"
        className="mt-3 inline-flex min-h-11 items-center rounded-button border border-line px-4 text-small font-semibold text-ink hover:bg-raised"
      >
        {t('stress.breathe')}
      </Link>
    </Card>
  );
}
