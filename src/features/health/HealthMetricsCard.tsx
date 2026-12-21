import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Activity } from 'lucide-react';
import { Card, CardHeader, ProvenanceTag } from '../../components/ui';
import { useRecords } from '../../data/useRecords';
import { useSession } from '../../data/session';
import { useFormat, useToday } from '../../lib/hooks';
import { addDays } from '../../domain/dates';
import { kmToMi } from '../../domain/units';
import { bmi } from '../../domain/calculators';
import { provenanceOf, type Provenance } from '../../domain/provenance';
import type { WeightLog } from '../../domain/models';
import { useUnits } from '../common/useUnits';

/** Daily summary written by the health sync (src/data/healthSync.ts). */
export interface HealthDaily {
  id: string;
  date: string;
  deviceName?: string;
  restingHr?: number;
  hrvMs?: number;
  spo2?: number;
  respRate?: number;
  wristTempC?: number;
  activeKcal?: number;
  activeMin?: number;
  distanceM?: number;
  sleepMin?: number;
  bodyFatPct?: number;
  steps?: number;
  totalKcal?: number;
  heightCm?: number;
  /** Blood pressure from a cuff's app: newest pair of the day. */
  bpSys?: number;
  bpDia?: number;
  bpAt?: number;
}

type Key = 'restingHr' | 'hrvMs' | 'spo2' | 'respRate' | 'wristTempC' | 'steps' | 'distanceM' | 'activeKcal' | 'totalKcal' | 'activeMin' | 'sleepMin' | 'bodyFatPct';
const DEVICE_METRICS: Key[] = ['restingHr', 'hrvMs', 'spo2', 'respRate', 'wristTempC', 'steps', 'distanceM', 'activeKcal', 'totalKcal', 'activeMin', 'sleepMin', 'bodyFatPct'];

/**
 * Body and recovery numbers from the connected health app (phase 5). Each value shows where it came from and when;
 * a metric the user's devices do not provide says "Not available from your device" instead of a made-up number.
 * Only the latest day in the last 14 days is shown, never an average presented as "current".
 */
export function HealthMetricsCard() {
  const { t } = useTranslation();
  const { n, date, dateTime } = useFormat();
  const { wt, prefs } = useUnits();
  const today = useToday();
  const profile = useSession((s) => s.profile);
  const days = useRecords<HealthDaily>('healthDaily', addDays(today, -13), today);
  const weights = useRecords<WeightLog>('weightLogs', addDays(today, -90), today);
  if (days.loading || weights.loading) return null;
  const sorted = [...days.rows].sort((a, b) => b.date.localeCompare(a.date));
  const latest = (k: Key) => sorted.find((d) => typeof d[k] === 'number' && (d[k] as number) > 0);
  const lastWeight = [...weights.rows].sort((a, b) => b.date.localeCompare(a.date))[0];
  const heightCm = profile?.heightCm ?? sorted.find((d) => d.heightCm)?.heightCm;
  const bmiValue = lastWeight && heightCm && lastWeight.kg > 0 ? bmi(lastWeight.kg, heightCm) : null;
  const bp = sorted.find((d) => d.bpSys && d.bpDia);

  const format = (k: Key, v: number) => {
    switch (k) {
      case 'restingHr':
        return `${n(v)} ${t('heart.bpm')}`;
      case 'hrvMs':
        return `${n(v, 1)} ${t('metrics.ms')}`;
      case 'spo2':
      case 'bodyFatPct':
        return `${n(v, 1)}%`;
      case 'respRate':
        return `${n(v, 1)} ${t('metrics.perMin')}`;
      case 'wristTempC':
        return `${n(v, 2)} °C`;
      case 'steps':
        return n(v);
      case 'distanceM':
        return prefs.height === 'ftin' ? `${n(kmToMi(v / 1000), 2)} ${t('steps.mi')}` : `${n(v / 1000, 2)} ${t('steps.km')}`;
      case 'activeKcal':
      case 'totalKcal':
        return `${n(v)} ${t('common.kcal')}`;
      case 'activeMin':
        return `${n(v)} ${t('metrics.min')}`;
      case 'sleepMin':
        return `${n(v / 60, 1)} ${t('common.h')}`;
    }
  };

  const rows: Array<{ id: string; label: string; value: string | null; kind?: Provenance; from?: string; when?: string }> = DEVICE_METRICS.map((k) => {
    const d = latest(k);
    return {
      id: k,
      label: t(`metrics.${k}`),
      value: d ? format(k, d[k] as number) : null,
      kind: 'device' as const,
      from: d?.deviceName,
      when: d ? (d.date === today ? t('heart.today') : date(d.date, { day: 'numeric', month: 'short' })) : undefined,
    };
  });
  // Shown as measured by the cuff, without judging the numbers.
  rows.push({
    id: 'bloodPressure',
    label: t('metrics.bloodPressure'),
    value: bp ? `${n(bp.bpSys!)}/${n(bp.bpDia!)} mmHg` : null,
    kind: 'measured',
    from: bp?.deviceName,
    when: bp?.bpAt ? dateTime(bp.bpAt) : undefined,
  });
  rows.push({
    id: 'weight',
    label: t('metrics.weight'),
    value: lastWeight ? wt(lastWeight.kg) : null,
    kind: lastWeight ? provenanceOf(lastWeight) : undefined,
    when: lastWeight ? date(lastWeight.date, { day: 'numeric', month: 'short' }) : undefined,
  });
  rows.push({ id: 'bmi', label: t('metrics.bmi'), value: bmiValue ? n(bmiValue, 1) : null, kind: 'estimated' });

  const anyDevice = sorted.length > 0;
  return (
    <Card id="health-metrics">
      <CardHeader title={t('metrics.title')} />
      {!anyDevice && (
        <p className="mb-2 flex items-start gap-2 text-small text-muted">
          <Activity className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>
            {t('metrics.connectHint')}{' '}
            <Link to="/settings#devices" className="font-semibold text-primary-text hover:underline">
              {t('devices.title')}
            </Link>
          </span>
        </p>
      )}
      <dl className="flex flex-col divide-y divide-line">
        {rows.map((r) => (
          <div key={r.id} data-metric={r.id} className="flex items-start justify-between gap-3 py-2.5">
            <dt className="min-w-0">
              <span className="block text-small text-ink">{r.label}</span>
              {r.value && r.kind && <ProvenanceTag kind={r.kind} from={r.from} />}
            </dt>
            <dd className="text-end">
              {r.value ? (
                <>
                  <span className="block text-body font-semibold text-ink tabular-nums">{r.value}</span>
                  {r.when && <span className="block text-caption text-muted">{r.when}</span>}
                </>
              ) : (
                <span className="text-caption text-muted" data-unavailable>
                  {r.id === 'bmi' || r.id === 'weight' ? t('metrics.noData') : t('metrics.notAvailable')}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-caption text-muted">{t('metrics.disclaimer')}</p>
    </Card>
  );
}
