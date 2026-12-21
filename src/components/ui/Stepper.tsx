import React, { useId, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from './cn';
import { haptic } from './haptics';

export interface StepperProps {
  value: number | '';
  onChange: (v: number | '') => void;
  /** Size of one press of − or +. */
  step?: number;
  /** Decimals a typed value keeps. Defaults to those of the step. */
  decimals?: number;
  /** Smallest value that can be typed, when it is below the smallest the buttons reach. */
  typedMin?: number;
  min?: number;
  max?: number;
  label?: string;
  decreaseLabel: string;
  increaseLabel: string;
  size?: 'md' | 'lg';
  className?: string;
  inputClassName?: string;
  error?: string;
  id?: string;
}

const decimalsOf = (n: number) => (String(n).split('.')[1] ?? '').length;
const round = (n: number, decimals: number) => Number(n.toFixed(decimals));

/** Number input with − / + buttons (owner corrections 8, 9; sweep: every numeric input has a stepper). */
export function Stepper({
  value,
  onChange,
  step = 1,
  decimals = decimalsOf(step),
  typedMin,
  min = 0,
  max = 100000,
  label,
  decreaseLabel,
  increaseLabel,
  size = 'md',
  className,
  inputClassName,
  error,
  id,
}: StepperProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const num = typeof value === 'number' ? value : 0;
  // The text while it is being typed: "1." and "0.0" are on the way to 1.5 and 0.05, so they must stay on screen.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft !== null && (draft === '' || draft === '.' ? value === '' : Number(draft) === value) ? draft : value;
  const set = (n: number) => {
    haptic();
    setDraft(null);
    onChange(round(Math.min(max, Math.max(min, n)), Math.max(decimals, decimalsOf(step))));
  };
  const btn = cn(
    'flex shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink transition-[background-color,transform] duration-150 hover:bg-raised active:scale-90 disabled:opacity-40',
    size === 'lg' ? 'h-14 w-14' : 'h-11 w-11',
  );
  const icon = size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={inputId} className="text-small font-medium text-ink">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2">
        <button type="button" className={btn} aria-label={decreaseLabel} disabled={num <= min} onClick={() => set(num - step)}>
          <Minus className={icon} strokeWidth={1.75} />
        </button>
        <input
          id={inputId}
          inputMode="decimal"
          value={shown}
          aria-invalid={!!error || undefined}
          onChange={(e) => {
            const v = e.target.value.replace(',', '.').trim();
            if (!/^\d*\.?\d*$/.test(v)) return;
            setDraft(v);
            onChange(v === '' || v === '.' ? '' : Number(v));
          }}
          onBlur={() => {
            setDraft(null);
            if (typeof value !== 'number') return;
            const next = round(Math.min(max, Math.max(typedMin ?? min, value)), decimals);
            if (next !== value) onChange(next);
          }}
          className={cn(
            'h-12 w-full min-w-0 rounded-input border bg-surface px-2 text-center text-body font-semibold tabular-nums text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
            error ? 'border-danger' : 'border-line',
            size === 'lg' && 'h-14 text-title',
            inputClassName,
          )}
        />
        <button type="button" className={btn} aria-label={increaseLabel} disabled={num >= max} onClick={() => set(num + step)}>
          <Plus className={icon} strokeWidth={1.75} />
        </button>
      </div>
      {error && (
        <p role="alert" className="text-caption text-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
