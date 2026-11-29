import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Flame, MapPin, Pause, Play, Timer } from 'lucide-react';
import { useSession } from '../data/session';
import { useRecords } from '../data/useRecords';
import { liveElapsed, useLive } from '../data/notify';
import { useToday, useFormat } from '../lib/hooks';
import { sumNutrients } from '../domain/nutrition';
import type { FoodLog } from '../domain/models';
import { formatClock } from '../features/workouts/session';
import { cn } from '../components/ui';

/**
 * Nova Bar (PRD section 7): a floating pill with live activity. The running workout (timer, GPS distance, pause and
 * resume) when there is one, otherwise calories left today. On Android the same live activity is shown as an ongoing
 * notification (src/app/NotificationsSync.tsx), so the two always agree. Real data only.
 */
export function NovaBar() {
  const { t } = useTranslation();
  const { n } = useFormat();
  const navigate = useNavigate();
  const profile = useSession((s) => s.profile);
  const today = useToday();
  const food = useRecords<FoodLog>('foodLogs', today, today);
  const live = useLive((s) => s.live);
  const handlers = useLive((s) => s.handlers);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!live || live.paused) return;
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [live]);

  if (!profile) return null;
  if (live) {
    return (
      <div className="sticky top-[68px] z-30 flex justify-center px-4 pt-2" id="nova-bar" data-state={live.paused ? 'paused' : 'active'}>
        <div className="flex items-center gap-1 rounded-full bg-ink py-1 ps-1 pe-1 text-small font-semibold text-canvas shadow-float">
          <button type="button" onClick={() => navigate('/workouts')} className="flex min-h-10 items-center gap-2 rounded-full px-3" aria-live="polite">
            <span className={cn('h-2 w-2 rounded-full', live.paused ? 'bg-accent' : 'bg-primary motion-safe:animate-pulse')} aria-hidden />
            {live.kind === 'route' ? <MapPin className="h-4 w-4" strokeWidth={1.75} aria-hidden /> : <Timer className="h-4 w-4" strokeWidth={1.75} aria-hidden />}
            <span className="max-w-[9rem] truncate">{live.paused ? t('live.paused') : live.title}</span>
            <span className="tabular-nums">{formatClock(liveElapsed(live))}</span>
            {live.distanceKm !== undefined && <span className="tabular-nums text-canvas/80">{t('live.distance', { km: n(live.distanceKm, 2) })}</span>}
          </button>
          {handlers && (
            <button
              type="button"
              onClick={() => (live.paused ? handlers.resume(Date.now()) : handlers.pause(Date.now()))}
              aria-label={live.paused ? t('live.resume') : t('live.pause')}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-canvas/15 transition-transform active:scale-95"
            >
              {live.paused ? <Play className="h-4 w-4" strokeWidth={1.75} /> : <Pause className="h-4 w-4" strokeWidth={1.75} />}
            </button>
          )}
        </div>
      </div>
    );
  }
  if (food.loading) return null;
  const eaten = sumNutrients(food.rows.map((r) => r.nutrients)).calories;
  const left = profile.targets.calories - eaten;
  return (
    <div className="flex justify-center px-4 pt-3">
      <button
        type="button"
        onClick={() => navigate('/food')}
        className="flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-small text-ink shadow-card"
      >
        <Flame className="h-4 w-4 text-accent" strokeWidth={1.75} />
        <span className="tabular-nums font-semibold">{n(Math.abs(left))}</span>
        <span className="text-muted">
          {t('common.kcal')} {left >= 0 ? t('common.left') : t('common.over')}
        </span>
      </button>
    </div>
  );
}
