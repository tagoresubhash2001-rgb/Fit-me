import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Plus, Trash2, Lock, AlertTriangle, Calculator, Camera, Heart, ScanBarcode } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ScanFood } from './ScanFood';
import { BarcodeScan } from './BarcodeScan';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../lib/firebase';
import { useFeatures } from '../../data/appConfig';
import { Button, Card, EmptyState, IconButton, Input, Sheet, Skeleton, Tabs, Badge, SwipeRow, cn, toast } from '../../components/ui';
import { AllergyWarning, QuantityEditor, quantityResult, useUnitOptions, type QuantityState } from './QuantityEditor';
import { matchAllergens, matchRestrictions } from '../../domain/allergens';
import { densityFor, withLoggedUnit } from '../../domain/quantity';
import { copyOf, foodFromLog, snapshot, targetFields, type FoodSnapshot, type MealTarget } from '../../domain/foodHistory';
import { HistoryPanel, useCopyEntries, useFavorites, useMealName } from './HistoryPanel';
import {
  searchFoods,
  searchFoodsPage,
  customToFoodItem,
  estimateFoodWithAi,
  type AiFoodEstimate,
  type FoodSearchPage,
} from '../../data/foods';
import { createRecord, replaceRecord, softDelete, restore, updateRecord } from '../../data/records';
import { reportError } from '../../lib/errors';
import { useAllRecords } from '../../data/useRecords';
import { useCanUse, useSession } from '../../data/session';
import { displayName, isLikelyDuplicate, isUncooked, scaleNutrients, sumNutrients, type FoodItem } from '../../domain/nutrition';
import type { FoodLog, MealSlot, Nutrients } from '../../domain/models';
import { useFormat } from '../../lib/hooks';

type Mode = 'search' | 'saved' | 'recipes' | 'manual' | 'scan' | 'barcode';
interface SavedMeal {
  id: string;
  name: string;
  items: FoodSnapshot[];
}
interface Recipe {
  id: string;
  name: string;
  servings: number;
  ingredients: Array<{ foodId: string; name: string; grams: number; nutrients: Nutrients }>;
  perServing: Nutrients;
  gramsPerServing: number;
}
interface CustomFood {
  id: string;
  name: string;
  servingLabel: string;
  grams: number | null;
  nutrients: Nutrients;
}

export function NutrientRows({ n, showMicros }: { n: Nutrients; showMicros: boolean }) {
  const { t } = useTranslation();
  const { n: fmt } = useFormat();
  const rows: Array<[string, string]> = [
    [t('onboarding.calories'), `${fmt(n.calories)} ${t('common.kcal')}`],
    [t('onboarding.protein'), `${fmt(n.proteinG, 1)} ${t('common.g')}`],
    [t('onboarding.carbs'), `${fmt(n.carbsG, 1)} ${t('common.g')}`],
    [t('onboarding.fat'), `${fmt(n.fatG, 1)} ${t('common.g')}`],
    [t('onboarding.fiber'), `${fmt(n.fiberG, 1)} ${t('common.g')}`],
  ];
  return (
    <div className="flex flex-col gap-2">
      <dl className="grid grid-cols-2 gap-2">
        {rows.map(([k, v]) => (
          <div key={k} className="rounded-input bg-raised px-3 py-2">
            <dt className="text-caption text-muted">{k}</dt>
            <dd className="text-body font-semibold text-ink tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {showMicros ? (
        (n.sugarG !== undefined || n.sodiumMg !== undefined) && (
          <dl className="grid grid-cols-2 gap-2">
            {n.sugarG !== undefined && (
              <div className="rounded-input bg-raised px-3 py-2">
                <dt className="text-caption text-muted">{t('food.sugar')}</dt>
                <dd className="text-body font-semibold text-ink tabular-nums">{`${fmt(n.sugarG, 1)} ${t('common.g')}`}</dd>
              </div>
            )}
            {n.sodiumMg !== undefined && (
              <div className="rounded-input bg-raised px-3 py-2">
                <dt className="text-caption text-muted">{t('food.sodium')}</dt>
                <dd className="text-body font-semibold text-ink tabular-nums">{`${fmt(n.sodiumMg)} mg`}</dd>
              </div>
            )}
          </dl>
        )
      ) : (
        <p className="flex items-center gap-2 text-caption text-muted">
          <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          {t('food.microsLocked')}
        </p>
      )}
    </div>
  );
}

const density = (f: FoodItem) => {
  const d = densityFor(f);
  return d ? { density: Math.round(d.gPerMl * 1000) / 1000 } : {};
};

/** Strips micronutrients for Free users before saving (Premium data is computed but not stored or shown). */
function forPlan(n: Nutrients, premium: boolean): Nutrients {
  if (premium) return n;
  const { sugarG: _s, sodiumMg: _n, ...rest } = n;
  return rest;
}

type Picked = { food: FoodItem & { density?: number }; /** The amount used last time, when picked from the history. */ last?: FoodSnapshot };

/** What gets saved for a food and an amount: enough to show, edit and copy the entry later without the database. */
function entryFor(food: Picked['food'], name: string, r: ReturnType<typeof quantityResult>, premium: boolean): FoodSnapshot {
  return {
    foodId: food.id.startsWith('name:') ? null : food.id,
    name,
    servingLabel: r.option.label,
    servings: r.quantity,
    grams: r.grams,
    nutrients: forPlan(r.nutrients, premium),
    foodSource: food.source,
    ...(food.imageUrl ? { imageUrl: food.imageUrl } : {}),
    per100g: forPlan(food.per100g, premium),
    unitId: r.option.id,
    unitGrams: r.option.grams,
    ...density(food),
    servingsOptions: food.servings.slice(0, 8).map(({ label, grams }) => ({ label, grams })),
  };
}

/** Heart button: keeps the food with the amount shown, or removes it. */
function FavoriteButton({ entry }: { entry: FoodSnapshot }) {
  const { t } = useTranslation();
  const favorites = useFavorites();
  const saved = favorites.rows.find((f) => (entry.foodId ? f.foodId === entry.foodId : !f.foodId && f.name === entry.name));
  return (
    <IconButton
      label={saved ? t('food.favoriteRemove') : t('food.favoriteAdd')}
      aria-pressed={!!saved}
      disabled={favorites.loading}
      onClick={() => void (saved ? softDelete('favoriteFoods', saved.id) : createRecord('favoriteFoods', entry))}
    >
      <Heart className={cn('h-5 w-5', saved ? 'fill-current text-danger-text' : 'text-muted')} strokeWidth={1.75} />
    </IconButton>
  );
}

function QuantityPanel({ picked, onAdd, busy }: { picked: Picked; onAdd: (entry: FoodSnapshot) => void; busy: boolean }) {
  const { food, last } = picked;
  const { t, i18n } = useTranslation();
  const micros = useCanUse('micronutrients');
  const baseOptions = useUnitOptions(food);
  const options = useMemo(() => (last ? withLoggedUnit(baseOptions, last) : baseOptions), [baseOptions, last]);
  const [state, setState] = useState<QuantityState>(() =>
    last && options.some((o) => o.id === last.unitId)
      ? { unitId: last.unitId!, quantity: last.servings, ...(last.unitId === 'custom' ? { customGrams: last.unitGrams } : {}) }
      : { unitId: options[0].id, quantity: options[0].id === 'g' ? 100 : last?.servings ?? 1 },
  );
  const r = quantityResult(food.per100g, options, state);
  const names = [food.name, ...Object.values(food.names ?? {})];
  const entry = entryFor(food, displayName(food, i18n.language), r, micros);
  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="flex items-start justify-between gap-2">
          <p className="text-title text-ink">{displayName(food, i18n.language)}</p>
          <FavoriteButton entry={entry} />
        </div>
        <p className="text-caption text-muted">{t('food.source', { source: t(`food.sources.${food.source}`) })}</p>
        {isUncooked(food) && <p className="text-caption text-accent">{t('food.uncookedWeight')}</p>}
        {food.reviewStatus === 'pending_review' && <p className="text-caption text-muted">{t('food.standardRecipe')}</p>}
      </div>
      <AllergyWarning names={names} />
      <QuantityEditor options={options} state={state} onChange={setState} />
      <p className="text-small font-medium text-ink">
        {t('food.nutrition')} · {r.option.approximate ? '≈ ' : ''}
        {r.grams} g
      </p>
      <NutrientRows n={r.nutrients} showMicros={micros} />
      <Button id="add-food-confirm" fullWidth disabled={r.quantity <= 0} loading={busy} onClick={() => onAdd(entry)}>
        {t('food.addFood')}
      </Button>
    </div>
  );
}

export function AddFoodSheet({
  open,
  onClose,
  target,
  date,
  dayLogs,
  replaceId,
  inline,
  initialQuery = '',
  autoFocusSearch = true,
}: {
  open: boolean;
  onClose: () => void;
  /** The meal the food goes to. */
  target: MealTarget;
  /** Render as the quick-add panel of the food log split view (tablet landscape and desktop). */
  inline?: boolean;
  initialQuery?: string;
  autoFocusSearch?: boolean;
  date: string;
  /** When set, the new entry replaces this log (edit -> change food). */
  replaceId?: string;
  dayLogs: FoodLog[];
}) {
  const { t, i18n } = useTranslation();
  const premium = useCanUse('micronutrients');
  const features = useFeatures();
  const [mode, setMode] = useState<Mode>('search');
  const [q, setQ] = useState(initialQuery);
  const [page, setPage] = useState<FoodSearchPage | null>(null);
  const results = page?.items ?? null;
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [manualInitial, setManualInitial] = useState<ManualInitial | null>(null);
  const [searchError, setSearchError] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const slot: MealSlot = target.slot;
  const mealLabel = useMealName()(target);
  const copy = useCopyEntries(date);
  const [busy, setBusy] = useState(false);
  const [dup, setDup] = useState<null | (() => void)>(null);
  const custom = useAllRecords<CustomFood>('customFoods', 300);
  const saved = useAllRecords<SavedMeal>('savedMeals', 100);
  const recipes = useAllRecords<Recipe>('recipes', 100);

  const profile = useSession((s) => s.profile);
  const hasAllergen = (f: FoodItem) => {
    const names = [f.name, ...Object.values(f.names ?? {})];
    return matchAllergens(names, profile?.allergies ?? []).length + matchRestrictions(names, profile?.restrictions ?? []).length > 0;
  };
  const localFoods = useMemo(
    () => [
      ...custom.rows.map((c) => customToFoodItem(c)),
      ...recipes.rows.map((r) =>
        customToFoodItem(
          { id: r.id, name: r.name, servingLabel: `1 ${t('food.perServing')}`, grams: r.gramsPerServing, nutrients: r.perServing },
          'custom',
        ),
      ),
    ],
    [custom.rows, recipes.rows, t],
  );

  useEffect(() => {
    if (!open) {
      setQ('');
      setPage(null);
      setManualInitial(null);
      setPicked(null);
      setMode('search');
    }
  }, [open]);

  useEffect(() => {
    if (mode !== 'search') return;
    if ([...q.trim()].length < 2) {
      setPage(null);
      return;
    }
    let cancelled = false;
    setSearching(true);
    setSearchError(false);
    const id = setTimeout(() => {
      searchFoodsPage(q, localFoods)
        .then((r) => !cancelled && setPage(r))
        .catch(() => !cancelled && setSearchError(true))
        .finally(() => !cancelled && setSearching(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [q, mode, localFoods]);

  const doAdd = (entry: FoodSnapshot) => {
    const run = async () => {
      setBusy(true);
      try {
        const rec = { ...entry, ...targetFields(target), nutrients: forPlan(entry.nutrients, premium) };
        // Replace saves the new entry and removes the old one in one write, so the old one is never lost on its own.
        const id = replaceId ? await replaceRecord('foodLogs', replaceId, rec, { date }) : await createRecord('foodLogs', rec, { date });
        toast(t('food.logged', { name: entry.name, slot: mealLabel }), 'success', {
          label: t('common.undo'),
          onClick: () => {
            void softDelete('foodLogs', id);
            if (replaceId) void restore('foodLogs', replaceId);
          },
        });
        onClose();
      } catch (e) {
        reportError(e, 'food.add');
        toast(t('errors.writeRejected'), 'error');
      } finally {
        setBusy(false);
      }
    };
    const existing = dayLogs.map((l) => ({
      foodId: l.foodId,
      name: l.name,
      slot: l.slot,
      createdAtMs: (l as unknown as { createdAt?: { toMillis?: () => number } }).createdAt?.toMillis?.(),
    }));
    if (!replaceId && isLikelyDuplicate(existing, { foodId: entry.foodId, name: entry.name, slot }, Date.now())) setDup(() => run);
    else void run();
  };

  return (
    <Sheet
      inline={inline}
      open={open}
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('food.addTo', { slot: mealLabel })}
      className={inline ? 'max-h-[calc(100dvh-8rem)]' : undefined}
    >
      <div className="flex flex-col gap-4">
        {!picked && mode !== 'scan' && mode !== 'barcode' && (
          <Tabs
            value={mode}
            onChange={setMode}
            items={[
              { id: 'search', label: t('common.search') },
              { id: 'saved', label: t('food.savedMeals') },
              { id: 'recipes', label: t('food.recipes') },
              { id: 'manual', label: t('common.add') },
            ]}
          />
        )}

        {dup && (
          <Card tone="subtle" className="flex flex-col gap-3">
            <p className="text-body font-semibold text-ink">{t('food.duplicateTitle')}</p>
            <p className="text-small text-muted">
              {t('food.duplicateBody', { name: picked ? displayName(picked.food, i18n.language) : '', slot: mealLabel })}
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setDup(null)}>
                {t('common.cancel')}
              </Button>
              <Button
                onClick={() => {
                  const f = dup;
                  setDup(null);
                  f();
                }}
              >
                {t('food.addAnyway')}
              </Button>
            </div>
          </Card>
        )}

        {mode === 'search' && !picked && (
          <>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted"
                strokeWidth={1.75}
              />
              <input
                autoFocus={autoFocusSearch}
                id={inline ? 'quick-add-search' : undefined}
                type="search"
                aria-label={t('common.search')}
                placeholder={t('food.searchPlaceholder')}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="h-12 w-full rounded-input border border-line bg-surface ps-11 pe-3 text-body text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {features.photoScan && (
                <Button
                  id="open-scan"
                  variant="secondary"
                  icon={<Camera className="h-[18px] w-[18px]" strokeWidth={1.75} />}
                  onClick={() => setMode('scan')}
                >
                  {t('scan.title')}
                </Button>
              )}
              <Button
                id="open-barcode"
                variant="secondary"
                icon={<ScanBarcode className="h-[18px] w-[18px]" strokeWidth={1.75} />}
                onClick={() => setMode('barcode')}
              >
                {t('barcode.title')}
              </Button>
            </div>
            {searching && (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
              </div>
            )}
            {!searching && searchError && <p className="text-small text-danger-text">{t('errors.loadFailed')}</p>}
            {!searching && results === null && !searchError && (
              <>
                {q.trim() !== '' && <p className="text-small text-muted">{t('food.searchHint')}</p>}
                {!replaceId && (
                  <HistoryPanel
                    target={target}
                    date={date}
                    onDone={onClose}
                    onPick={(last) => {
                      const food = foodFromLog(last);
                      // No weight on record: the amount cannot be changed, so it is added again as it was.
                      if (food) setPicked({ food, last });
                      else doAdd(snapshot(last));
                    }}
                  />
                )}
              </>
            )}
            {!searching && results?.length === 0 && (
              <NoResults
                q={q}
                onManual={(initial) => {
                  setManualInitial(initial);
                  setMode('manual');
                }}
              />
            )}
            {!searching && page?.offline && !!results?.length && <p className="text-caption text-muted">{t('food.offlineResults')}</p>}
            {!searching && page?.partial && <p className="text-caption text-muted">{t('food.closeMatches', { q })}</p>}
            {!searching && !!results?.length && (
              <ul className="list-lazy flex flex-col divide-y divide-line">
                {results.map((f) => {
                  const s = f.servings[0];
                  const kcal = s ? Math.round((f.per100g.calories * s.grams) / 100) : Math.round(f.per100g.calories);
                  return (
                    <li key={`${f.source}-${f.id}`}>
                      <button
                        type="button"
                        onClick={() => setPicked({ food: f })}
                        className="flex w-full items-center gap-3 py-3 text-start hover:bg-raised"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body text-ink">{displayName(f, i18n.language)}</span>
                          <span className="block truncate text-caption text-muted">
                            {s ? `${s.labels?.[i18n.language] ?? s.label} · ` : `${t('food.per100g')} · `}
                            {kcal} {t('common.kcal')} · {t(`food.sources.${f.source}`, { defaultValue: f.source })}
                            {f.brand ? ` · ${f.brand}` : ''}
                          </span>
                        </span>
                        {hasAllergen(f) && (
                          <AlertTriangle aria-label={t('food.containsAllergen')} className="h-4 w-4 shrink-0 text-accent" strokeWidth={2} />
                        )}
                        {f.source === 'curated' && f.countries?.[0] && <Badge tone="primary">{f.countries[0]}</Badge>}
                        <Plus className="h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {!searching && page && !page.offline && page.items.length < page.total && (
              <Button
                variant="secondary"
                loading={loadingMore}
                onClick={() => {
                  setLoadingMore(true);
                  searchFoodsPage(q, [], page.items.length - localFoods.filter((f) => page.items.includes(f)).length)
                    .then((r) =>
                      setPage((p) =>
                        p ? { ...p, items: [...p.items, ...r.items.filter((x) => !p.items.some((y) => y.id === x.id))] } : r,
                      ),
                    )
                    .catch(() => toast(t('errors.loadFailed'), 'error'))
                    .finally(() => setLoadingMore(false));
                }}
              >
                {t('food.showMore', { shown: page.items.length, total: page.total })}
              </Button>
            )}
          </>
        )}

        {picked && (
          <QuantityPanel picked={picked} busy={busy} onAdd={doAdd}
          />
        )}
        {picked && (
          <Button variant="ghost" onClick={() => setPicked(null)}>
            {t('common.back')}
          </Button>
        )}

        {mode === 'scan' && !picked && (
          <>
            <ScanFood target={target} date={date} onDone={onClose} />
            <Button variant="ghost" onClick={() => setMode('search')}>
              {t('common.back')}
            </Button>
          </>
        )}

        {mode === 'barcode' && !picked && (
          <>
            <BarcodeScan onFound={(food) => setPicked({ food })} onManual={() => setMode('manual')} />
            <Button variant="ghost" onClick={() => setMode('search')}>
              {t('common.back')}
            </Button>
          </>
        )}

        {mode === 'saved' && !picked && (
          <SavedMealsList
            meals={saved.rows}
            loading={saved.loading}
            onLog={async (m) => {
              const entries = m.items.map((it) => ({ ...copyOf(it, target), nutrients: forPlan(it.nutrients, premium) }));
              if (await copy(entries, t('food.logged', { name: m.name, slot: mealLabel }))) onClose();
            }}
          />
        )}

        {mode === 'recipes' && !picked && (
          <RecipeBuilder
            premium={premium}
            onPickRecipe={(r) =>
              setPicked({
                food: customToFoodItem({
                  id: r.id,
                  name: r.name,
                  servingLabel: `1 ${t('food.perServing')}`,
                  grams: r.gramsPerServing,
                  nutrients: r.perServing,
                }),
              })
            }
            recipes={recipes.rows}
          />
        )}

        {mode === 'manual' && !picked && (
          <ManualFood
            initial={manualInitial}
            onSave={async (c) => {
              const id = await createRecord('customFoods', c, c.origin === 'ai' ? { source: 'ai' } : undefined);
              // AI-estimated foods go to the review queue (admin, Food database) once the write has synced.
              if (c.origin === 'ai')
                setTimeout(() => void httpsCallable(functions(), 'reportAiFood')({ customFoodId: id }).catch(() => undefined), 3000);
              doAdd({
                foodId: id,
                name: c.name,
                servingLabel: c.servingLabel,
                servings: 1,
                grams: c.grams,
                nutrients: c.nutrients,
                foodSource: c.origin === 'ai' ? 'ai' : 'custom',
              });
            }}
          />
        )}
      </div>
    </Sheet>
  );
}

function SavedMealsList({ meals, loading, onLog }: { meals: SavedMeal[]; loading: boolean; onLog: (m: SavedMeal) => void }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<SavedMeal | null>(null);
  if (loading) return <Skeleton className="h-20" />;
  if (!meals.length) return <EmptyState title={t('food.noSaved')} />;
  return (
    <>
      <ul className="-mx-2 flex flex-col divide-y divide-line">
        {meals.map((m) => (
          <SwipeRow
            key={m.id}
            className="px-2"
            onEdit={() => setEditing(m)}
            onDelete={() => {
              void softDelete('savedMeals', m.id);
              toast(t('common.deleted'), 'info', { label: t('common.undo'), onClick: () => void restore('savedMeals', m.id) });
            }}
            editLabel={t('common.edit')}
            deleteLabel={t('common.delete')}
            menuLabel={t('common.moreActions')}
          >
            <div className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-medium text-ink">{m.name}</p>
                <p className="truncate text-caption text-muted">
                  {sumNutrients(m.items.map((i) => i.nutrients)).calories} {t('common.kcal')} · {m.items.map((i) => i.name).join(', ')}
                </p>
              </div>
              <Button size="sm" onClick={() => onLog(m)}>
                {t('food.logSavedMeal')}
              </Button>
            </div>
          </SwipeRow>
        ))}
      </ul>
      {editing && <SavedMealEditor key={editing.id} meal={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Rename a saved meal, remove foods from it, or start a new one from it. */
function SavedMealEditor({ meal, onClose }: { meal: SavedMeal; onClose: () => void }) {
  const { t } = useTranslation();
  const { n } = useFormat();
  const [name, setName] = useState(meal.name);
  const [items, setItems] = useState(meal.items);
  return (
    <Card tone="subtle" className="flex flex-col gap-3" id="saved-meal-editor">
      <Input label={t('food.mealName')} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <ul className="flex flex-col divide-y divide-line">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-2 py-1.5">
            <span className="min-w-0 flex-1 truncate text-small text-ink">
              {it.name} · {n(it.nutrients.calories)} {t('common.kcal')}
            </span>
            <IconButton label={t('food.removeItem', { name: it.name })} disabled={items.length === 1} onClick={() => setItems((x) => x.filter((_, j) => j !== i))}>
              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
            </IconButton>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!name.trim()}
          onClick={() => {
            void updateRecord('savedMeals', meal.id, { name: name.trim(), items });
            toast(t('common.saved'));
            onClose();
          }}
        >
          {t('common.save')}
        </Button>
        <Button
          variant="secondary"
          disabled={!name.trim()}
          onClick={() => {
            void createRecord('savedMeals', { name: t('food.copyName', { name: name.trim() }).slice(0, 60), items });
            toast(t('food.mealSaved'));
            onClose();
          }}
        >
          {t('food.duplicateMeal')}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </div>
    </Card>
  );
}

const num = (v: string) => (v === '' ? NaN : Number(v));

export interface ManualInitial {
  name: string;
  servingLabel?: string;
  grams?: number;
  calories?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  fiberG?: number;
  /** Values came from an AI estimate: labelled, and saved with origin "ai" for review. */
  ai?: boolean;
}

const str = (n: number | undefined) => (n === undefined ? '' : String(Math.round(n * 10) / 10));

function ManualFood({
  onSave,
  initial,
}: {
  onSave: (c: Omit<CustomFood, 'id'> & { origin?: 'ai' }) => void;
  initial?: ManualInitial | null;
}) {
  const { t } = useTranslation();
  const [v, setV] = useState({
    name: initial?.name ?? '',
    servingLabel: initial?.servingLabel ?? '',
    grams: str(initial?.grams),
    calories: str(initial?.calories),
    proteinG: str(initial?.proteinG),
    carbsG: str(initial?.carbsG),
    fatG: str(initial?.fatG),
    fiberG: str(initial?.fiberG),
  });
  const up = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const nums = ['calories', 'proteinG', 'carbsG', 'fatG', 'fiberG'] as const;
  const valid = v.name.trim().length > 0 && nums.every((k) => Number.isFinite(num(v[k])) && num(v[k]) >= 0) && num(v.calories) <= 10000;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onSave({
          ...(initial?.ai ? { origin: 'ai' as const } : {}),
          name: v.name.trim(),
          servingLabel: v.servingLabel.trim() || '1',
          grams: v.grams ? Number(v.grams) : null,
          nutrients: {
            calories: num(v.calories),
            proteinG: num(v.proteinG),
            carbsG: num(v.carbsG),
            fatG: num(v.fatG),
            fiberG: num(v.fiberG),
          },
        });
      }}
    >
      {initial?.ai && (
        <p id="ai-estimate-note" className="rounded-input bg-raised px-3 py-2 text-small text-ink">
          {t('food.aiEstimateNote')}
        </p>
      )}
      <Input label={t('food.foodName')} value={v.name} maxLength={120} onChange={up('name')} />
      <div className="grid grid-cols-2 gap-2">
        <Input label={t('food.servingLabel')} hint={t('food.servingLabelHint')} value={v.servingLabel} onChange={up('servingLabel')} />
        <Input label={t('food.gramsOptional')} inputMode="decimal" value={v.grams} onChange={up('grams')} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Input
          label={`${t('onboarding.calories')} (${t('common.kcal')})`}
          inputMode="decimal"
          value={v.calories}
          onChange={up('calories')}
        />
        <Input label={`${t('onboarding.protein')} (${t('common.g')})`} inputMode="decimal" value={v.proteinG} onChange={up('proteinG')} />
        <Input label={`${t('onboarding.carbs')} (${t('common.g')})`} inputMode="decimal" value={v.carbsG} onChange={up('carbsG')} />
        <Input label={`${t('onboarding.fat')} (${t('common.g')})`} inputMode="decimal" value={v.fatG} onChange={up('fatG')} />
        <Input label={`${t('onboarding.fiber')} (${t('common.g')})`} inputMode="decimal" value={v.fiberG} onChange={up('fiberG')} />
      </div>
      <Button type="submit" fullWidth disabled={!valid}>
        {initial?.ai ? t('food.saveAndAdd') : t('food.addFood')}
      </Button>
    </form>
  );
}

const mid = (r: { min: number; max: number }) => (r.min + r.max) / 2;

/** No match: estimate with AI (server, labelled as an estimate) or add your own food. */
function NoResults({ q, onManual }: { q: string; onManual: (initial: ManualInitial) => void }) {
  const { t } = useTranslation();
  const [state, setState] = useState<'idle' | 'loading' | 'error' | 'locked' | 'empty'>('idle');
  const [estimate, setEstimate] = useState<AiFoodEstimate | null>(null);
  const aiOn = useFeatures().aiEstimate;
  const run = () => {
    setState('loading');
    estimateFoodWithAi(q)
      .then((e) => {
        setEstimate(e);
        setState(e.items.length ? 'idle' : 'empty');
      })
      .catch((e: { code?: string }) => setState(e?.code === 'functions/permission-denied' ? 'locked' : 'error'));
  };
  return (
    <div className="flex flex-col gap-3">
      <EmptyState title={t('food.noResults', { q })} description={t('food.noResultsBody')} />
      {estimate?.items.length ? (
        <Card tone="subtle" className="flex flex-col gap-3" id="ai-estimate">
          <p className="text-small font-semibold text-ink">{t('food.aiEstimateTitle')}</p>
          <ul className="flex flex-col gap-2">
            {estimate.items.map((it, i) => (
              <li key={i} className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body text-ink">{it.name}</span>
                  <span className="block text-caption text-muted">
                    {t('food.aiEstimateRange', { portion: it.portion, min: Math.round(it.calories.min), max: Math.round(it.calories.max) })}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    onManual({
                      ai: true,
                      name: it.name,
                      servingLabel: it.portion,
                      grams: mid(it.grams),
                      calories: mid(it.calories),
                      proteinG: mid(it.proteinG),
                      carbsG: mid(it.carbsG),
                      fatG: mid(it.fatG),
                      fiberG: mid(it.fiberG),
                    })
                  }
                >
                  {t('food.reviewAndSave')}
                </Button>
              </li>
            ))}
          </ul>
          <p className="text-caption text-muted">{t('food.aiEstimateDisclaimer')}</p>
        </Card>
      ) : null}
      {state === 'locked' && (
        <p className="text-small text-muted">
          {t('food.aiEstimateLocked')}{' '}
          <Link to="/plans" className="font-semibold text-primary-text underline-offset-2 hover:underline">
            {t('food.seePlans')}
          </Link>
        </p>
      )}
      {state === 'error' && <p className="text-small text-danger-text">{t('food.aiEstimateFailed')}</p>}
      {state === 'empty' && <p className="text-small text-muted">{t('food.aiEstimateEmpty')}</p>}
      <div className="flex flex-wrap gap-2">
        {aiOn && !estimate?.items.length && (
          <Button
            id="estimate-ai"
            loading={state === 'loading'}
            icon={<Calculator className="h-[18px] w-[18px]" strokeWidth={1.75} />}
            onClick={run}
          >
            {t('food.estimateWithAi')}
          </Button>
        )}
        <Button id="add-own-food" variant="secondary" onClick={() => onManual({ name: q.trim() })}>
          {t('food.addOwnFood')}
        </Button>
      </div>
    </div>
  );
}

function RecipeBuilder({ recipes, onPickRecipe, premium }: { recipes: Recipe[]; onPickRecipe: (r: Recipe) => void; premium: boolean }) {
  const { t, i18n } = useTranslation();
  const [building, setBuilding] = useState(false);
  const [name, setName] = useState('');
  const [servings, setServings] = useState<number | ''>(2);
  const [ingredients, setIngredients] = useState<Recipe['ingredients']>([]);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<FoodItem[]>([]);
  const [grams, setGrams] = useState<number | ''>(100);

  useEffect(() => {
    if ([...q.trim()].length < 2) return setResults([]);
    const id = setTimeout(
      () =>
        void searchFoods(q)
          .then(setResults)
          .catch(() => setResults([])),
      250,
    );
    return () => clearTimeout(id);
  }, [q]);

  if (!building) {
    return (
      <div className="flex flex-col gap-2">
        <Button variant="secondary" icon={<Plus className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => setBuilding(true)}>
          {t('food.newRecipe')}
        </Button>
        {recipes.length > 0 && (
          <ul className="-mx-2 flex flex-col divide-y divide-line">
            {recipes.map((r) => (
              <SwipeRow
                key={r.id}
                className="px-2"
                onDelete={() => {
                  void softDelete('recipes', r.id);
                  toast(t('common.deleted'), 'info', { label: t('common.undo'), onClick: () => void restore('recipes', r.id) });
                }}
                editLabel={t('common.edit')}
                deleteLabel={t('common.delete')}
                menuLabel={t('common.moreActions')}
              >
                <button
                  type="button"
                  onClick={() => onPickRecipe(r)}
                  className="flex w-full items-center justify-between gap-2 py-3 text-start"
                >
                  <span className="truncate text-body text-ink">{r.name}</span>
                  <span className="shrink-0 text-caption text-muted">
                    {r.perServing.calories} {t('common.kcal')} {t('food.perServing')}
                  </span>
                </button>
              </SwipeRow>
            ))}
          </ul>
        )}
      </div>
    );
  }
  const total = sumNutrients(ingredients.map((i) => i.nutrients));
  const s = typeof servings === 'number' && servings > 0 ? servings : 1;
  const perServing = forPlan(
    {
      calories: Math.round(total.calories / s),
      proteinG: total.proteinG / s,
      carbsG: total.carbsG / s,
      fatG: total.fatG / s,
      fiberG: total.fiberG / s,
      sugarG: (total.sugarG ?? 0) / s,
      sodiumMg: (total.sodiumMg ?? 0) / s,
    },
    premium,
  );
  const totalGrams = ingredients.reduce((a, i) => a + i.grams, 0);
  return (
    <div className="flex flex-col gap-3">
      <Input label={t('food.recipeName')} value={name} onChange={(e) => setName(e.target.value)} />
      <Input
        label={t('food.recipeServings')}
        inputMode="numeric"
        value={servings}
        onChange={(e) => setServings(e.target.value === '' ? '' : Number(e.target.value))}
      />
      <p className="text-small font-medium text-ink">{t('food.ingredients')}</p>
      {ingredients.map((i, idx) => (
        <div key={idx} className="flex items-center justify-between gap-2 rounded-input bg-raised px-3 py-2">
          <span className="truncate text-small text-ink">
            {i.name} · {i.grams} g
          </span>
          <button
            type="button"
            aria-label={t('common.delete')}
            className="text-muted hover:text-danger-text"
            onClick={() => setIngredients((list) => list.filter((_, j) => j !== idx))}
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      ))}
      <div className="grid grid-cols-[1.6fr_1fr] gap-2">
        <Input
          aria-label={t('food.addIngredient')}
          placeholder={t('food.addIngredient')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Input
          aria-label="g"
          inputMode="decimal"
          value={grams}
          onChange={(e) => setGrams(e.target.value === '' ? '' : Number(e.target.value))}
        />
      </div>
      {results.slice(0, 6).map((f) => (
        <button
          key={f.id}
          type="button"
          className="flex items-center justify-between gap-2 rounded-input border border-line px-3 py-2 text-start hover:bg-raised"
          onClick={() => {
            if (typeof grams !== 'number' || grams <= 0) return;
            setIngredients((list) => [
              ...list,
              { foodId: f.id, name: displayName(f, i18n.language), grams, nutrients: forPlan(scaleNutrients(f.per100g, grams), premium) },
            ]);
            setQ('');
          }}
        >
          <span className="truncate text-small text-ink">{displayName(f, i18n.language)}</span>
          <Plus className="h-4 w-4 shrink-0 text-primary-text" strokeWidth={1.75} />
        </button>
      ))}
      {ingredients.length > 0 && (
        <>
          <p className="text-small text-muted">{t('food.perServing')}</p>
          <NutrientRows n={perServing} showMicros={premium} />
        </>
      )}
      <Button
        fullWidth
        disabled={!name.trim() || !ingredients.length || typeof servings !== 'number' || servings <= 0}
        onClick={async () => {
          await createRecord('recipes', {
            name: name.trim(),
            servings: s,
            ingredients,
            perServing,
            gramsPerServing: Math.round(totalGrams / s),
          });
          toast(t('common.saved'));
          setBuilding(false);
          setName('');
          setIngredients([]);
        }}
      >
        {t('food.saveRecipe')}
      </Button>
    </div>
  );
}
