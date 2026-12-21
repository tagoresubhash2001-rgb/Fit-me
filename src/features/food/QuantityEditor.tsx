import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import { Select, Stepper, cn } from '../../components/ui';
import { useSession } from '../../data/session';
import {
  GENERIC_UNITS,
  MULTIPLIERS,
  decimalsFor,
  maxFor,
  minFor,
  resolveOption,
  stepFor,
  switchUnit,
  unitOptionsFor,
  type GenericUnit,
  type QuantityState,
  type UnitFood,
  type UnitOption,
} from '../../domain/quantity';
import { matchAllergens, matchRestrictions } from '../../domain/allergens';

export { quantityResult, type QuantityState } from '../../domain/quantity';

export function useUnitLabels(): Record<GenericUnit, string> {
  const { t } = useTranslation();
  return useMemo(() => Object.fromEntries(GENERIC_UNITS.map((u) => [u, t(`qty.units.${u}`)])) as Record<GenericUnit, string>, [t]);
}

export function useUnitOptions(food: UnitFood): UnitOption[] {
  const { i18n } = useTranslation();
  const labels = useUnitLabels();
  return useMemo(() => unitOptionsFor(food, labels, i18n.language), [food, labels, i18n.language]);
}

/** Allergy / restriction warning for a food (owner correction 4). Name-based, so worded as a caution. */
export function AllergyWarning({ names, className }: { names: string[]; className?: string }) {
  const { t, i18n } = useTranslation();
  const profile = useSession((s) => s.profile);
  const allergies = matchAllergens(names, profile?.allergies ?? []);
  const restrictions = matchRestrictions(names, profile?.restrictions ?? []);
  if (!allergies.length && !restrictions.length) return null;
  const label = (ns: string, v: string) => (i18n.exists(`${ns}.${v}`) ? t(`${ns}.${v}`) : v);
  const items = [...allergies.map((a) => label('allergen', a)), ...restrictions.map((r) => label('restriction', r))];
  return (
    <p role="alert" className={cn('flex items-start gap-2 rounded-input border border-accent-fill/40 bg-accent-subtle p-3 text-small text-ink', className)}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={2} />
      <span>{t('food.allergyWarning', { items: items.join(', ') })}</span>
    </p>
  );
}

/** Quantity with stepper, unit dropdown and multiplier chips (owner correction 8). */
export function QuantityEditor({ options, state, onChange }: { options: UnitOption[]; state: QuantityState; onChange: (s: QuantityState) => void }) {
  const { t } = useTranslation();
  const option = resolveOption(options, state);
  const step = stepFor(option.id);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[1.25fr_1fr] items-end gap-2">
        <Stepper
          label={t('food.quantity')}
          value={state.quantity}
          onChange={(q) => onChange({ ...state, quantity: q, exactGrams: undefined })}
          step={step}
          decimals={decimalsFor(option.id)}
          min={Math.min(step, maxFor(option))}
          typedMin={minFor(option.id)}
          max={maxFor(option)}
          decreaseLabel={t('common.decrease')}
          increaseLabel={t('common.increase')}
        />
        <Select
          label={t('food.unit')}
          value={option.id}
          onChange={(e) => onChange(switchUnit(options, state, e.target.value))}
        >
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
              {o.id === 'g' || o.id === 'custom' || (o.id === 'ml' && o.grams === 1) ? '' : ` (${o.approximate ? '≈ ' : ''}${Math.round(o.grams * 10) / 10} g)`}
            </option>
          ))}
        </Select>
      </div>
      {option.id === 'custom' && (
        <Stepper
          label={t('qty.customWeight')}
          value={state.customGrams ?? option.grams}
          onChange={(g) => onChange({ ...state, customGrams: g, exactGrams: undefined })}
          step={10}
          decimals={1}
          min={1}
          max={2000}
          decreaseLabel={t('common.decrease')}
          increaseLabel={t('common.increase')}
        />
      )}
      {option.approximate && <p className="text-caption text-muted">{t('qty.approx')}</p>}
      {option.id !== 'g' && option.id !== 'ml' && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('qty.quick')}>
          {MULTIPLIERS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={state.quantity === m}
              onClick={() => onChange({ ...state, quantity: m, exactGrams: undefined })}
              className={cn('h-9 rounded-full border px-3.5 text-small font-medium transition-colors duration-150 active:scale-95', state.quantity === m ? 'border-primary bg-primary-subtle text-primary-text' : 'border-line bg-surface text-ink hover:bg-raised')}
            >
              {m}×
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
