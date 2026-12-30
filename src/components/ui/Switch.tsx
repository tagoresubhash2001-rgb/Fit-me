import React, { useId } from 'react';
import { cn } from './cn';

/** On / off switch with its label (and optional description) as one 48 px tap target. */
export function Switch({
  label,
  description,
  checked,
  onChange,
  disabled,
  id,
  className,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
}) {
  const auto = useId();
  const sid = id ?? auto;
  return (
    <div className={cn('flex min-h-12 items-center justify-between gap-3', className)}>
      <label htmlFor={sid} className="flex min-w-0 flex-1 cursor-pointer flex-col">
        <span className="text-body text-ink">{label}</span>
        {description && <span className="text-small text-muted">{description}</span>}
      </label>
      <button
        id={sid}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors duration-150 disabled:opacity-50',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          checked ? 'bg-primary' : 'bg-line',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'h-6 w-6 rounded-full shadow-card transition-transform duration-150 motion-reduce:transition-none',
            checked ? 'translate-x-6 bg-on-primary rtl:-translate-x-6' : 'translate-x-0 bg-white dark:bg-ink/90',
          )}
        />
      </button>
    </div>
  );
}
