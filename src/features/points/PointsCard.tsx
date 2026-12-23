import React, { useEffect, useState } from 'react';
import { track } from '../../lib/track';
import { useTranslation } from 'react-i18next';
import { Award, Check, ChevronRight } from 'lucide-react';
import { Card, CountUp, EmptyState, Sheet, Skeleton, toast } from '../../components/ui';
import { POINT_RULES, POINT_VALUES, requestPointsClaim, usePointNews, usePoints, type PointRule } from '../../data/points';
import { useFormat, useToday } from '../../lib/hooks';
import { addDays } from '../../domain/dates';

/** Checks for new points when FitMe opens or comes back to the front, and says thank you once when some arrive. */
export function PointsSync() {
  const { t } = useTranslation();
  const news = usePointNews((s) => s.news);
  const clear = usePointNews((s) => s.set);
  useEffect(() => {
    requestPointsClaim(2500);
    const onVisible = () => document.visibilityState === 'visible' && requestPointsClaim(2500);
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  useEffect(() => {
    if (!news.length) return;
    const total = news.reduce((a, n) => a + n.points, 0);
    track('points_earned');
    if (news.some((n) => n.rule === 'water_goal')) track('daily_goal_completed', { goal: 'water' });
    if (news.some((n) => n.rule === 'steps_goal')) track('daily_goal_completed', { goal: 'steps' });
    toast(t('points.earnedToast', { count: total, what: news.map((n) => t(`points.rule.${n.rule}`)).join(', ') }), 'success');
    clear([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one message per batch of awards
  }, [news]);
  return null;
}

/** Home tile and the Points sheet: balance, what earns points, and the history kept by the server. */
export function PointsCard({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { n, date } = useFormat();
  const today = useToday();
  const points = usePoints();
  const [open, setOpen] = useState(false);
  const earnedOn = (rule: PointRule, d: string) => points.entries.some((e) => e.rule === rule && e.date === d);
  const todayTotal = points.entries.filter((e) => e.date === today).reduce((a, e) => a + e.points, 0);
  const weekDone = points.entries.some((e) => e.rule === 'steady_week' && e.date >= addDays(today, -6));
  return (
    <>
      <Card id="card-points" onPress={() => setOpen(true)} pressLabel={t('points.title')} className={`flex min-w-0 flex-col gap-2 ${className ?? ''}`}>
        <div className="flex items-center justify-between gap-2 text-muted">
          <span className="flex min-w-0 items-center gap-2">
            <Award className="h-[18px] w-[18px] shrink-0 text-primary-text" strokeWidth={1.75} />
            <span className="min-w-0 text-small font-medium leading-tight text-ink">{t('points.title')}</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 rtl:rotate-180" strokeWidth={1.75} />
        </div>
        {points.loading ? (
          <Skeleton className="h-7 w-16" />
        ) : (
          <div id="points-balance" className="text-title text-ink tabular-nums">
            <CountUp value={points.balance} format={(v) => n(Math.round(v))} />
          </div>
        )}
        <div className="text-small text-muted">{points.unavailable ? t('points.unavailable') : todayTotal ? t('points.today', { count: todayTotal }) : t('points.todayNone')}</div>
      </Card>
      <Sheet open={open} onClose={() => setOpen(false)} closeLabel={t('common.close')} title={t('points.title')}>
        <div className="flex flex-col gap-5">
          <div className="rounded-2xl bg-raised p-4">
            <p className="text-caption text-muted">{t('points.balance')}</p>
            <p className="text-display text-ink tabular-nums">{n(points.balance)}</p>
            <p className="text-small text-muted">{t('points.what')}</p>
          </div>
          <section aria-labelledby="points-how">
            <h3 id="points-how" className="mb-2 text-body font-semibold text-ink">
              {t('points.how')}
            </h3>
            <ul id="points-rules" className="flex flex-col divide-y divide-line">
              {POINT_RULES.map((rule) => {
                const done = rule === 'steady_week' ? weekDone : earnedOn(rule, today);
                return (
                  <li key={rule} className="flex items-center gap-3 py-2.5" data-rule={rule} data-done={done || undefined}>
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${done ? 'bg-primary text-on-primary' : 'border border-line text-transparent'}`} aria-hidden>
                      <Check className="h-4 w-4" strokeWidth={2.5} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-body text-ink">{t(`points.rule.${rule}`)}</span>
                      <span className="block text-caption text-muted">{done ? t(rule === 'steady_week' ? 'points.doneWeek' : 'points.doneToday') : t(`points.hint.${rule}`)}</span>
                    </span>
                    <span className="shrink-0 text-body font-semibold text-ink tabular-nums">+{n(POINT_VALUES[rule])}</span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-caption text-muted">{t('points.fair')}</p>
          </section>
          <section aria-labelledby="points-history">
            <h3 id="points-history" className="mb-2 text-body font-semibold text-ink">
              {t('points.history')}
            </h3>
            {points.entries.length === 0 ? (
              <EmptyState title={t('points.emptyTitle')} description={t('points.emptyBody')} />
            ) : (
              <ul id="points-ledger" className="flex flex-col divide-y divide-line">
                {points.entries.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate text-body text-ink">{t(`points.rule.${e.rule}`, { defaultValue: e.rule })}</span>
                      <span className="block text-caption text-muted">{e.date ? date(e.date) : ''}</span>
                    </span>
                    <span className="shrink-0 text-body font-semibold text-primary-text tabular-nums">+{n(e.points)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="text-caption text-muted">{t('points.future')}</p>
        </div>
      </Sheet>
    </>
  );
}
