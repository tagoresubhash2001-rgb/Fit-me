import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, RotateCcw, Search, Trash2 } from 'lucide-react';
import { Button, Card, Input, cn, toast } from '../../components/ui';
import { createRecords } from '../../data/records';
import { searchFoodsPage } from '../../data/foods';
import { useCanUse } from '../../data/session';
import { displayName, sumNutrients, type FoodItem } from '../../domain/nutrition';
import { unitOptionsFor, quantityResult, type UnitOption } from '../../domain/quantity';
import { rowReady, unsettled, type ReviewRow } from '../../domain/foodReview';
import { targetFields, type MealTarget } from '../../domain/foodHistory';
import { AllergyWarning, QuantityEditor, useUnitLabels } from './QuantityEditor';
import { useMealName } from './HistoryPanel';
import { entryFor } from './foodEntry';
import { reportError } from '../../lib/errors';

/** Looks up another food for a row when none of the suggestions is right. */
function OtherFood({ initial, localFoods, onPick }: { initial: string; localFoods: FoodItem[]; onPick: (all: FoodItem[]) => void }) {
  const { t } = useTranslation();
  const [q, setQ] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [none, setNone] = useState(false);
  const find = () => {
    if (!q.trim() || busy) return;
    setBusy(true);
    setNone(false);
    searchFoodsPage(q, localFoods)
      .then((r) => (r.items.length ? onPick(r.items.slice(0, 6)) : setNone(true)))
      .catch(() => toast(t('errors.loadFailed'), 'error'))
      .finally(() => setBusy(false));
  };
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        find();
      }}
    >
      <div className="grid grid-cols-[1fr_auto] items-end gap-2">
        <Input label={t('review.searchOther')} value={q} onChange={(e) => setQ(e.target.value)} />
        <Button type="submit" variant="secondary" loading={busy} icon={<Search className="h-[18px] w-[18px]" strokeWidth={1.75} />}>
          {t('common.search')}
        </Button>
      </div>
      {none && <p className="text-caption text-muted">{t('review.noneFound')}</p>}
    </form>
  );
}

function RowCard({ row, options, localFoods, detail, onChange, onPick }: { row: ReviewRow; options: UnitOption[]; localFoods: FoodItem[]; detail?: string; onChange: (r: ReviewRow) => void; onPick: (row: ReviewRow, food: FoodItem, candidates?: FoodItem[]) => void }) {
  const { t, i18n } = useTranslation();
  const [other, setOther] = useState(!row.food);
  // Until the person settles it, the row is called what was heard, not what FitMe guesses.
  const name = row.food && row.confirmed ? displayName(row.food, i18n.language) : row.heard;
  const r = row.food ? quantityResult(row.food.per100g, options, row.state) : null;
  return (
    <Card tone={row.keep ? 'default' : 'subtle'} padding="sm" className="flex flex-col gap-3" data-review-row={row.heard} data-confirmed={row.confirmed}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className={row.keep ? 'text-body font-semibold text-ink' : 'text-body text-muted line-through'}>{name}</p>
          <p className="text-caption text-muted">
            {row.food && !row.confirmed ? t('review.unsettled') : row.food ? (row.food.source === 'ai' ? t('scan.aiOnly') : t('scan.matched', { source: t(`food.sources.${row.food.source}`, { defaultValue: row.food.source }) })) : t('review.notFound')}
            {detail ? ` · ${detail}` : ''}
          </p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          aria-label={row.keep ? t('scan.remove', { name }) : t('scan.restore', { name })}
          icon={row.keep ? <Trash2 className="h-4 w-4" strokeWidth={1.75} /> : <RotateCcw className="h-4 w-4" strokeWidth={1.75} />}
          onClick={() => onChange({ ...row, keep: !row.keep })}
        />
      </div>
      {row.keep && (
        <>
          {(!row.confirmed || other) && row.candidates.length > 0 && (
            <div className="flex flex-col gap-2">
              {!row.confirmed && <p className="text-small font-medium text-ink">{t('review.which', { heard: row.heard })}</p>}
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('review.which', { heard: row.heard })}>
                {row.candidates.map((f) => {
                  const on = row.confirmed && row.food?.id === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setOther(false);
                        onPick(row, f);
                      }}
                      className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-button border px-3 py-1.5 text-start text-small', on ? 'border-primary bg-primary-subtle text-primary-text' : 'border-line bg-surface text-ink hover:bg-raised')}
                    >
                      {on && <Check className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />}
                      {displayName(f, i18n.language)}
                      {f.source === 'ai' ? ` (${t('provenance.estimated')})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {other ? (
            <OtherFood
              initial={row.food ? '' : row.heard}
              localFoods={localFoods}
              onPick={(all) => {
                setOther(false);
                // The person still taps the right one.
                onChange({ ...row, candidates: all, confirmed: false });
              }}
            />
          ) : (
            <button type="button" className="min-h-11 self-start text-small font-semibold text-primary-text hover:underline" onClick={() => setOther(true)}>
              {t('review.other')}
            </button>
          )}
          {row.food && row.confirmed && r && (
            <>
              <AllergyWarning names={[row.food.name, ...Object.values(row.food.names ?? {})]} />
              {!row.amountKnown && <p className="text-small text-accent">{t('review.checkAmount')}</p>}
              <QuantityEditor options={options} state={row.state} onChange={(state) => onChange({ ...row, state, amountKnown: true })} />
              <p className="text-small font-medium text-ink tabular-nums">
                {r.option.approximate || row.food.source === 'ai' ? '≈ ' : ''}
                {r.grams} g · {r.nutrients.calories} {t('common.kcal')}
              </p>
            </>
          )}
        </>
      )}
    </Card>
  );
}

/**
 * The last step of photo and voice logging: every food with its possible matches, its amount and its nutrition. The
 * Add button works only when each kept food is settled, and all foods are saved in one write or not at all.
 */
export function FoodReview({ rows, setRows, amountFor, details, target, date, localFoods, source, onDone, children }: {
  rows: ReviewRow[];
  setRows: (fn: (rs: ReviewRow[]) => ReviewRow[]) => void;
  /** The amount to start with when another food is chosen for a row. */
  amountFor: (row: ReviewRow, options: UnitOption[]) => ReviewRow['state'];
  details?: Record<string, string>;
  target: MealTarget;
  date: string;
  localFoods: FoodItem[];
  source: 'ai' | 'manual';
  onDone: () => void;
  /** More buttons beside Add. */
  children?: React.ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const labels = useUnitLabels();
  const micros = useCanUse('micronutrients');
  const mealLabel = useMealName()(target);
  const [saving, setSaving] = useState(false);
  const optionsOf = (f: FoodItem | null) => (f ? unitOptionsFor(f, labels, i18n.language) : []);
  const ready = rows.filter((r) => rowReady(r, optionsOf(r.food)));
  const open = unsettled(rows);
  const results = ready.map((r) => ({ food: r.food!, r: quantityResult(r.food!.per100g, optionsOf(r.food), r.state) }));
  const total = sumNutrients(results.map((x) => x.r.nutrients));

  const save = async () => {
    setSaving(true);
    try {
      await createRecords(
        'foodLogs',
        results.map(({ food, r }) => ({ ...entryFor(food, displayName(food, i18n.language), r, micros), ...targetFields(target) })),
        { date, source },
      );
      toast(t('scan.logged', { count: results.length, slot: mealLabel }), 'success');
      onDone();
    } catch (e) {
      reportError(e, 'food.review');
      toast(t('errors.saveFailed'), 'error');
      setSaving(false);
    }
  };

  return (
    <>
      <ul className="flex flex-col gap-2" id="review-items">
        {rows.map((row) => (
          <li key={row.key}>
            <RowCard
              row={row}
              options={optionsOf(row.food)}
              localFoods={localFoods}
              detail={details?.[row.key]}
              onChange={(next) => setRows((rs) => rs.map((x) => (x.key === row.key ? next : x)))}
              onPick={(r, food) =>
                setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, food, confirmed: true, state: x.food?.id === food.id ? x.state : amountFor(x, optionsOf(food)) } : x)))
              }
            />
          </li>
        ))}
      </ul>
      <Card tone="subtle" padding="sm" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink tabular-nums" id="review-total">
        <span className="font-semibold">{t('scan.total', { kcal: total.calories })}</span>
        <span>{t('scan.macros', { p: total.proteinG, c: total.carbsG, f: total.fatG })}</span>
      </Card>
      {open.length > 0 && (
        <p id="review-open" role="status" className="text-small text-ink">
          {t('review.settle', { count: open.length })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button id="review-save" loading={saving} disabled={!ready.length || open.length > 0} onClick={() => void save()}>
          {t('scan.addItems', { count: ready.length, slot: mealLabel })}
        </Button>
        {children}
      </div>
    </>
  );
}
