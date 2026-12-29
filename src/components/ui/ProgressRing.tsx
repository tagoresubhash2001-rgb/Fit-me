import React, { useEffect, useId, useState } from 'react';

/** Starts at 0 and moves to the real value on the next frame, so rings and bars fill in when they appear. */
function useFillIn(target: number) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setV(target));
    return () => cancelAnimationFrame(id);
  }, [target]);
  return v;
}
import { cn } from './cn';

export type RingTone =
  | 'steps'
  | 'stepsComplete'
  | 'water'
  | 'sleep'
  | 'calories'
  | 'heart'
  | 'consumed'
  | 'consumedWarn'
  | 'danger';

/** Gradient for a ring from its colour class (stroke-water -> water, stroke-consumed -> consumed, ...). */
export function ringTone(colorClass: string): RingTone {
  if (/water/.test(colorClass)) return 'water';
  if (/sleep/.test(colorClass)) return 'sleep';
  if (/consumed-warn/.test(colorClass)) return 'consumedWarn';
  if (/consumed/.test(colorClass)) return 'consumed';
  if (/danger/.test(colorClass)) return 'danger';
  if (/accent|calor|carbs/.test(colorClass)) return 'calories';
  if (/heart/.test(colorClass)) return 'heart';
  if (/complete/.test(colorClass)) return 'stepsComplete';
  return 'steps';
}

export interface ProgressRingProps {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  /** Tailwind stroke colour class, defaults to the primary green. */
  colorClass?: string;
  label?: string;
  children?: React.ReactNode;
  className?: string;
  /** A second, thinner ring inside the first (the dual calorie ring: burned outside in green, consumed inside in red). */
  inner?: { value: number; max: number; colorClass?: string; label: string };
}

export function ProgressRing({
  value,
  max,
  size = 120,
  stroke = 10,
  colorClass = 'stroke-primary',
  label,
  children,
  className,
  inner,
}: ProgressRingProps) {
  const ratio = useFillIn(max > 0 ? Math.min(1, Math.max(0, value / max)) : 0);
  // Thick rounded strokes with a metric-colour gradient (tokens --grad-<metric>-from/to).
  const id = useId().replace(/:/g, '');
  const tone = ringTone(colorClass);
  stroke = Math.round(stroke * 1.25);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const innerRatio = useFillIn(inner && inner.max > 0 ? Math.min(1, Math.max(0, inner.value / inner.max)) : 0);
  const innerStroke = Math.max(4, Math.round(stroke * 0.6));
  const ri = r - stroke / 2 - 3 - innerStroke / 2;
  const ci = 2 * Math.PI * ri;
  const innerTone = ringTone(inner?.colorClass ?? 'stroke-accent');
  return (
    <div
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={`ring-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: `var(--grad-${tone}-from)` }} />
            <stop offset="100%" style={{ stopColor: `var(--grad-${tone}-to)` }} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - ratio)}
          stroke={`url(#ring-${id})`}
          data-ring-tone={tone}
          className="transition-[stroke-dashoffset] duration-1000 ease-[var(--ease-emphasized)] motion-reduce:transition-none"
        />
        {inner && (
          <>
            <defs>
              <linearGradient id={`ring-in-${id}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" style={{ stopColor: `var(--grad-${innerTone}-from)` }} />
                <stop offset="100%" style={{ stopColor: `var(--grad-${innerTone}-to)` }} />
              </linearGradient>
            </defs>
            <circle cx={size / 2} cy={size / 2} r={ri} fill="none" strokeWidth={innerStroke} className="stroke-track" />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={ri}
              fill="none"
              strokeWidth={innerStroke}
              strokeLinecap="round"
              strokeDasharray={ci}
              strokeDashoffset={ci * (1 - innerRatio)}
              stroke={`url(#ring-in-${id})`}
              data-inner-tone={innerTone}
              className="transition-[stroke-dashoffset] duration-1000 ease-[var(--ease-emphasized)] motion-reduce:transition-none"
            />
          </>
        )}
      </svg>
      {inner && <span role="progressbar" aria-label={inner.label} aria-valuemin={0} aria-valuemax={Math.round(inner.max)} aria-valuenow={Math.round(inner.value)} className="sr-only" />}
      {children && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>}
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  colorClass = 'bg-primary',
  label,
  className,
}: {
  value: number;
  max: number;
  colorClass?: string;
  label?: string;
  className?: string;
}) {
  const pct = useFillIn(max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-track', className)}
    >
      <div
        className={cn(
          'h-full w-full rounded-full transition-transform duration-500 ease-[var(--ease-emphasized)] rtl:[transform:translateX(var(--fill-rtl))]',
          colorClass,
        )}
        style={{ transform: `translateX(${pct - 100}%)`, ['--fill-rtl' as string]: `${100 - pct}%` }}
      />
    </div>
  );
}
