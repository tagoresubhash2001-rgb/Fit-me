import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HeartPulse } from 'lucide-react';
import { Badge, BarChart, Card, CardHeader, EmptyState, LineChart, ProvenanceTag } from '../../components/ui';
import { useRecords } from '../../data/useRecords';
import { useFormat, useToday } from '../../lib/hooks';
import { addDays } from '../../domain/dates';
import { Link } from 'react-router-dom';
import { useSession } from '../../data/session';
import { ageOn } from '../../domain/dob';
import { estimatedMaxHr, heartSeriesKey, hrZones, hrvVsBaseline, latestReading, readingState, type HeartDay } from '../../domain/heart';
import type { HourHeart } from '../../domain/healthSync';
import { rangeStart, seriesFor } from '../../domain/series';
import { useBucketLabel, useHealthRange } from './RangeFilter';

/** Daily heart rate summary written by the health sync (healthDaily, source device). */
interface HealthDaily extends HeartDay {
  id: string;
  hrvMs?: number;
  hourlyHr?: HourHeart[];
}

/**
 * Heart rate from Health Connect / Apple Health: the newest single reading with its time, the latest day's resting,
 * average and range, and a history chart for the selected range (7 / 30 / 90 days / a year). Nothing is shown as a
 * number when the device sent no data.
 */
export function HeartRateCard() {
  const { t } = useTranslation();
  const { n, date, dateTime } = useFormat();
  const today = useToday();
  const [range] = useHealthRange();
  const bucketLabel = useBucketLabel();
  // HRV needs 5 earlier days for its baseline, so read at least 30 days.
  const from = range < 30 ? addDays(today, -29) : rangeStart(range, today);
  const profile = useSession((s) => s.profile);
  const age = profile?.birthDate ? ageOn(profile.birthDate, today) : profile?.birthYear ? Number(today.slice(0, 4)) - profile.birthYear : null;
  const zones = hrZones(estimatedMaxHr(age));
  const days = useRecords<HealthDaily>('healthDaily', from, today);
  const withHr = days.rows.filter((d) => d.heartRateAvg || d.restingHr).sort((a, b) => a.date.localeCompare(b.date));
  const latest = withHr[withHr.length - 1];
  const reading = latestReading(days.rows);
  const inRange = withHr.filter((d) => d.date >= rangeStart(range, today));
  const seriesKey = heartSeriesKey(inRange);
  const byDay = new Map(inRange.map((d) => [d.date, seriesKey ? (d[seriesKey] ?? 0) : 0]));
  const series = seriesKey ? seriesFor(range, today, (d) => byDay.get(d) ?? 0).filter((b) => b.value > 0) : [];
  const hrvDays = days.rows.filter((d) => d.hrvMs).sort((a, b) => a.date.localeCompare(b.date));
  const hrvLatest = hrvDays[hrvDays.length - 1];
  const hrvTrend = hrvLatest ? hrvVsBaseline(hrvLatest.hrvMs, hrvDays.slice(0, -1).map((d) => d.hrvMs!)) : null;
  const [openedAt] = useState(() => Date.now());
  const state = readingState(reading?.at, openedAt);
  // The newest day with hourly numbers (today or yesterday). An hour without readings stays empty.
  const hourlyDay = [...days.rows].filter((d) => d.hourlyHr?.length).sort((a, b) => b.date.localeCompare(a.date))[0];
  const byHour = new Map((hourlyDay?.hourlyHr ?? []).map((h) => [h.hour, h.avg]));
  if (days.loading) return null;
  return (
    <Card id="heart-rate-card">
      <CardHeader title={t('heart.title')} />
      {!latest && !reading ? (
        <EmptyState
          icon={<HeartPulse className="h-6 w-6" strokeWidth={1.75} />}
          title={t('heart.emptyTitle')}
          description={t('heart.emptyBody')}
        />
      ) : (
        <>
          {reading && (
            <div id="heart-latest" className="mb-3 flex items-baseline gap-2">
              <span className="text-display font-bold text-heart-text tabular-nums">{n(reading.bpm)}</span>
              <span className="text-small text-muted">{t('heart.bpm')}</span>
              <Badge className="ms-auto" tone={state === 'latest' ? 'primary' : 'neutral'}>
                <span data-reading-state={state}>{t(`heart.state.${state}`)}</span>
              </Badge>
            </div>
          )}
          {reading && (
            <div className="mb-3">
              <p className="text-caption text-muted">{t('heart.latestAt', { when: dateTime(reading.at) })}</p>
              <ProvenanceTag kind="measured" from={reading.source} />
            </div>
          )}
          {latest && (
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
            </>
          )}
          {hourlyDay && (
            <div id="heart-hourly" className="mt-3">
              <BarChart
                ariaLabel={t('heart.byHour')}
                colorClass="fill-heart"
                points={Array.from({ length: 24 }, (_, h) => ({ label: String(h), value: byHour.get(h) ?? 0 }))}
                formatValue={(v) => `${n(Math.round(v))} ${t('heart.bpm')}`}
              />
              <p className="text-caption text-muted">
                {t('heart.byHour')} · {hourlyDay.date === today ? t('heart.today') : date(hourlyDay.date)}. {t('heart.byHourNote')}
              </p>
            </div>
          )}
          {series.length > 1 && (
            <div id="heart-history" className="mt-3">
              <LineChart
                ariaLabel={t('heart.history', { what: t(seriesKey === 'restingHr' ? 'heart.resting' : 'heart.average') })}
                points={series.map((b) => ({ label: bucketLabel(b, range), value: Math.round(b.value) }))}
              />
              <p className="text-caption text-muted">{t('heart.history', { what: t(seriesKey === 'restingHr' ? 'heart.resting' : 'heart.average') })}</p>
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
                <Link to="/breathe" className="mt-1 inline-block text-small font-semibold text-primary-text hover:underline">
                  {t('heart.breathe')}
                </Link>
              )}
              <p className="mt-1 text-caption text-muted">{t('heart.hrvNote')}</p>
            </div>
          )}
        </>
      )}
      <p className="mt-3 text-caption text-muted">{t('heart.notLive')}</p>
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
