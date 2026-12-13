import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, PageHeader, Tabs } from '../../components/ui';
import { BREATH_PATTERNS, breathPhaseAt, type BreathPatternId } from '../../domain/stress';

const LENGTHS = [1, 3, 5] as const;
const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Guided breathing timer. Works offline and uses no health data. */
export default function BreathingScreen() {
  const { t } = useTranslation();
  const [pattern, setPattern] = useState<BreathPatternId>('calm');
  const [minutes, setMinutes] = useState<(typeof LENGTHS)[number]>(3);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const started = useRef(0);

  useEffect(() => {
    if (elapsed === null) return;
    const id = window.setInterval(() => {
      const e = (Date.now() - started.current) / 1000;
      setElapsed(e >= minutes * 60 ? minutes * 60 : e);
    }, 250);
    return () => window.clearInterval(id);
  }, [elapsed === null, minutes]); // eslint-disable-line react-hooks/exhaustive-deps

  const running = elapsed !== null && elapsed < minutes * 60;
  const done = elapsed !== null && elapsed >= minutes * 60;
  const at = breathPhaseAt(pattern, elapsed ?? 0);
  const p = BREATH_PATTERNS[pattern];
  // Circle grows on the in-breath, stays on holds, shrinks on the out-breath.
  const scale = !running ? 0.6 : at.phase === 'inhale' ? 1 : at.phase === 'exhale' ? 0.6 : at.phase === 'hold' ? 1 : 0.6;
  const phaseSec = p[at.phase];
  const left = Math.max(0, Math.ceil(minutes * 60 - (elapsed ?? 0)));

  const start = () => {
    started.current = Date.now();
    setElapsed(0);
  };

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <PageHeader title={t('breathe.title')} subtitle={t('breathe.subtitle')} />
      <Card className="flex flex-col items-center gap-4">
        <div className="flex h-64 w-64 items-center justify-center" aria-hidden>
          <div
            className="h-56 w-56 rounded-full bg-primary-subtle"
            style={{
              transform: `scale(${scale})`,
              transition: reduced() || !running ? 'none' : `transform ${phaseSec}s ease-in-out`,
            }}
          />
        </div>
        <p id="breathe-phase" role="status" aria-live="polite" className="text-title font-semibold text-ink">
          {done ? t('breathe.done') : running ? `${t(`breathe.phase.${at.phase}`)} · ${at.left}` : t('breathe.ready')}
        </p>
        {running && <p className="text-small text-muted tabular-nums">{t('breathe.left', { min: Math.floor(left / 60), sec: String(left % 60).padStart(2, '0') })}</p>}
        {!running && (
          <>
            <Tabs
              ariaLabel={t('breathe.pattern')}
              value={pattern}
              onChange={setPattern}
              items={(Object.keys(BREATH_PATTERNS) as BreathPatternId[]).map((id) => ({ id, label: t(`breathe.patterns.${id}`) }))}
            />
            <Tabs
              ariaLabel={t('breathe.length')}
              value={String(minutes)}
              onChange={(v) => setMinutes(Number(v) as (typeof LENGTHS)[number])}
              items={LENGTHS.map((m) => ({ id: String(m), label: t('breathe.minutes', { count: m }) }))}
            />
          </>
        )}
        {running ? (
          <Button id="breathe-stop" variant="secondary" onClick={() => setElapsed(null)}>
            {t('breathe.stop')}
          </Button>
        ) : (
          <Button id="breathe-start" onClick={start}>
            {done ? t('breathe.again') : t('breathe.start')}
          </Button>
        )}
        <p className="text-caption text-muted">{t('breathe.note')}</p>
      </Card>
    </div>
  );
}
