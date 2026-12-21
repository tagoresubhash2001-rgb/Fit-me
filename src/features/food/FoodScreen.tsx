import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Plus, BookmarkPlus, Copy, Trash2 } from 'lucide-react';
import {
  Button,
  Card,
  IconButton,
  ListDetail,
  ProgressBar,
  Skeleton,
  toast,
  Sheet,
  Input,
  Select,
  Stepper,
  SwipeRow,
} from '../../components/ui';
import { AllergyWarning, QuantityEditor, quantityResult, useUnitOptions, type QuantityState } from './QuantityEditor';
import { withLoggedUnit } from '../../domain/quantity';
import { TimeField } from '../onboarding/BodyFields';
import { useRecords } from '../../data/useRecords';
import { useSession } from '../../data/session';
import { createRecord, newId, softDelete, restore, updateRecord } from '../../data/records';
import { updateProfileFields } from '../../data/auth';
import { syncHistoryDay, type HistoryEntry } from '../../data/foodHistory';
import { MAX_CUSTOM_MEALS, copyOf, entriesOf, mealSections, per100Of, snapshot, targetFields, targetKey, type CustomMeal, type MealTarget } from '../../domain/foodHistory';
import { CopyDaySheet, useCopyEntries, useMealName } from './HistoryPanel';
import { useToday, useFormat, useMountedWhile, nowMinutes } from '../../lib/hooks';
import { addDays, formatMinutes } from '../../domain/dates';
import { MEAL_SLOTS, type FoodLog, type MealSlot } from '../../domain/models';
import { slotForMinutes, sumNutrients } from '../../domain/nutrition';
import { AddFoodSheet } from './AddFoodSheet';
import { caloriesLeft } from '../../domain/energy';
import { useMediaQuery } from '../../lib/breakpoints';

export default function FoodScreen() {
  const { t } = useTranslation();
  const { n, lang, date: fmtDate } = useFormat();
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? today;
  const profile = useSession((s) => s.profile)!;
  const logs = useRecords<FoodLog>('foodLogs', date, date);
  // Yesterday's entries (of the open day) for "copy yesterday's breakfast"; the listener is shared and cached.
  const before = useRecords<FoodLog>('foodLogs', addDays(date, -1), addDays(date, -1));
  const mealName = useMealName();
  const copy = useCopyEntries(date);
  const customMeals: CustomMeal[] = profile.customMeals ?? [];
  const sections = mealSections(MEAL_SLOTS, customMeals);
  const [addTarget, setAddTarget] = useState<MealTarget | null>(null);
  const [copyDay, setCopyDay] = useState(false);
  const [mealSheet, setMealSheet] = useState(false);
  const [editing, setEditing] = useState<FoodLog | null>(null);
  const [replacing, setReplacing] = useState<FoodLog | null>(null);
  const [saving, setSaving] = useState<MealTarget | null>(null);
  useEffect(() => {
    if (!logs.loading && !logs.error) syncHistoryDay(date, logs.rows as HistoryEntry[]);
  }, [date, logs]);
  const total = sumNutrients(logs.rows.map((l) => l.nutrients));
  const left = caloriesLeft(profile.targets.calories, total.calories);
  const go = (d: string) => setParams(d === today ? {} : { date: d });
  const defaultSlot: MealTarget = { slot: slotForMinutes(nowMinutes()) };
  // Split view (list + quick-add / edit panel) from 1024 px: tablet landscape and desktop.
  const split = useMediaQuery('(min-width: 1024px)');
  const [quickSlot, setQuickSlot] = useState<MealTarget | null>(null);
  const [quick, setQuick] = useState({ key: 0, q: '', focus: false });
  const [addQuery, setAddQuery] = useState('');
  const openAdd = (slot: MealTarget, q = '') => {
    if (split) {
      setEditing(null);
      setQuickSlot(slot);
      setQuick((x) => ({ key: x.key + 1, q, focus: true }));
    } else {
      setAddQuery(q);
      setAddTarget(slot);
    }
  };
  // The sheet is only in the page while it is open: each one keeps its own listeners.
  const addMounted = useMountedWhile(!split && !!addTarget);
  const [lastAdd, setLastAdd] = useState<MealTarget>(defaultSlot);
  if (addTarget && addTarget !== lastAdd) setLastAdd(addTarget);
  // Deep links from search, the N shortcut and Home: /food?add=auto|<slot>&q=...
  const addParam = params.get('add');
  const qParam = params.get('q') ?? '';
  useEffect(() => {
    if (!addParam) return;
    const slot = (MEAL_SLOTS as string[]).includes(addParam) ? { slot: addParam as MealSlot } : defaultSlot;
    openAdd(slot, qParam);
    const next = new URLSearchParams(params);
    next.delete('add');
    next.delete('q');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addParam, qParam]);

  const remove = (l: FoodLog) => {
    void softDelete('foodLogs', l.id);
    toast(t('food.removed', { name: l.name }), 'info', { label: t('common.undo'), onClick: () => void restore('foodLogs', l.id) });
  };

  return (
    <>
      <ListDetail
        detailLabel={t('food.quickAdd')}
        list={
          <div className="stagger flex min-w-0 flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <IconButton label={t('common.back')} onClick={() => go(addDays(date, -1))}>
                <ChevronLeft className="h-5 w-5 rtl:rotate-180" strokeWidth={1.75} />
              </IconButton>
              <div className="text-center">
                <h1 className="text-title text-ink">{t('food.title')}</h1>
                <p className="text-small text-muted">
                  {date === today
                    ? t('common.today')
                    : date === addDays(today, -1)
                      ? t('common.yesterday')
                      : fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' })}
                </p>
              </div>
              <IconButton label={t('common.continue')} disabled={date >= today} onClick={() => go(addDays(date, 1))}>
                <ChevronRight className="h-5 w-5 rtl:rotate-180" strokeWidth={1.75} />
              </IconButton>
            </div>

            <Card style={{ viewTransitionName: 'tile-calories' }}>
              <div className="flex items-baseline justify-between">
                <span className="text-small text-muted">{t('food.dayTotal')}</span>
                <span className="text-title text-ink tabular-nums">
                  {n(total.calories)} / {n(profile.targets.calories)} {t('common.kcal')}
                </span>
              </div>
              <ProgressBar
                className="mt-2"
                value={total.calories}
                max={profile.targets.calories}
                colorClass={left < 0 ? 'bg-accent-fill' : 'bg-primary'}
                label={t('food.dayTotal')}
              />
              <p className="mt-2 text-small text-ink tabular-nums" data-testid="food-left">
                {left >= 0 ? t('food.leftToday', { kcal: n(left) }) : t('food.overToday', { kcal: n(-left) })}
              </p>
              <p className="mt-2 text-caption text-muted tabular-nums">
                {t('onboarding.protein')} {n(total.proteinG)} {t('common.g')} · {t('onboarding.carbs')} {n(total.carbsG)} {t('common.g')} ·{' '}
                {t('onboarding.fat')} {n(total.fatG)} {t('common.g')} · {t('onboarding.fiber')} {n(total.fiberG)} {t('common.g')}
              </p>
            </Card>

            {logs.error && <p className="text-small text-danger-text">{t('errors.loadFailed')}</p>}

            {sections.map((section) => {
              const { slot } = section;
              const items = entriesOf(logs.rows, section, customMeals);
              if (slot === 'other' && !section.mealId && !items.length) return null;
              const label = mealName(section);
              const past = items.length || logs.loading ? [] : entriesOf(before.rows, section, customMeals);
              return (
                <Card key={targetKey(section)} id={`slot-${targetKey(section)}`} className={slot === defaultSlot.slot && date === today ? 'border-primary/30' : undefined}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-body font-semibold text-ink">{label}</h2>
                      <p className="text-caption text-muted tabular-nums">
                        {n(sumNutrients(items.map((l) => l.nutrients)).calories)} {t('common.kcal')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {items.length > 0 && (
                        <IconButton label={t('food.saveMeal')} onClick={() => setSaving(section)}>
                          <BookmarkPlus className="h-[18px] w-[18px]" strokeWidth={1.75} />
                        </IconButton>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
                        onClick={() => openAdd(section)}
                      >
                        {t('common.add')}
                      </Button>
                    </div>
                  </div>
                  {logs.loading ? (
                    <Skeleton className="h-10" />
                  ) : items.length === 0 ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <p className="text-small text-muted">{t('food.emptySlot')}</p>
                      {past.length > 0 && date === today && (
                        <button
                          type="button"
                          className="inline-flex min-h-10 items-center gap-1.5 text-start text-small font-medium text-primary-text hover:underline"
                          onClick={() =>
                            void copy(
                              past.map((l) => copyOf(l, section)),
                              t('food.copied', { items: t('food.itemCount', { count: past.length }), slot: label }),
                            )
                          }
                        >
                          <Copy className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                          {t('food.copyYesterday', { slot: label, kcal: n(sumNutrients(past.map((l) => l.nutrients)).calories) })}
                        </button>
                      )}
                    </div>
                  ) : (
                    <ul className="-mx-2 flex flex-col divide-y divide-line">
                      {items.map((l) => (
                        <SwipeRow
                          key={l.id}
                          className="px-2"
                          onEdit={() => setEditing(l)}
                          onDelete={() => remove(l)}
                          editLabel={t('common.edit')}
                          deleteLabel={t('common.delete')}
                          menuLabel={t('common.moreActions')}
                        >
                          <button type="button" className="flex w-full items-center gap-3 py-2.5 text-start" onClick={() => setEditing(l)}>
                            {l.imageUrl && (
                              <img
                                src={l.imageUrl}
                                alt=""
                                width={44}
                                height={44}
                                loading="lazy"
                                className="h-11 w-11 shrink-0 rounded-xl bg-raised object-cover"
                              />
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-body text-ink">{l.name}</span>
                              <span className="block truncate text-caption text-muted">
                                {l.unitId === 'g' || l.unitId === 'ml'
                                  ? `${n(l.servings, 1)} ${l.servingLabel}`
                                  : l.servings === 1
                                    ? l.servingLabel
                                    : `${n(l.servings, 2)} × ${l.servingLabel}`}{' '}
                                · {n(l.nutrients.calories)} {t('common.kcal')}
                                {(l as FoodLog & { timeMinutes?: number }).timeMinutes !== undefined &&
                                  ` · ${formatMinutes((l as FoodLog & { timeMinutes: number }).timeMinutes, lang)}`}
                              </span>
                            </span>
                          </button>
                        </SwipeRow>
                      ))}
                    </ul>
                  )}
                </Card>
              );
            })}

            <div className="flex flex-wrap gap-2">
              <Button id="copy-day" variant="secondary" icon={<Copy className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setCopyDay(true)}>
                {t('food.copyDay')}
              </Button>
              <Button id="add-meal" variant="ghost" icon={<Plus className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setMealSheet(true)}>
                {t('food.addMeal')}
              </Button>
            </div>
          </div>
        }
        detail={
          split ? (
            editing ? (
              <EditFoodSheet
                key={editing.id}
                inline
                log={editing}
                onClose={() => setEditing(null)}
                onReplace={(l) => {
                  setEditing(null);
                  setReplacing(l);
                }}
                sections={sections}
              />
            ) : (
              <AddFoodSheet
                key={`${quick.key}-${targetKey(quickSlot ?? defaultSlot)}-${date}`}
                inline
                open
                autoFocusSearch={quick.focus}
                initialQuery={quick.q}
                onClose={() => setQuick((x) => ({ key: x.key + 1, q: '', focus: false }))}
                target={quickSlot ?? defaultSlot}
                date={date}
                dayLogs={logs.rows}
              />
            )
          ) : undefined
        }
      />
      {addMounted && (
        <AddFoodSheet
          key={`m-${targetKey(lastAdd)}-${addQuery}`}
          open={!split && !!addTarget}
          onClose={() => setAddTarget(null)}
          target={lastAdd}
          date={date}
          dayLogs={logs.rows}
          initialQuery={addQuery}
        />
      )}
      {!split && editing && (
        <EditFoodSheet
          key={`m-${editing.id}`}
          log={editing}
          sections={sections}
          onClose={() => setEditing(null)}
          onReplace={(l) => {
            setEditing(null);
            setReplacing(l);
          }}
        />
      )}
      {replacing && (
        <AddFoodSheet open onClose={() => setReplacing(null)} target={targetFields(replacing)} date={date} dayLogs={logs.rows} replaceId={replacing.id} />
      )}
      {saving && <SaveMealSheet name={mealName(saving)} items={entriesOf(logs.rows, saving, customMeals)} onClose={() => setSaving(null)} />}
      {copyDay && <CopyDaySheet open date={date} onClose={() => setCopyDay(false)} />}
      {mealSheet && <CustomMealsSheet meals={customMeals} onClose={() => setMealSheet(false)} />}
    </>
  );
}

type LogWithExtras = FoodLog & { timeMinutes?: number };

/** Edit a food entry: quantity, unit, meal slot, time, or replace the food (owner correction 10). */
function EditFoodSheet({
  log,
  sections,
  onClose,
  onReplace,
  inline,
}: {
  log: LogWithExtras;
  /** Meals the entry can be moved to. */
  sections: MealTarget[];
  onClose: () => void;
  onReplace: (l: FoodLog) => void;
  inline?: boolean;
}) {
  const { t } = useTranslation();
  // Entries saved before units existed have no per-100 g values: derive them from grams, else scale by servings.
  const per100g = useMemo(() => per100Of(log), [log]);
  const servings = useMemo(
    () =>
      log.servingsOptions?.length
        ? log.servingsOptions
        : log.grams && log.servings
          ? [{ label: log.servingLabel, grams: log.grams / log.servings }]
          : [],
    [log],
  );
  const unitFood = useMemo(() => ({ servings, name: log.name, density: log.density }), [servings, log]);
  const baseOptions = useUnitOptions(unitFood);
  const options = useMemo(() => withLoggedUnit(baseOptions, log), [baseOptions, log]);
  // State starts from the entry itself (the sheet is keyed by entry id), so nothing the user does in the
  // first frames can be overwritten by a late initialising effect.
  const [state, setState] = useState<QuantityState>(() => {
    const match =
      log.unitId && options.some((o) => o.id === log.unitId)
        ? log.unitId
        : (options.find((o) => o.label === log.servingLabel)?.id ?? options[0]?.id ?? 'g');
    return { unitId: match, quantity: log.servings, ...(match === 'custom' ? { customGrams: log.unitGrams } : {}) };
  });
  const [legacyQty, setLegacyQty] = useState<number | ''>(() => log.servings);
  const mealName = useMealName();
  const copy = useCopyEntries(log.date);
  const [meal, setMeal] = useState(() => (sections.some((x) => targetKey(x) === targetKey(log)) ? targetKey(log) : 'other'));
  const target = sections.find((x) => targetKey(x) === meal) ?? { slot: 'other' as const };
  const [time, setTime] = useState(() => log.timeMinutes ?? nowMinutes());
  const exact = per100g ? quantityResult(per100g, options, state) : null;
  const factor = !exact && typeof legacyQty === 'number' && legacyQty > 0 ? legacyQty / log.servings : 1;
  const nutrients = exact
    ? exact.nutrients
    : (Object.fromEntries(
        Object.entries(log.nutrients).map(([k, v]) => [k, Math.round((v as number) * factor * 10) / 10]),
      ) as FoodLog['nutrients']);
  const valid = exact ? exact.quantity > 0 : typeof legacyQty === 'number' && legacyQty > 0;
  const save = () => {
    const patch: Record<string, unknown> = {
      // Moving out of the user's own meal clears its name (empty text; the server has no undefined).
      ...(meal === targetKey(log) ? {} : { mealId: '', mealName: '', ...targetFields(target) }),
      timeMinutes: time,
      nutrients: { ...nutrients, calories: Math.round(nutrients.calories) },
    };
    if (exact)
      Object.assign(patch, {
        servings: exact.quantity,
        servingLabel: exact.option.label,
        grams: exact.grams,
        unitId: exact.option.id,
        unitGrams: exact.option.grams,
      });
    else Object.assign(patch, { servings: legacyQty, grams: log.grams ? Math.round(log.grams * factor) : null });
    void updateRecord('foodLogs', log.id, patch);
    toast(t('common.saved'));
    onClose();
  };
  return (
    <Sheet
      inline={inline}
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('food.editEntry')}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => onReplace(log)}>
            {t('food.replaceFood')}
          </Button>
          <Button className="flex-1" disabled={!valid} onClick={save}>
            {t('common.save')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-title text-ink">{log.name}</p>
          <Button
            size="sm"
            variant="ghost"
            icon={<Copy className="h-4 w-4" strokeWidth={1.75} />}
            onClick={() => void copy([copyOf(log)], t('food.logged', { name: log.name, slot: mealName(targetFields(log)) }))}
          >
            {t('food.logAgain')}
          </Button>
        </div>
        <AllergyWarning names={[log.name]} />
        {exact ? (
          <QuantityEditor options={options} state={state} onChange={setState} />
        ) : (
          <Stepper
            label={`${t('food.quantity')} (${log.servingLabel})`}
            value={legacyQty}
            onChange={setLegacyQty}
            step={0.5}
            min={0.5}
            max={50}
            decreaseLabel={t('common.decrease')}
            increaseLabel={t('common.increase')}
          />
        )}
        <div className="grid grid-cols-2 gap-2">
          <Select label={t('food.mealSlot')} value={meal} onChange={(e) => setMeal(e.target.value)}>
            {sections.map((s) => (
              <option key={targetKey(s)} value={targetKey(s)}>
                {mealName(s)}
              </option>
            ))}
          </Select>
          <TimeField label={t('common.time')} minutes={time} onChange={setTime} />
        </div>
        <p className="rounded-input bg-raised px-3 py-2 text-small text-ink tabular-nums">
          {Math.round(nutrients.calories)} {t('common.kcal')} · {t('onboarding.protein')} {Math.round(nutrients.proteinG * 10) / 10}{' '}
          {t('common.g')} · {t('onboarding.carbs')} {Math.round(nutrients.carbsG * 10) / 10} {t('common.g')} · {t('onboarding.fat')}{' '}
          {Math.round(nutrients.fatG * 10) / 10} {t('common.g')}
        </p>
      </div>
    </Sheet>
  );
}

function SaveMealSheet({ name: initial, items, onClose }: { name: string; items: FoodLog[]; onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  return (
    <Sheet
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('food.saveMeal')}
      footer={
        <Button
          fullWidth
          disabled={!name.trim()}
          onClick={async () => {
            await createRecord('savedMeals', {
              name: name.trim(),
              items: items.map(snapshot),
            });
            toast(t('food.mealSaved'));
            onClose();
          }}
        >
          {t('common.save')}
        </Button>
      }
    >
      <Input label={t('food.mealName')} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
    </Sheet>
  );
}

/** The user's own meals next to breakfast, lunch and dinner. Removing one keeps its entries (shown under Other). */
function CustomMealsSheet({ meals, onClose }: { meals: CustomMeal[]; onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const clean = name.trim();
  const taken = [...meals.map((m) => m.name), ...MEAL_SLOTS.map((s) => t(`slots.${s}`))].some((x) => x.toLowerCase() === clean.toLowerCase());
  const full = meals.length >= MAX_CUSTOM_MEALS;
  return (
    <Sheet open onClose={onClose} closeLabel={t('common.close')} title={t('food.addMeal')}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!clean || taken || full) return;
          void updateProfileFields({ customMeals: [...meals, { id: newId('foodLogs'), name: clean }] });
          toast(t('common.saved'));
          onClose();
        }}
      >
        {meals.length > 0 && (
          <ul className="flex flex-col divide-y divide-line">
            {meals.map((m) => (
              <li key={m.id} className="flex items-center gap-2 py-1.5">
                <span className="min-w-0 flex-1 truncate text-body text-ink">{m.name}</span>
                <IconButton
                  label={`${t('food.removeMeal')}: ${m.name}`}
                  onClick={() => {
                    void updateProfileFields({ customMeals: meals.filter((x) => x.id !== m.id) });
                    toast(t('food.mealRemoved', { name: m.name }), 'info', { label: t('common.undo'), onClick: () => void updateProfileFields({ customMeals: meals }) });
                  }}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
        {!full && (
          <>
            <Input label={t('food.mealName')} hint={t('food.mealNameHint')} value={name} maxLength={40} error={clean && taken ? t('food.mealExists') : undefined} onChange={(e) => setName(e.target.value)} />
            <Button type="submit" fullWidth disabled={!clean || taken}>
              {t('common.save')}
            </Button>
          </>
        )}
      </form>
    </Sheet>
  );
}
