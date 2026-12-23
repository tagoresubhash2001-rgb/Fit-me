import React, { useEffect, useMemo, useRef, useState } from 'react';
import { track } from '../../lib/track';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Button, IconButton, Sheet, Skeleton, cn, toast } from '../../components/ui';
import { createRecords, softDeleteMany, today } from '../../data/records';
import { loadFoodHistory, useFoodHistoryStore } from '../../data/foodHistory';
import { useAllRecords } from '../../data/useRecords';
import { addDays } from '../../domain/dates';
import { amountText, copyOf, frequentFoods, pastDays, pastMeals, recentFoods, type FoodSnapshot, type MealTarget } from '../../domain/foodHistory';
import { sumNutrients } from '../../domain/nutrition';
import { useFormat } from '../../lib/hooks';

/** A favourite keeps the food and the amount it was saved with (users/{uid}/favoriteFoods). */
export type FavoriteFood = FoodSnapshot & { id: string };
export const useFavorites = () => useAllRecords<FavoriteFood>('favoriteFoods', 200);

/** Name of a meal: the user's own name, or the translated slot. */
export function useMealName() {
  const { t } = useTranslation();
  return (m: MealTarget) => (m.mealId ? m.mealName || t('slots.other') : t(`slots.${m.slot}`));
}

/** Adds copies as new entries in one write, with undo. A second tap while the first is running does nothing. */
export function useCopyEntries(date: string) {
  const { t } = useTranslation();
  const running = useRef(false);
  return async (entries: Array<FoodSnapshot & MealTarget>, message: string) => {
    if (running.current || !entries.length) return false;
    running.current = true;
    try {
      const ids = await createRecords('foodLogs', entries, { date });
      track('food_repeated');
      toast(message, 'success', { label: t('common.undo'), onClick: () => void softDeleteMany('foodLogs', ids) });
      return true;
    } finally {
      // Long enough to swallow a double tap, short enough to log the same food twice on purpose.
      setTimeout(() => (running.current = false), 600);
    }
  };
}

function useDayLabel() {
  const { t } = useTranslation();
  const { date: fmt } = useFormat();
  return (d: string) => (d === today() ? t('common.today') : d === addDays(today(), -1) ? t('common.yesterday') : fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }));
}

type View = 'recent' | 'frequent' | 'favorites' | 'meals';

/** Recent, often eaten, favourite foods and past meals: shown while the search box is empty. */
export function HistoryPanel({ target, date, onPick, onDone }: { target: MealTarget; date: string; onPick: (f: FoodSnapshot) => void; onDone: () => void }) {
  const { t } = useTranslation();
  const { n } = useFormat();
  const mealName = useMealName();
  const dayLabel = useDayLabel();
  const copy = useCopyEntries(date);
  const [view, setView] = useState<View>('recent');
  const h = useFoodHistoryStore();
  const favorites = useFavorites();
  useEffect(() => {
    void loadFoodHistory();
  }, []);

  const foods = useMemo(
    () => (view === 'recent' ? recentFoods(h.rows) : view === 'frequent' ? frequentFoods(h.rows) : []).map((f) => ({ key: f.key, food: f.last as FoodSnapshot, times: f.times })),
    [view, h.rows],
  );
  const list = view === 'favorites' ? favorites.rows.map((f) => ({ key: f.id, food: f as FoodSnapshot, times: 0 })) : foods;
  const meals = useMemo(() => (view === 'meals' ? pastMeals(h.rows, date) : []), [view, h.rows, date]);
  const loading = view === 'favorites' ? favorites.loading : h.loading && !h.rows.length;
  const failed = view === 'favorites' ? !!favorites.error : h.error;
  const empty = { recent: t('food.noRecent'), frequent: t('food.noFrequent'), favorites: t('food.noFavorites'), meals: t('food.noPastMeals') }[view];

  return (
    <section aria-label={t('food.historyTabs')} className="flex flex-col gap-3" id="food-history">
      <div role="group" aria-label={t('food.historyTabs')} className="flex flex-wrap gap-2">
        {(
          [
            ['recent', t('food.recent')],
            ['frequent', t('food.frequent')],
            ['favorites', t('food.favorites')],
            ['meals', t('food.copyMeal')],
          ] as Array<[View, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className={cn(
              'min-h-10 rounded-full border px-3.5 text-small font-medium transition-colors duration-150 active:scale-95',
              view === id ? 'border-primary bg-primary-subtle text-primary-text' : 'border-line bg-surface text-ink hover:bg-raised',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {loading && (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      )}
      {!loading && failed && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-small text-danger-text">{t('errors.loadFailed')}</p>
          {view !== 'favorites' && (
            <Button size="sm" variant="secondary" onClick={() => void loadFoodHistory()}>
              {t('common.retry')}
            </Button>
          )}
        </div>
      )}
      {!loading && !failed && !(view === 'meals' ? meals.length : list.length) && <p className="text-small text-muted">{empty}</p>}
      {view !== 'meals' && list.length > 0 && (
        <ul className="flex flex-col divide-y divide-line">
          {list.map(({ key, food, times }) => (
            <li key={key} className="flex items-center gap-2">
              <button type="button" onClick={() => onPick(food)} className="min-w-0 flex-1 py-2.5 text-start hover:bg-raised">
                <span className="block truncate text-body text-ink">{food.name}</span>
                <span className="block truncate text-caption text-muted">
                  {amountText(food, n)} · {n(food.nutrients.calories)} {t('common.kcal')}
                  {view === 'frequent' ? ` · ${t('food.timesEaten', { times: n(times) })}` : ''}
                </span>
              </button>
              <IconButton
                label={t('food.addAgain', { name: food.name })}
                onClick={() => void copy([copyOf(food, target)], t('food.logged', { name: food.name, slot: mealName(target) }))}
              >
                <Plus className="h-5 w-5 text-primary-text" strokeWidth={1.75} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {view === 'meals' && meals.length > 0 && (
        <ul className="flex flex-col divide-y divide-line">
          {meals.map((m) => (
            <li key={m.key} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body text-ink">
                  {mealName(m)} · {dayLabel(m.date)}
                </span>
                <span className="block truncate text-caption text-muted">
                  {n(sumNutrients(m.items.map((i) => i.nutrients)).calories)} {t('common.kcal')} · {m.items.map((i) => i.name).join(', ')}
                </span>
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const ok = await copy(m.items.map((i) => copyOf(i, target)), t('food.copied', { items: t('food.itemCount', { count: m.items.length }), slot: mealName(target) }));
                  if (ok) onDone();
                }}
              >
                {t('food.copy')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {view !== 'favorites' && h.more && h.rows.length > 0 && (
        <Button variant="ghost" loading={h.loading} onClick={() => void loadFoodHistory(true)}>
          {t('food.showOlder')}
        </Button>
      )}
    </section>
  );
}

/** Copies every food of an earlier day into the open day, each in the same meal and at the same time as before. */
export function CopyDaySheet({ open, date, onClose }: { open: boolean; date: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { n } = useFormat();
  const dayLabel = useDayLabel();
  const copy = useCopyEntries(date);
  const h = useFoodHistoryStore();
  useEffect(() => {
    void loadFoodHistory();
  }, []);
  const days = useMemo(() => pastDays(h.rows, date), [h.rows, date]);
  return (
    <Sheet open={open} onClose={onClose} closeLabel={t('common.close')} title={t('food.copyDay')}>
      <div className="flex flex-col gap-3">
        <p className="text-small text-muted">{t('food.copyDayHint')}</p>
        {h.loading && !days.length && <Skeleton className="h-14" />}
        {h.error && <p className="text-small text-danger-text">{t('errors.loadFailed')}</p>}
        {!h.loading && !h.error && !days.length && <p className="text-small text-muted">{t('food.noPastMeals')}</p>}
        <ul className="flex flex-col divide-y divide-line">
          {days.map((d) => {
            const items = t('food.itemCount', { count: d.items.length });
            return (
              <li key={d.date} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body text-ink">{dayLabel(d.date)}</span>
                  <span className="block truncate text-caption text-muted">
                    {n(sumNutrients(d.items.map((i) => i.nutrients)).calories)} {t('common.kcal')} · {items}
                  </span>
                </span>
                <Button
                  size="sm"
                  onClick={async () => {
                    const entries = d.items.map((i) => ({ ...copyOf(i), ...(i.timeMinutes !== undefined ? { timeMinutes: i.timeMinutes } : {}) }));
                    if (await copy(entries, t('food.dayCopied', { items }))) onClose();
                  }}
                >
                  {t('food.copy')}
                </Button>
              </li>
            );
          })}
        </ul>
      </div>
    </Sheet>
  );
}
