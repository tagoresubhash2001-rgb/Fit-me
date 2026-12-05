import React from 'react';
import { useTranslation } from 'react-i18next';
import { HeartPulse } from 'lucide-react';
import { Card, CardHeader, EmptyState, LineChart, ProvenanceTag } from '../../components/ui';
import { useRecords } from '../../data/useRecords';
import { useFormat, useToday } from '../../lib/hooks';
import { addDays } from '../../domain/dates';
import { Link } from 'react-router-dom';
import { useSession } from '../../data/session';
import { ageOn } from '../../domain/dob';
import { estimatedMaxHr, hrZones, hrvVsBaseline } from '../../domain/heart';

/** Daily heart rate summary written by the health sync (healthDaily, source device). */
interface HealthDaily {
  id: string;
  date: string;
  heartRateAvg?: number;
  heartRateMin?: number;
  heartRateMax?: number;
  restingHr?: number;
  hrvMs?: number;
  deviceName?: string;
}

/** Heart rate from Health Connect / Apple Health: latest day's resting, average and range, and a 7-day trend. */
export function HeartRateCard() {
  const { t } = useTranslation();
  const { n, date } = useFormat();
  const today = useToday();
  const from = addDays(today, -29);
  const profile = useSession((s) => s.profile);
  const age = profile?.birthDate ? ageOn(profile.birthDate, today) : profile?.birthYear ? Number(today.slice(0, 4)) - profile.birthYear : null;
  const zones = hrZones(estimatedMaxHr(age));
  const days = useRecords<HealthDaily>('healthDaily', from, today);
  const withHr = days.rows.filter((d) => d.heartRateAvg || d.restingHr).sort((a, b) => a.date.localeCompare(b.date));
  const latest = withHr[withHr.length - 1];
  const week = withHr.filter((d) => d.date >= addDays(today, -6));
  const hrvDays = days.rows.filter((d) => d.hrvMs).sort((a, b) => a.date.localeCompare(b.date));
  const hrvLatest = hrvDays[hrvDays.length - 1];
  const hrvTrend = hrvLatest ? hrvVsBaseline(hrvLatest.hrvMs, hrvDays.slice(0, -1).map((d) => d.hrvMs!)) : null;
  if (days.loading) return null;
  return (
    <Card id="heart-rate-card">
      <CardHeader title={t('heart.title')} />
      {!latest ? (
        <EmptyState
          icon={<HeartPulse className="h-6 w-6" strokeWidth={1.75} />}
          title={t('heart.emptyTitle')}
          description={t('heart.emptyBody')}
        />
      ) : (
        <>
          <p className="text-caption text-muted">{latest.date === today ? t('heart.today') : date(latest.date)}</p>
          {/* Daily summary calculated by the health app from the watch's samples. */}
          <ProvenanceTag kind="device" from={latest.deviceName} className="mb-3" />
          <dl className="grid grid-cols-3 gap-2">
            {[
              ['heart.resting', latest.restingHr],
              ['heart.average', latest.heartRateAvg],
              [
                'heart.range',
                latest.heartRateMin && latest.heartRateMax ? `${n(latest.heartRateMin)}–${n(latest.heartRateMax)}` : undefined,
              ],
            ].map(([k, v]) => (
              <div key={k as string} className="rounded-input bg-raised p-3">
                <dt className="text-caption text-muted">{t(k as string)}</dt>
                <dd className="text-body font-bold whitespace-nowrap text-heart-text tabular-nums sm:text-title">
                  {v === undefined || v === null ? '—' : typeof v === 'number' ? n(v) : v}
                  <span className="ms-1 text-caption font-medium text-muted">{t('heart.bpm')}</span>
                </dd>
              </div>
            ))}
          </dl>
          {week.length > 1 && (
            <div className="mt-3">
              <LineChart
                ariaLabel={t('heart.trend')}
                points={week.map((d) => ({ label: date(d.date), value: d.restingHr ?? d.heartRateAvg ?? 0 }))}
              />
              <p className="text-caption text-muted">{t('heart.trend')}</p>
            </div>
          )}
          {hrvLatest && (
            <div id="hrv-card" className="mt-3 rounded-input bg-raised p-3">
              <p className="text-small font-semibold text-ink">
                {t('heart.hrv')}: <span className="tabular-nums">{n(hrvLatest.hrvMs!, 1)}</span> {t('metrics.ms')}
              </p>
              <ProvenanceTag kind="device" from={hrvLatest.deviceName} />
              <p className="mt-1 text-small text-muted">{hrvTrend ? t(`heart.hrvTrend.${hrvTrend}`) : t('heart.hrvNeedDays')}</p>
              {hrvTrend === 'lower' && (
                <Link to="/yoga" className="mt-1 inline-block text-small font-semibold text-primary-text hover:underline">
                  {t('heart.breathe')}
                </Link>
              )}
              <p className="mt-1 text-caption text-muted">{t('heart.hrvNote')}</p>
            </div>
          )}
        </>
      )}
      {zones.length > 0 && (
        <details id="hr-zones" className="mt-3">
          <summary className="cursor-pointer text-small font-semibold text-ink">{t('heart.zones')}</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {zones.map((z) => (
              <li key={z.zone} className="flex justify-between text-small">
                <span className="text-ink">{t(`heart.zone.${z.zone}`)}</span>
                <span className="text-muted tabular-nums">
                  {n(z.min)}–{n(z.max)} {t('heart.bpm')}
                </span>
              </li>
            ))}
          </ul>
          <ProvenanceTag kind="estimated" />
          <p className="text-caption text-muted">{t('heart.zonesNote')}</p>
        </details>
      )}
    </Card>
  );
}
